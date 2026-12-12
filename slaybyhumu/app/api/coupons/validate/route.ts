import { handler, json, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { evaluateCoupon } from '@/src/server/coupons';

const validateCouponLimiter = rateLimit({
  name: 'coupon-validate',
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many promo code attempts. Please wait a few minutes and try again.',
});

// POST /api/coupons/validate — preview a promo code discount during checkout
export const POST = handler(async (req) => {
  const limited = await validateCouponLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const subtotal = Number(body.subtotal);
  const deliveryFee = body.deliveryFee !== undefined ? Number(body.deliveryFee) : 0;

  if (!Number.isFinite(subtotal) || subtotal < 0) {
    return json({ message: 'Invalid order subtotal' }, 400);
  }
  if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
    return json({ message: 'Invalid delivery fee' }, 400);
  }

  const evaluated = await evaluateCoupon({
    code: body.code,
    subtotal,
    deliveryFee,
  });

  return json({
    valid: true,
    code: evaluated.code,
    type: evaluated.type,
    value: evaluated.value,
    maxDiscount: evaluated.maxDiscount,
    minOrderAmount: evaluated.minOrderAmount,
    description: evaluated.description,
    discountAmount: evaluated.discountAmount,
    summary: evaluated.summary,
  });
});
