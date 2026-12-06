import { handler, json, fail } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Address, Order, User } from '@/src/server/models';
import { isRevenueOrder } from '@/src/server/revenue';
import { deleteAccount } from '@/src/server/accountDeletion';

// GET /api/users/:id — one user with order history & addresses (admin)
export const GET = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);

  const [user, orders, addresses] = await Promise.all([
    User.findById(id).select('-password'),
    Order.find({ user: id }).populate('items.product').sort({ createdAt: -1 }),
    Address.find({ user: id }),
  ]);

  if (!user) return fail(404, 'User not found');

  const paidOrders = orders.filter(isRevenueOrder);
  const totalSpent = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  return json({
    ...user.toObject(),
    totalOrders: orders.length,
    paidOrders: paidOrders.length,
    totalSpent,
    orders,
    addresses,
  });
});

// DELETE /api/users/:id — delete a customer account and the personal details
// linked to it; orders are kept (admin)
export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  const admin = await requireAdmin(req);

  const user = await User.findById(id);
  if (!user) return fail(404, 'User not found');

  if (user._id.toString() === admin.id) return fail(400, 'You cannot delete your own account');
  if (user.role === 'admin') return fail(400, 'Cannot delete another admin account');

  await deleteAccount(id);
  return json({ message: 'User deleted successfully' });
});
