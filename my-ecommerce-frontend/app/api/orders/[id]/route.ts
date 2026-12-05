import { handler, json, fail } from '@/src/server/http';
import { requireAdmin, requireUser } from '@/src/server/auth';
import { Order } from '@/src/server/models';

type Params = { id: string };

// GET /api/orders/:id — the order's owner or an admin
export const GET = handler<Params>(async (req, { id }) => {
  const user = await requireUser(req);
  const order = await Order.findById(id).populate('items.product').populate('user', 'name email phone');
  if (!order) return fail(404, 'Order not found');

  // Guest orders have no owner account, so only admins can view them here
  const owner = order.user as unknown as { _id: { toString(): string } } | null;
  const ownerId = owner ? owner._id.toString() : null;
  if (ownerId !== user.id && user.role !== 'admin') return fail(403, 'Not authorized');

  return json(order);
});

// DELETE /api/orders/:id (admin)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const order = await Order.findByIdAndDelete(id);
  if (!order) return fail(404, 'Order not found');
  return json({ success: true, message: 'Order deleted successfully' });
});
