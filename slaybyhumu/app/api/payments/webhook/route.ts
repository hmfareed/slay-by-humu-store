import crypto from 'crypto';
import { connectDB } from '@/src/server/db';
import { Order } from '@/src/server/models';
import { getPaystackSecret, markOrderPaid, markOrderRefunded } from '@/src/server/paystack';
import { recordError } from '@/src/server/errorLog';

// Paystack signs the exact bytes it sends, so the signature is checked against
// the raw body before it is parsed.
const signatureValid = (rawBody: string, signature: string | null) => {
  if (!signature) return false;
  const expected = crypto.createHmac('sha512', getPaystackSecret()).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// POST /api/payments/webhook — Paystack events (charge.success, refund.processed).
// Public, but every request must carry a valid HMAC signature.
export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!signatureValid(rawBody, req.headers.get('x-paystack-signature'))) {
    console.warn('⚠️ Invalid Paystack webhook signature — rejected');
    return Response.json({ message: 'Invalid signature' }, { status: 401 });
  }

  try {
    const { event, data } = JSON.parse(rawBody);
    console.log(`📦 Paystack Webhook received: ${event}`);
    await connectDB();

    const orderId = data?.metadata?.orderId;

    if (event === 'charge.success' && orderId) {
      const order = await Order.findById(orderId);
      if (order && (await markOrderPaid(order, data.amount)) === 'paid') {
        console.log(`✅ Order ${orderId} marked as paid via webhook`);
      }
    }

    if (event === 'refund.processed' && orderId) {
      if (await markOrderRefunded(orderId)) {
        console.log(`↩️ Order ${orderId} marked as refunded via webhook`);
      }
    }
  } catch (error) {
    // Still acknowledge, so Paystack doesn't retry an event we can't process
    console.error('Webhook processing error:', error);
    await recordError({ source: 'api', error, path: '/api/payments/webhook', method: 'POST' });
  }

  // Always 200 to acknowledge receipt
  return new Response('OK', { status: 200 });
}
