import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { revenueCond } from '@/src/server/revenue';

// GET /api/users — all users with order stats (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const users = await User.aggregate([
    { $match: {} },
    { $lookup: { from: 'orders', localField: '_id', foreignField: 'user', as: 'orders' } },
    { $project: { password: 0 } },
    {
      $addFields: {
        totalOrders: { $size: '$orders' },
        // Only paid, non-cancelled orders count towards what a customer spent
        totalSpent: {
          $sum: {
            $map: {
              input: { $filter: { input: '$orders', as: 'o', cond: revenueCond('$$o.') } },
              as: 'o',
              in: '$$o.totalAmount',
            },
          },
        },
      },
    },
    { $project: { orders: 0 } },
    { $sort: { createdAt: -1 } },
  ]);

  return json(users);
});
