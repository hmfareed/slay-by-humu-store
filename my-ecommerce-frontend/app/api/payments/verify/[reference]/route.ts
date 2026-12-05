import { handler, json, fail, errorMessage } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { Order } from '@/src/server/models';
import { PaystackError, markOrderPaid, paystackRequest } from '@/src/server/paystack';

const paymentLimiter = rateLimit({ name: 'payment', windowMs: 15 * 60 * 1000, max: 30, message: 'Too many payment attempts. Please try again later.' });

// GET /api/payments/verify/:reference — confirm a payment with Paystack.
// Public: it only reports non-sensitive order status.
export const GET = handler<{ reference: string }>(async (req, { reference }) => {
  const limited = await paymentLimiter(req);
  if (limited) return limited;

  try {
    const { status, metadata, amount } = await paystackRequest<{
      status: string;
      metadata?: { orderId?: string };
      amount: number;
    }>(`/transaction/verify/${encodeURIComponent(reference)}`);

    if (status !== 'success') return fail(400, `Payment not successful. Status: ${status}`);

    const orderId = metadata?.orderId;
    if (!orderId) return fail(400, 'No orderId found in payment metadata');

    const order = await Order.findById(orderId);
    if (!order) return fail(404, 'Associated order not found');

    const result = await markOrderPaid(order, amount);
    if (result === 'underpaid') return fail(400, 'Payment amount does not match order total');

    return json({
      message: 'Payment verified successfully',
      order: {
        _id: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        totalAmount: order.totalAmount,
        isGuest: !order.user,
      },
    });
  } catch (error) {
    console.error('Paystack verify error:', error instanceof PaystackError ? error.data : errorMessage(error));
    return json({ message: 'Payment verification failed', error: errorMessage(error) }, 500);
  }
});
