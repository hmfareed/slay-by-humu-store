import { HttpError, handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser, requireUser } from '@/src/server/auth';
import { Cart, Order, type IOrder } from '@/src/server/models';
import { buildOrderItems } from '@/src/server/orders';
import { evaluateCoupon, releaseCouponUsage, reserveCouponUsage } from '@/src/server/coupons';
import { generateAccessToken, generateOrderNumber, hashToken } from '@/src/server/orderAccess';
import { orderSnapshot, resolveCheckout, saveCheckoutToProfile, type ProfileSaveResult } from '@/src/server/checkout';
import { firstError } from '@/src/lib/checkout';
import { computeDeliveryFee, findRegionRate, DEFAULT_CLOSED_MESSAGE } from '@/src/lib/storeSettings';
import { getStoreSettings } from '@/src/server/storeSettings';
import { notifyAdmins } from '@/src/server/notifications';
import { recordError } from '@/src/server/errorLog';
import { isVisitId } from '@/src/server/visits';

const createOrderLimiter = rateLimit({ name: 'order-create', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many orders from this device. Please try again later.' });

// GET /api/orders — the logged-in user's orders
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  const orders = await Order.find({ user: user.id }).populate('items.product').sort({ createdAt: -1 });
  return json(orders);
});

// POST /api/orders — place an order (logged in or guest)
export const POST = handler(async (req) => {
  const limited = await createOrderLimiter(req);
  if (limited) return limited;

  const user = await optionalUser(req);
  const userId = user ? user.id : null;
  const body = await readJson(req);
  const { items } = body;

  try {
    // Store settings are the server source of truth for store-open status, allowed regions, and delivery fees
    const storeSettings = await getStoreSettings();
    if (!storeSettings.storeOpen) {
      return json(
        {
          message: storeSettings.closedMessage || DEFAULT_CLOSED_MESSAGE,
          storeClosed: true,
        },
        503,
      );
    }

    // Same rules as the checkout page. Signed-in customers' blanks are filled from their account.
    const { details, postalCode, errors } = await resolveCheckout(body, userId);
    if (Object.keys(errors).length > 0) {
      return json({ message: firstError(errors) || 'Please check your details', errors }, 400);
    }

    const regionRate = findRegionRate(storeSettings.deliveryRegions, details.delivery.region);
    if (!regionRate) {
      const regionError = 'We do not currently deliver to the selected region';
      return json({ message: regionError, errors: { region: regionError } }, 400);
    }

    const { contact, shippingAddress } = orderSnapshot(details, postalCode);

    // Prefer the authenticated user's server-side cart; otherwise use the submitted items
    let requested: { product?: unknown; quantity?: unknown }[] = [];
    if (userId) {
      const cart = await Cart.findOne({ user: userId });
      if (cart && cart.items.length > 0) {
        requested = cart.items.map((i) => ({ product: i.product, quantity: i.quantity }));
      }
    }
    if (requested.length === 0 && Array.isArray(items)) requested = items;
    if (requested.length === 0) return fail(400, 'No valid products in cart');

    const { orderItems, totalAmount: subtotal } = await buildOrderItems(requested);
    const deliveryFee = computeDeliveryFee(regionRate.fee, subtotal, storeSettings.freeDeliveryThreshold);

    // Optional promo code: validated strictly on the server against DB prices and atomically reserved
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
    }

    const totalAmount = parseFloat(Math.max(0, subtotal + deliveryFee - discountAmount).toFixed(2));

    const rawAccessToken = userId ? null : generateAccessToken();

    let order;
    try {
      order = await Order.create({
        user: userId || undefined,
        // Guest orders keep their contact here too, for tracking lookups and older screens
        guest: userId ? undefined : contact,
        contact,
        isGuest: !userId,
        accessTokenHash: rawAccessToken ? hashToken(rawAccessToken) : undefined,
        // Links this browser's visits to the buyer on the admin Visitors page
        ...(isVisitId(body.visitorId) ? { visitorId: body.visitorId } : {}),
        orderNumber: generateOrderNumber(),
        items: orderItems,
        subtotal,
        deliveryFee,
        discountAmount,
        ...(appliedCouponCode ? { couponCode: appliedCouponCode, couponId: appliedCouponId } : {}),
        totalAmount,
        shippingAddress,
        // Paystack is the only supported payment method for now
        paymentMethod: 'Paystack',
        // Stock is taken from these items when the order is paid
        stockTracked: true,
      });
    } catch (createErr) {
      if (appliedCouponId) {
        await releaseCouponUsage(appliedCouponId);
      }
      throw createErr;
    }

    if (userId) await Cart.findOneAndUpdate({ user: userId }, { items: [] });

    const promoNote = appliedCouponCode ? ` using promo ${appliedCouponCode}` : '';
    await notifyAdmins(
      'New Order Received',
      `${contact.name} placed order ${order.orderNumber} (₵${totalAmount.toFixed(2)}${promoNote}) for delivery to ${shippingAddress.region}.`,
      'order',
      { settingKey: 'newOrder' },
    );

    // Opt-in: remember these details on the account. The order is already placed,
    // so a problem here is reported back without failing the checkout.
    let profile: ProfileSaveResult | undefined;
    if (userId && body.saveToProfile === true) {
      try {
        profile = await saveCheckoutToProfile(userId, details, body.addressId);
      } catch (error) {
        console.error('Checkout profile save failed:', error);
        await recordError({ source: 'api', error, path: '/api/orders (save to profile)', method: 'POST' });
        profile = { saved: false, message: 'Your order was placed, but your profile could not be updated' };
      }
    }

    // Never send the guest token's hash back
    const orderJson: Partial<IOrder> = order.toObject();
    delete orderJson.accessTokenHash;
    delete orderJson.visitorId;

    return json(
      {
        message: 'Order placed successfully',
        order: orderJson,
        ...(profile ? { profile } : {}),
        // Returned exactly once; the guest needs it to pay for and track this order
        ...(rawAccessToken ? { guestToken: rawAccessToken } : {}),
      },
      201,
    );
  } catch (error) {
    if (error instanceof HttpError) throw error; // keeps its status and message
    if (error instanceof Error && error.name === 'ValidationError') return fail(400, error.message);
    console.error('Order Error:', error);
    await recordError({ source: 'api', error, path: req.nextUrl.pathname, method: 'POST' });
    return fail(500, 'Failed to create order');
  }
});
