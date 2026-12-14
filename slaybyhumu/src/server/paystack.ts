import { Order, type IOrder } from './models';
import type { HydratedDocument, Types } from 'mongoose';
import { createNotification } from './notifications';
import { sendNewOrderAdminEmail, sendOrderConfirmationEmail, sendOrderRefundedEmail } from './email';
import { syncOrderStock } from './stock';

const PAYSTACK_BASE = 'https://api.paystack.co';

export const getPaystackSecret = () => (process.env.PAYSTACK_SECRET_KEY || '').trim();

// Paystack Ghana charges 1.95% per transaction (no flat fee for GHS).
export const PAYSTACK_RATE = 0.0195;

// Every payment is taken in cedis
export const PAYSTACK_CURRENCY = 'GHS';

// What the customer pays for an order total. Paystack's fee is passed through,
// so after Paystack deducts its 1.95% the store nets exactly the total.
export const chargeFor = (productTotal: number) => parseFloat((productTotal / (1 - PAYSTACK_RATE)).toFixed(2));

// Paystack needs an email for every transaction, but customers may check out
// with only a phone number. Those payments use a unique address on the store's
// own Vercel domain: only this project can use it, and it has no mail server,
// so the receipt is never delivered to anyone. (The address must never be on a
// domain the store doesn't own, or whoever owns it would get the receipts.)
export const PLACEHOLDER_EMAIL_DOMAIN = 'slaybyhumu.vercel.app';
export const placeholderPayerEmail = (orderRef: string) =>
  `${orderRef.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'order'}@${PLACEHOLDER_EMAIL_DOMAIN}`;

export class PaystackError extends Error {
  data: unknown;
  constructor(message: string, data: unknown) {
    super(message);
    this.data = data;
  }
}

// Calls the Paystack API and returns its `data` field. Non-2xx responses throw
// a PaystackError carrying Paystack's own message.
export async function paystackRequest<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${getPaystackSecret()}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PaystackError(payload?.message || `Paystack request failed (${res.status})`, payload);
  }
  return payload?.data as T;
}

const paymentConfirmedMessage = (amountInPesewas: number) =>
  `Your payment of ₵${(amountInPesewas / 100).toFixed(2)} was successful! Your order is now being processed.`;

// A payment as Paystack reported it: `amount` in pesewas, and its currency
export interface PaystackPayment {
  amount: unknown;
  currency: unknown;
}

// Marks an order paid after Paystack confirmed a payment for it.
// Shared by the verify route and the webhook so both apply the same rules.
// Returns 'underpaid' or 'wrong-currency' when the payment doesn't cover the order.
export async function markOrderPaid(
  order: HydratedDocument<IOrder>,
  payment: PaystackPayment,
): Promise<'paid' | 'already-paid' | 'underpaid' | 'wrong-currency'> {
  // The order id comes from the transaction's metadata, which whoever starts a
  // Paystack payment can set. So the payment itself must cover this order: in
  // cedis, and for at least what this order is charged.
  if (payment.currency !== PAYSTACK_CURRENCY) {
    console.warn(`⚠️ Payment for order ${order._id} was in ${String(payment.currency)}, expected ${PAYSTACK_CURRENCY}`);
    return 'wrong-currency';
  }
  // An order that never reached /initialize has no chargedAmount yet, so what
  // it costs is worked out from its total instead of skipping the check.
  const amountInPesewas = Number(payment.amount);
  const expectedInPesewas = Math.round((order.chargedAmount || chargeFor(order.totalAmount)) * 100);
  if (!Number.isFinite(amountInPesewas) || amountInPesewas < expectedInPesewas) {
    console.warn(`⚠️ Underpayment for order ${order._id}: paid ${String(payment.amount)}, expected ${expectedInPesewas}`);
    return 'underpaid';
  }

  // The webhook and the verify call often arrive together for one payment, so
  // the order is flipped to paid in one atomic step that only one request wins.
  // The same step moves pending → processing; a cancelled order stays cancelled
  // (paid + cancelled tells the admin a refund is owed) instead of being revived.
  // It also marks the confirmation messages as owed (see sendPaymentConfirmation).
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: 'paid' } },
    [
      {
        $set: {
          paymentStatus: 'paid',
          status: { $cond: [{ $eq: ['$status', 'pending'] }, 'processing', '$status'] },
          paymentConfirmationPending: true,
        },
      },
    ],
    { new: true },
  );

  // Everything after the claim is safe to repeat, and runs for an order that is
  // already paid too. If a step fails, the error reaches the webhook, which
  // answers 500 so Paystack retries, and the retry finishes what was left.
  await syncOrderStock(order._id);
  await sendPaymentConfirmation(order._id, amountInPesewas);

  // Keep the caller's copy in step for its response
  const current = claimed ?? (await Order.findById(order._id).select('status paymentStatus').lean());
  order.paymentStatus = 'paid';
  if (current) order.status = current.status;
  return claimed ? 'paid' : 'already-paid';
}

// Tells the customer and the admins that a payment arrived, once per payment.
// The flag is claimed before sending, so concurrent requests can't both send;
// if sending throws, it is put back so the next retry sends instead.
async function sendPaymentConfirmation(orderId: Types.ObjectId, amountInPesewas: number) {
  const owed = await Order.findOneAndUpdate(
    { _id: orderId, paymentConfirmationPending: true },
    { $set: { paymentConfirmationPending: false } },
    { new: true },
  ).select('user');
  if (!owed) return;

  try {
    // Guest orders have no account to notify in-app, but both guests and signed-in
    // customers receive an email receipt when they provided an email address.
    if (owed.user) {
      await createNotification(owed.user, 'Payment Confirmed ✅', paymentConfirmedMessage(amountInPesewas), 'order');
    }
    await Promise.all([sendOrderConfirmationEmail(orderId), sendNewOrderAdminEmail(orderId)]);
  } catch (error) {
    await Order.updateOne({ _id: orderId }, { $set: { paymentConfirmationPending: true } });
    throw error;
  }
}

export async function markOrderRefunded(orderId: string) {
  const order = await Order.findById(orderId);
  if (!order) return false;
  const alreadyRefunded = order.paymentStatus === 'refunded';
  order.paymentStatus = 'refunded';
  await order.save();
  if (!alreadyRefunded) {
    if (order.user) {
      await createNotification(
        order.user,
        'Refund Processed 💰',
        'A refund for your order has been successfully processed.',
        'order',
      );
    }
    await sendOrderRefundedEmail(order._id);
  }
  return true;
}
