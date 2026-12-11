import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order } from '@/src/server/models';
import { PaystackError, markOrderRefunded, paystackRequest } from '@/src/server/paystack';
import { syncOrderStock } from '@/src/server/stock';
import { recordError } from '@/src/server/errorLog';

// POST /api/orders/:id/refund — trigger a Paystack refund (or record a manual refund) and restore stock (admin)
export const POST = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  const body: Record<string, unknown> = await readJson(req).catch(() => ({}));
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
  const manualOnly = body.manualOnly === true;

  const order = await Order.findById(id).select('+adminNotes');
  if (!order) return fail(404, 'Order not found');

  if (order.paymentStatus === 'refunded') {
    return fail(400, 'This order has already been refunded.');
  }
  if (order.paymentStatus !== 'paid') {
    return fail(400, 'Only paid orders can be refunded.');
  }

  let viaPaystack = false;
  if (order.paystackReference && !manualOnly) {
    try {
      await paystackRequest('/refund', {
        method: 'POST',
        body: {
          transaction: order.paystackReference,
          ...(reason ? { merchant_note: reason } : {}),
        },
      });
      viaPaystack = true;
    } catch (error) {
      if (error instanceof PaystackError) {
        return fail(502, `Paystack refund failed: ${error.message}`);
      }
      await recordError({ source: 'api', error, path: `/api/orders/${id}/refund`, method: 'POST' });
      return fail(500, 'Unable to reach Paystack to process refund.');
    }
  }

  // Cancel unfulfilled orders on refund so stock is returned and any shortfall clears
  if (order.status === 'pending' || order.status === 'processing') {
    order.status = 'cancelled';
  }
  if (reason) {
    const stamp = new Date().toLocaleDateString();
    const noteLine = `[Refund ${stamp}] ${reason}`;
    order.adminNotes = order.adminNotes ? `${order.adminNotes}\n${noteLine}` : noteLine;
  }
  await order.save();

  await markOrderRefunded(order._id.toString());
  await syncOrderStock(order._id);

  const updated = await Order.findById(id)
    .select('+adminNotes')
    .populate('user', 'name email phone')
    .populate('items.product');

  return json({
    message: viaPaystack
      ? 'Paystack refund initiated and customer notified.'
      : 'Order marked as refunded and customer notified.',
    viaPaystack,
    order: updated,
  });
});
