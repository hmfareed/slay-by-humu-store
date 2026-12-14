import crypto from 'crypto';
import { connectDB } from '@/src/server/db';
import { Order } from '@/src/server/models';
import { getPaystackSecret, markOrderPaid, markOrderRefunded } from '@/src/server/paystack';
import { recordError } from '@/src/server/errorLog';
import { isObjectId } from '@/src/server/http';

// Paystack signs the exact bytes it sends, so the signature is checked against
// the raw body before it is parsed.
const signatureValid = (rawBody: string, signature: string | null) => {
  // With no secret configured, anyone could sign with the empty key
  if (!signature || !getPaystackSecret()) return false;
  const expected = crypto.createHmac('sha512', getPaystackSecret()).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// POST /api/payments/webhook — Paystack events (charge.success, refund.processed).
// Public, but every request must carry a valid HMAC signature. Answers 500 when
// processing fails for a reason that may pass, so Paystack retries the event.
export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!signatureValid(rawBody, req.headers.get('x-paystack-signature'))) {
    console.warn('⚠️ Invalid Paystack webhook signature — rejected');
    return Response.json({ message: 'Invalid signature' }, { status: 401 });
  }

  let event: unknown;
  let data: { amount?: unknown; currency?: unknown; metadata?: { orderId?: unknown } } | undefined;
  try {
    ({ event, data } = JSON.parse(rawBody));
  } catch {
    // A signed body that isn't JSON will never parse, so retrying can't help
    return Response.json({ message: 'Invalid JSON' }, { status: 400 });
  }

  // Events this store can never act on (no order, or an id that can't be one)
  // are acknowledged, so Paystack doesn't keep retrying them.
  const orderId = data?.metadata?.orderId;
  if (!isObjectId(orderId)) return new Response('OK', { status: 200 });

  try {
    console.log(`📦 Paystack Webhook received: ${event}`);
    await connectDB();

    if (event === 'charge.success') {
      const order = await Order.findById(orderId);
      // A payment that doesn't cover the order is logged and acknowledged:
      // retrying the same event can't change the outcome
      if (order && (await markOrderPaid(order, { amount: data?.amount, currency: data?.currency })) === 'paid') {
        console.log(`✅ Order ${orderId} marked as paid via webhook`);
      }
    }

    if (event === 'refund.processed') {
      if (await markOrderRefunded(String(orderId))) {
        console.log(`↩️ Order ${orderId} marked as refunded via webhook`);
      }
    }
  } catch (error) {
    // A failure here (database down, a write that didn't land) may succeed next
    // time, so answer 500 and let Paystack retry. Every step is safe to repeat.
    console.error('Webhook processing error:', error);
    await recordError({ source: 'api', error, path: '/api/payments/webhook', method: 'POST' }).catch(() => {});
    return Response.json({ message: 'Webhook processing failed' }, { status: 500 });
  }

  return new Response('OK', { status: 200 });
}
