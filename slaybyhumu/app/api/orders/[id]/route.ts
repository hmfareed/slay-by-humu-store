import { handler, json, fail } from '@/src/server/http';
import { requireAdmin, requireUser } from '@/src/server/auth';
import { Order } from '@/src/server/models';

type Params = { id: string };

// GET /api/orders/:id — the order's owner or an admin
export const GET = handler<Params>(async (req, { id }) => {
  const user = await requireUser(req);
  const query = Order.findById(id).populate('items.product').populate('user', 'name email phone');
  if (user.role === 'admin') query.select('+adminNotes');
  const order = await query;
  if (!order) return fail(404, 'Order not found');

  // Guest orders have no owner account, so only admins can view them here
  const owner = order.user as unknown as { _id: { toString(): string } } | null;
  const ownerId = owner ? owner._id.toString() : null;
  if (ownerId !== user.id && user.role !== 'admin') return fail(403, 'Not authorized');

  return json(order);
});

// DELETE /api/orders/:id (admin) — only unpaid orders can be deleted so paid
// and refunded transaction records stay intact for accounting and disputes.
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const order = await Order.findById(id);
  if (!order) return fail(404, 'Order not found');
  if (order.paymentStatus !== 'unpaid') {
    return fail(400, 'Paid or refunded orders cannot be deleted. Cancel or refund them instead.');
  }
  await order.deleteOne();
  return json({ success: true, message: 'Order deleted successfully' });
});
