import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order } from '@/src/server/models';
import { isRevenueOrder } from '@/src/server/revenue';

export interface GuestBuyerSummary {
  key: string;
  name: string;
  email: string;
  phone: string;
  totalOrders: number;
  paidOrders: number;
  totalSpent: number;
  firstOrderAt: string;
  lastOrderAt: string;
  searchQuery: string;
}

const normalizePhoneDigits = (phone?: string) => (phone || '').replace(/\D/g, '');

// GET /api/admin/guests — aggregated guest buyers derived from guest orders (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const guestOrders = await Order.find({
    $or: [{ user: null }, { user: { $exists: false } }],
  })
    .select('contact guest shippingAddress.phoneNumber totalAmount status paymentStatus createdAt orderNumber')
    .sort({ createdAt: -1 })
    .lean();

  const grouped = new Map<string, GuestBuyerSummary>();

  for (const order of guestOrders) {
    const email = (order.contact?.email || order.guest?.email || '').trim().toLowerCase();
    const phone = (
      order.contact?.phone ||
      order.guest?.phone ||
      order.shippingAddress?.phoneNumber ||
      ''
    ).trim();
    const name = (order.contact?.name || order.guest?.name || 'Guest Checkout').trim();
    const phoneDigits = normalizePhoneDigits(phone);

    const key = email
      ? `email:${email}`
      : phoneDigits
        ? `phone:${phoneDigits}`
        : `order:${String(order._id)}`;

    const createdIso = order.createdAt ? new Date(order.createdAt).toISOString() : new Date(0).toISOString();
    const countsAsRevenue = isRevenueOrder(order);
    const amount = countsAsRevenue ? Number(order.totalAmount || 0) : 0;

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        key,
        name,
        email,
        phone,
        totalOrders: 1,
        paidOrders: countsAsRevenue ? 1 : 0,
        totalSpent: amount,
        firstOrderAt: createdIso,
        lastOrderAt: createdIso,
        searchQuery: email || phone || order.orderNumber || name,
      });
    } else {
      existing.totalOrders += 1;
      if (countsAsRevenue) existing.paidOrders += 1;
      existing.totalSpent = Math.round((existing.totalSpent + amount) * 100) / 100;
      if (!existing.phone && phone) existing.phone = phone;
      if (!existing.email && email) existing.email = email;
      if (createdIso < existing.firstOrderAt) existing.firstOrderAt = createdIso;
      if (createdIso > existing.lastOrderAt) existing.lastOrderAt = createdIso;
    }
  }

  const guests = Array.from(grouped.values()).sort((a, b) =>
    b.lastOrderAt.localeCompare(a.lastOrderAt),
  );

  return json(guests);
});
