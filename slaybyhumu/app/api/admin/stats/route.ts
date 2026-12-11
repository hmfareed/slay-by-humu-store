import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { recordError } from '@/src/server/errorLog';
import { Order, Product, User } from '@/src/server/models';
import { REVENUE_MATCH, revenueCond } from '@/src/server/revenue';

const rangeStart = (range: string | null) => {
  const now = new Date();
  switch (range) {
    case '1d': return new Date(now.setDate(now.getDate() - 1));
    case '1w': return new Date(now.setDate(now.getDate() - 7));
    case '2w': return new Date(now.setDate(now.getDate() - 14));
    case '1m': return new Date(now.setMonth(now.getMonth() - 1));
    case '3m': return new Date(now.setMonth(now.getMonth() - 3));
    case '6m': return new Date(now.setMonth(now.getMonth() - 6));
    case '1y': return new Date(now.setFullYear(now.getFullYear() - 1));
    default: return new Date(0); // all time
  }
};

// GET /api/admin/stats?range=1d|1w|2w|1m|3m|6m|1y|all — dashboard overview (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const range = req.nextUrl.searchParams.get('range');
  const startDate = rangeStart(range);
  const daily = range === '1d' || range === '1w' || range === '2w';

  try {
    const [
      totalOrders,
      totalCustomers,
      totalProducts,
      lowStockCount,
      stockShortfallCount,
      revenueResult,
      recentActivity,
      salesTrendAgg,
    ] = await Promise.all([
      Order.countDocuments({ createdAt: { $gte: startDate } }),
      User.countDocuments({ role: 'user', createdAt: { $gte: startDate } }),
      Product.countDocuments(), // total products is all-time
      Product.countDocuments({ stock: { $lt: 10 } }),
      Order.countDocuments({ stockShortfall: true, status: { $ne: 'cancelled' } }),

      // Revenue counts only paid, non-cancelled orders (see revenue.ts)
      Order.aggregate([
        { $match: { createdAt: { $gte: startDate }, ...REVENUE_MATCH } },
        { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' } } },
      ]),

      // Only the latest 5 orders in the selected period
      Order.find({ createdAt: { $gte: startDate } })
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .limit(5),

      // Orders grouped by time for the chart. `orders` counts every order
      // placed; `revenue` only sums orders that count as revenue.
      Order.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: daily ? '%Y-%m-%d' : '%Y-%m', date: '$createdAt' } },
            revenue: { $sum: { $cond: [revenueCond('$'), '$totalAmount', 0] } },
            orders: { $sum: 1 },
          },
        },
        // Keep the most recent buckets, then put them back in date order
        { $sort: { _id: -1 } },
        { $limit: range === '1d' || range === '1w' ? 14 : range === '2w' || range === '1m' ? 30 : 12 },
        { $sort: { _id: 1 } },
      ]),
    ]);

    return json({
      success: true,
      data: {
        totalRevenue: revenueResult[0]?.totalRevenue || 0,
        totalOrders,
        totalCustomers,
        totalProducts,
        lowStockCount,
        stockShortfallCount,
        recentActivity,
        salesTrend: salesTrendAgg.map((item) => ({ name: item._id, revenue: item.revenue, orders: item.orders })),
      },
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    await recordError({ source: 'api', error, path: '/api/admin/stats', method: 'GET' });
    return json({ message: 'Failed to fetch admin stats' }, 500);
  }
});
