import { handler, json, fail } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Order } from '@/src/server/models';
import { syncOrderStock } from '@/src/server/stock';

// PUT /api/orders/:id/cancel — the owner (if unpaid) or an admin
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  const user = await requireUser(req);
  const order = await Order.findById(id);
  if (!order) return fail(404, 'Order not found');

  const ownerId = order.user ? order.user.toString() : null;
  if (ownerId !== user.id && user.role !== 'admin') {
    return fail(403, 'Not authorized to perform this operation');
  }

  if (order.status !== 'pending' && order.status !== 'processing') {
    return fail(400, `Cannot cancel an order that is ${order.status}`);
  }

  // A paid order needs a refund, which an admin has to arrange. Customers
  // can only cancel orders they have not paid for yet.
  if (order.paymentStatus === 'paid' && user.role !== 'admin') {
    return fail(400, 'This order has already been paid. Please contact us to cancel it and arrange a refund.');
  }

  order.status = 'cancelled';
  await order.save();
  // Put back any stock the order was holding
  await syncOrderStock(order._id);
  return json(await Order.findById(order._id));
});
