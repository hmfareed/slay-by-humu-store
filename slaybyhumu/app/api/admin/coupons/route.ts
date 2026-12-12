import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Coupon, Order } from '@/src/server/models';
import { validateCouponPayload } from '@/src/server/coupons';

// GET /api/admin/coupons — list all promo codes with live paid order & revenue stats (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const [coupons, orderStats] = await Promise.all([
    Coupon.find().sort({ createdAt: -1 }).lean(),
    Order.aggregate<{ _id: string; paidOrders: number; paidRevenue: number; totalDiscountGiven: number }>([
      {
        $match: {
          couponCode: { $exists: true, $nin: [null, ''] },
          paymentStatus: 'paid',
          status: { $ne: 'cancelled' },
        },
      },
      {
        $group: {
          _id: '$couponCode',
          paidOrders: { $sum: 1 },
          paidRevenue: { $sum: '$totalAmount' },
          totalDiscountGiven: { $sum: { $ifNull: ['$discountAmount', 0] } },
        },
      },
    ]),
  ]);

  const statsByCode = new Map(orderStats.map((s) => [s._id, s]));

  const enriched = coupons.map((c) => {
    const stat = statsByCode.get(c.code);
    return {
      ...c,
      paidOrders: stat?.paidOrders ?? 0,
      paidRevenue: Math.round((stat?.paidRevenue ?? 0) * 100) / 100,
      totalDiscountGiven: Math.round((stat?.totalDiscountGiven ?? 0) * 100) / 100,
    };
  });

  return json(enriched);
});

// POST /api/admin/coupons — create a new promo code (admin)
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const body = await readJson(req);
  const payload = validateCouponPayload(body);

  const existing = await Coupon.exists({ code: payload.code });
  if (existing) {
    return fail(409, `Promo code "${payload.code}" already exists`);
  }

  try {
    const created = await Coupon.create(payload);
    return json(
      {
        ...created.toObject(),
        paidOrders: 0,
        paidRevenue: 0,
        totalDiscountGiven: 0,
      },
      201,
    );
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return fail(409, `Promo code "${payload.code}" already exists`);
    }
    throw error;
  }
});
