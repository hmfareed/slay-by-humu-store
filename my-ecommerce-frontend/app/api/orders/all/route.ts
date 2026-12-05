import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order } from '@/src/server/models';

// GET /api/orders/all — every order, with optional filters (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const params = req.nextUrl.searchParams;
  const status = params.get('status');
  const paymentStatus = params.get('paymentStatus');
  const fromDate = params.get('fromDate');
  const toDate = params.get('toDate');

  const filter: { status?: string; paymentStatus?: string; createdAt?: { $gte?: Date; $lte?: Date } } = {};
  if (status && status !== 'all') filter.status = status.toLowerCase();
  if (paymentStatus && paymentStatus !== 'all') filter.paymentStatus = paymentStatus.toLowerCase();
  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = new Date(fromDate);
    if (toDate) filter.createdAt.$lte = new Date(toDate + 'T23:59:59.999Z');
  }

  const orders = await Order.find(filter)
    .populate('user', 'name email phone')
    .populate('items.product')
    .sort({ createdAt: -1 });
  return json(orders);
});

// DELETE /api/orders/all — delete every order (admin)
export const DELETE = handler(async (req) => {
  await requireAdmin(req);
  await Order.deleteMany({});
  return json({ message: 'All orders have been deleted' });
});
