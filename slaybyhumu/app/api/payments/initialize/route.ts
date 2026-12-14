import { handler, json, fail, readJson, isObjectId, errorMessage } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser } from '@/src/server/auth';
import { Order, User } from '@/src/server/models';
import { tokenMatches } from '@/src/server/orderAccess';
import { recordError } from '@/src/server/errorLog';
import {
  PAYSTACK_CURRENCY,
  PaystackError,
  chargeFor,
  paystackRequest,
  placeholderPayerEmail,
} from '@/src/server/paystack';

const paymentLimiter = rateLimit({ name: 'payment', windowMs: 15 * 60 * 1000, max: 30, message: 'Too many payment attempts. Please try again later.' });

const frontendOrigin = (requestOrigin: string) => {
  const raw = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  // Frontend and API are now one app, so the request's own origin is the default
  if (!raw) return requestOrigin;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.startsWith('localhost') || raw.startsWith('127.0.0.1') ? `http://${raw}` : `https://${raw}`;
};

// POST /api/payments/initialize — start a Paystack payment for an existing order.
// Allowed for the order's owner (JWT) or a guest holding the order access token.
export const POST = handler(async (req) => {
  const limited = await paymentLimiter(req);
  if (limited) return limited;

  const user = await optionalUser(req);
  const userId = user ? user.id : null;
  const { orderId, guestToken } = await readJson(req);

  if (!isObjectId(orderId)) return fail(400, 'Invalid order');

  try {
    const order = await Order.findById(orderId).select('+accessTokenHash');
    if (!order) return fail(404, 'Order not found');

    const isOwner = !!(userId && order.user && order.user.toString() === userId);
    const isGuestHolder = !order.user && tokenMatches(guestToken, order.accessTokenHash);
    if (!isOwner && !isGuestHolder) return fail(403, 'Not authorized to pay for this order');

    if (order.paymentStatus === 'paid') return fail(400, 'This order is already paid');
    if (order.paymentStatus === 'refunded') return fail(400, 'This order has been refunded');
    if (order.status === 'cancelled') return fail(400, 'This order has been cancelled');

    // ── Paystack fee pass-through ──────────────────────────────────────────
    // So the store always nets the full product total, the customer pays the
    // gross amount: chargedAmount = productTotal / (1 - 0.0195). After Paystack
    // deducts its 1.95%, the merchant receives exactly productTotal.
    const productTotal = order.totalAmount;
    const chargedAmount = chargeFor(productTotal);
    const processingFee = parseFloat((chargedAmount - productTotal).toFixed(2));

    // Paystack wants the amount in the smallest currency unit (pesewas for GHS)
    const amountInPesewas = Math.round(chargedAmount * 100);

    // Persist fee details on the order for accounting / admin visibility
    order.processingFee = processingFee;
    order.chargedAmount = chargedAmount;

    // The payer's details as given at checkout. Orders from before checkout kept
    // a copy fall back to the account or the guest contact.
    let payerEmail = order.contact?.email || '';
    let payerName = order.contact?.name || '';
    if (isOwner && (!payerEmail || !payerName)) {
      const account = await User.findById(userId).select('email name');
      if (!account) return fail(404, 'User not found');
      payerEmail ||= account.email;
      payerName ||= account.name;
    } else if (!isOwner) {
      payerEmail ||= order.guest?.email || '';
      payerName ||= order.guest?.name || '';
    }
    // Email is optional at checkout, but Paystack requires one
    if (!payerEmail) payerEmail = placeholderPayerEmail(order.orderNumber || String(orderId));

    const { authorization_url, access_code, reference } = await paystackRequest<{
      authorization_url: string;
      access_code: string;
      reference: string;
    }>('/transaction/initialize', {
      method: 'POST',
      body: {
        email: payerEmail,
        amount: amountInPesewas,
        currency: PAYSTACK_CURRENCY,
        reference: `SBH-${orderId}-${Date.now()}`,
        metadata: {
          orderId: String(orderId),
          userId: userId ?? 'guest',
          orderNumber: order.orderNumber || '',
          customerName: payerName,
          subtotal: (
            order.subtotal ??
            Math.max(0, order.totalAmount + (order.discountAmount ?? 0) - (order.deliveryFee ?? 0))
          ).toFixed(2),
          deliveryFee: (order.deliveryFee ?? 0).toFixed(2),
          discountAmount: (order.discountAmount ?? 0).toFixed(2),
          ...(order.couponCode ? { couponCode: order.couponCode } : {}),
          productTotal: productTotal.toFixed(2),
          processingFee: processingFee.toFixed(2),
          chargedAmount: chargedAmount.toFixed(2),
        },
        callback_url: `${frontendOrigin(req.nextUrl.origin)}/checkout/success`,
      },
    });

    // Save the reference on the order so it can be verified later
    order.paystackReference = reference;
    order.paymentMethod = 'Paystack';
    await order.save();

    return json({ authorization_url, access_code, reference, orderId, processingFee, chargedAmount });
  } catch (error) {
    console.error('Paystack initialize error:', error instanceof PaystackError ? error.data : errorMessage(error));
    await recordError({ source: 'api', error, path: req.nextUrl.pathname, method: 'POST' });
    return json({ message: 'Failed to initialize payment', error: errorMessage(error) }, 500);
  }
});
