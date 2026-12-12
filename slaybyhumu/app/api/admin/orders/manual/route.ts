import { HttpError, handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order, User, type IOrder, type OrderStatus } from '@/src/server/models';
import { buildOrderItems } from '@/src/server/orders';
import { evaluateCoupon, releaseCouponUsage, reserveCouponUsage } from '@/src/server/coupons';
import { generateAccessToken, generateOrderNumber, hashToken } from '@/src/server/orderAccess';
import { getStoreSettings } from '@/src/server/storeSettings';
import { syncOrderStock } from '@/src/server/stock';
import { sendOrderConfirmationEmail } from '@/src/server/email';
import { CHECKOUT_COUNTRY, EMAIL_REGEX, isValidPhone, matchRegion } from '@/src/lib/checkout';
import { findRegionRate } from '@/src/lib/storeSettings';

const ALLOWED_MANUAL_PAYMENT_METHODS = new Set([
  'Mobile Money',
  'Cash',
  'Bank Transfer',
  'WhatsApp Order',
  'Paystack',
]);

const ALLOWED_MANUAL_STATUSES = new Set<OrderStatus>([
  'pending',
  'processing',
  'shipped',
  'picked_up',
  'delivered',
]);

// POST /api/admin/orders/manual — record a WhatsApp, Instagram DM, or walk-in order (admin)
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const body = await readJson(req);

  try {
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return fail(400, 'Add at least one product to the order');
    }

    const customer = body.customer && typeof body.customer === 'object' ? body.customer : {};
    const name = typeof customer.name === 'string' ? customer.name.trim() : '';
    const phone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
    const email = typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : '';

    if (!name || name.length > 120) {
      return fail(400, 'Customer name is required');
    }
    if (!phone || !isValidPhone(phone)) {
      return fail(400, 'Please enter a valid customer phone number');
    }
    if (email && (email.length > 254 || !EMAIL_REGEX.test(email))) {
      return fail(400, 'Please enter a valid customer email address');
    }

    const fulfillmentType = body.fulfillmentType === 'pickup' ? 'pickup' : 'delivery';
    const paymentMethod =
      typeof body.paymentMethod === 'string' && ALLOWED_MANUAL_PAYMENT_METHODS.has(body.paymentMethod.trim())
        ? body.paymentMethod.trim()
        : 'Mobile Money';
    const paymentStatus: 'paid' | 'unpaid' = body.paymentStatus === 'unpaid' ? 'unpaid' : 'paid';

    const defaultStatus: OrderStatus =
      paymentStatus === 'unpaid'
        ? 'pending'
        : fulfillmentType === 'pickup'
          ? 'picked_up'
          : 'processing';
    const requestedStatus =
      typeof body.status === 'string' && ALLOWED_MANUAL_STATUSES.has(body.status as OrderStatus)
        ? (body.status as OrderStatus)
        : defaultStatus;

    const storeSettings = await getStoreSettings();
    let shippingAddress: IOrder['shippingAddress'];
    let defaultDeliveryFee = 0;

    if (fulfillmentType === 'pickup') {
      const pickupNote =
        typeof body.deliveryInstructions === 'string' ? body.deliveryInstructions.trim().slice(0, 500) : '';
      shippingAddress = {
        address: 'Walk-In / Studio Pickup',
        city: 'Accra',
        region: 'Greater Accra',
        country: CHECKOUT_COUNTRY,
        postalCode: '',
        phoneNumber: phone,
        ...(pickupNote ? { deliveryInstructions: pickupNote } : {}),
      };
      defaultDeliveryFee = 0;
    } else {
      const addr = body.shippingAddress && typeof body.shippingAddress === 'object' ? body.shippingAddress : {};
      const region = matchRegion(typeof addr.region === 'string' ? addr.region : '');
      const city = typeof addr.city === 'string' ? addr.city.trim() : '';
      const address = typeof addr.address === 'string' ? addr.address.trim() : '';
      const instructions =
        typeof addr.deliveryInstructions === 'string' ? addr.deliveryInstructions.trim().slice(0, 500) : '';

      if (!region) return fail(400, 'Please select a valid Ghanaian region for delivery');
      if (!city) return fail(400, 'Please enter the delivery city or town');
      if (!address) return fail(400, 'Please enter the delivery address or landmark');

      const regionRate = findRegionRate(storeSettings.deliveryRegions, region);
      defaultDeliveryFee = regionRate ? Number(regionRate.fee) || 0 : 0;

      shippingAddress = {
        address,
        city,
        region,
        country: CHECKOUT_COUNTRY,
        postalCode: '',
        phoneNumber: phone,
        ...(instructions ? { deliveryInstructions: instructions } : {}),
      };
    }

    let deliveryFee = defaultDeliveryFee;
    if (body.deliveryFee !== undefined && body.deliveryFee !== null && body.deliveryFee !== '') {
      const parsedFee = Number(body.deliveryFee);
      if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 100_000) {
        return fail(400, 'Delivery fee must be 0 or greater');
      }
      deliveryFee = Math.round(parsedFee * 100) / 100;
    }

    // Price products from DB and verify available stock
    const { orderItems, totalAmount: subtotal } = await buildOrderItems(rawItems);

    let discountAmount = 0;
    let appliedCouponCode: string | undefined;
    let appliedCouponId: IOrder['couponId'];

    const rawCouponCode = typeof body.couponCode === 'string' ? body.couponCode.trim() : '';
    if (rawCouponCode) {
      const evaluated = await evaluateCoupon({
        code: rawCouponCode,
        subtotal,
        deliveryFee,
      });
      await reserveCouponUsage(evaluated.coupon);
      discountAmount = evaluated.discountAmount;
      appliedCouponCode = evaluated.code;
      appliedCouponId = evaluated.coupon._id;
    } else if (body.discountAmount !== undefined && body.discountAmount !== null && body.discountAmount !== '') {
      const parsedDiscount = Number(body.discountAmount);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > subtotal + deliveryFee) {
        return fail(400, 'Discount amount must be between 0 and the order total');
      }
      discountAmount = Math.round(parsedDiscount * 100) / 100;
    }

    const totalAmount = parseFloat(Math.max(0, subtotal + deliveryFee - discountAmount).toFixed(2));
    const adminNotes = typeof body.adminNotes === 'string' ? body.adminNotes.trim().slice(0, 2000) : '';

    // Link to an existing customer account when their email matches; otherwise record as guest
    const matchedUser = email ? await User.findOne({ email }).select('_id').lean() : null;
    const rawAccessToken = matchedUser ? null : generateAccessToken();
    const orderNumber = generateOrderNumber();
    const contact = { name, phone, ...(email ? { email } : {}) };

    let order;
    try {
      order = await Order.create({
        user: matchedUser?._id,
        guest: matchedUser ? undefined : contact,
        contact,
        isGuest: !matchedUser,
        accessTokenHash: rawAccessToken ? hashToken(rawAccessToken) : undefined,
        orderNumber,
        items: orderItems,
        subtotal,
        deliveryFee,
        discountAmount,
        ...(appliedCouponCode ? { couponCode: appliedCouponCode, couponId: appliedCouponId } : {}),
        totalAmount,
        processingFee: 0,
        chargedAmount: totalAmount,
        status: requestedStatus,
        paymentStatus,
        paymentMethod,
        shippingAddress,
        adminNotes,
        stockTracked: true,
      });
    } catch (createErr) {
      if (appliedCouponId) await releaseCouponUsage(appliedCouponId);
      throw createErr;
    }

    // Deduct stock immediately when recorded as paid
    if (paymentStatus === 'paid') {
      await syncOrderStock(order._id);
      if (email && body.sendReceiptEmail !== false) {
        await sendOrderConfirmationEmail(order._id);
      }
    }

    const populated = await Order.findById(order._id)
      .select('+adminNotes')
      .populate('user', 'name email phone')
      .populate('items.product')
      .lean();

    const trackingPath = rawAccessToken
      ? `/track-order/${rawAccessToken}`
      : `/track-order?order=${encodeURIComponent(orderNumber)}`;

    return json(
      {
        message: 'Manual order recorded successfully',
        order: populated,
        trackingPath,
      },
      201,
    );
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof Error && error.name === 'ValidationError') {
      return fail(400, error.message);
    }
    throw error;
  }
});
