import { handler, json, fail, errorMessage } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { Order } from '@/src/server/models';
import { PaystackError, markOrderPaid, paystackRequest } from '@/src/server/paystack';
import { recordError } from '@/src/server/errorLog';

const paymentLimiter = rateLimit({ name: 'payment', windowMs: 15 * 60 * 1000, max: 30, message: 'Too many payment attempts. Please try again later.' });

// GET /api/payments/verify/:reference — confirm a payment with Paystack.
// Public: it only reports non-sensitive order status.
export const GET = handler<{ reference: string }>(async (req, { reference }) => {
  const limited = await paymentLimiter(req);
  if (limited) return limited;

  try {
    const { status, metadata, amount, currency } = await paystackRequest<{
      status: string;
      metadata?: { orderId?: string };
      amount: number;
      currency: string;
    }>(`/transaction/verify/${encodeURIComponent(reference)}`);

    if (status !== 'success') return fail(400, `Payment not successful. Status: ${status}`);

    const orderId = metadata?.orderId;
    if (!orderId) return fail(400, 'No orderId found in payment metadata');

    const order = await Order.findById(orderId);
    if (!order) return fail(404, 'Associated order not found');

    const result = await markOrderPaid(order, { amount, currency });
    if (result === 'underpaid') return fail(400, 'Payment amount does not match order total');
    if (result === 'wrong-currency') return fail(400, 'Payment currency does not match order');

    await order.populate('items.product', 'name');
    const receiptItems = (order.items || []).map((item) => {
      const prod = item.product as unknown as { name?: string } | null;
      return {
        name: prod?.name || 'Item',
        quantity: item.quantity,
        price: item.price,
      };
    });

    return json({
      message: 'Payment verified successfully',
      order: {
        _id: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod || 'Paystack',
        createdAt: order.createdAt,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee ?? 0,
        discountAmount: order.discountAmount ?? 0,
        couponCode: order.couponCode || undefined,
        processingFee: order.processingFee ?? 0,
        chargedAmount: order.chargedAmount,
        totalAmount: order.totalAmount,
        isGuest: !order.user,
        items: receiptItems,
        // Public endpoint: city/region/country only — never expose street address, phone, or email
        deliveryLocation: order.shippingAddress
          ? {
              city: order.shippingAddress.city || '',
              region: order.shippingAddress.region || '',
              country: order.shippingAddress.country || '',
            }
          : undefined,
      },
    });
  } catch (error) {
    console.error('Paystack verify error:', error instanceof PaystackError ? error.data : errorMessage(error));
    // The reference is left out of the path: it identifies the payment
    await recordError({ source: 'api', error, path: '/api/payments/verify/:reference', method: 'GET' });
    return json({ message: 'Payment verification failed', error: errorMessage(error) }, 500);
  }
});
