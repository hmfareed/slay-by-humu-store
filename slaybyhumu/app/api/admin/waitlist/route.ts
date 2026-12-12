import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { RestockAlert } from '@/src/server/models';

// GET /api/admin/waitlist — active (unnotified) back-in-stock waitlist counts per product (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const grouped = await RestockAlert.aggregate<{ _id: string; count: number }>([
    { $match: { notifiedAt: null } },
    { $group: { _id: '$product', count: { $sum: 1 } } },
  ]);

  const countsByProduct: Record<string, number> = {};
  let totalWaiting = 0;
  for (const row of grouped) {
    const productId = String(row._id);
    countsByProduct[productId] = row.count;
    totalWaiting += row.count;
  }

  return json({ countsByProduct, totalWaiting });
});
