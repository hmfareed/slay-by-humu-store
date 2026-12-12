import type { Types } from 'mongoose';
import { HttpError } from './http';
import { Coupon, type ICoupon } from './models';
import {
  COUPON_TYPES,
  MAX_FIXED_DISCOUNT,
  MAX_PERCENTAGE_DISCOUNT,
  computeCouponDiscount,
  formatCouponBenefit,
  isValidCouponCode,
  normalizeCouponCode,
  type CouponType,
} from '@/src/lib/coupons';

export interface ValidatedCouponResult {
  coupon: ICoupon;
  code: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  description: string;
  discountAmount: number;
  summary: string;
}

export async function evaluateCoupon(input: {
  code: unknown;
  subtotal: number;
  deliveryFee: number;
}): Promise<ValidatedCouponResult> {
  const code = normalizeCouponCode(input.code);
  if (!code) {
    throw new HttpError(400, 'Please enter a promo code');
  }
  if (!isValidCouponCode(code)) {
    throw new HttpError(400, 'Invalid promo code');
  }

  const coupon = await Coupon.findOne({ code }).lean<ICoupon | null>();
  if (!coupon) {
    throw new HttpError(404, 'Promo code not found');
  }
  if (!coupon.isActive) {
    throw new HttpError(400, 'This promo code is currently inactive');
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()) {
    throw new HttpError(400, 'This promo code has expired');
  }
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
    throw new HttpError(400, 'This promo code has reached its usage limit');
  }

  const subtotal = Math.max(0, Number(input.subtotal) || 0);
  const deliveryFee = Math.max(0, Number(input.deliveryFee) || 0);

  if (coupon.minOrderAmount > 0 && subtotal < coupon.minOrderAmount) {
    throw new HttpError(
      400,
      `Spend at least ₵${coupon.minOrderAmount.toFixed(2)} (items subtotal) to use ${coupon.code}`,
    );
  }

  const discountAmount = computeCouponDiscount(
    { type: coupon.type, value: coupon.value, maxDiscount: coupon.maxDiscount },
    subtotal,
    deliveryFee,
  );

  return {
    coupon,
    code: coupon.code,
    type: coupon.type,
    value: coupon.value,
    maxDiscount: coupon.maxDiscount ?? null,
    minOrderAmount: coupon.minOrderAmount || 0,
    description: coupon.description || '',
    discountAmount,
    summary: formatCouponBenefit({
      type: coupon.type,
      value: coupon.value,
      maxDiscount: coupon.maxDiscount,
    }),
  };
}

// Atomically reserves one redemption of a coupon, guaranteeing concurrent orders cannot exceed maxUses.
export async function reserveCouponUsage(coupon: Pick<ICoupon, '_id' | 'maxUses'>): Promise<void> {
  const filter: Record<string, unknown> = {
    _id: coupon._id,
    isActive: true,
    $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
  };
  if (coupon.maxUses != null) {
    filter.usedCount = { $lt: coupon.maxUses };
  }

  const updated = await Coupon.findOneAndUpdate(filter, { $inc: { usedCount: 1 } }, { new: true });
  if (!updated) {
    throw new HttpError(400, 'This promo code is no longer available or has reached its usage limit');
  }
}

// Releases a previously reserved redemption (used if order creation fails right after reservation).
export async function releaseCouponUsage(couponId: Types.ObjectId | string | null | undefined): Promise<void> {
  if (!couponId) return;
  try {
    await Coupon.findOneAndUpdate(
      { _id: couponId, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
    );
  } catch (error) {
    console.error('Failed to release coupon usage:', error);
  }
}

export interface CouponInputPayload {
  code: string;
  type: CouponType;
  value: number;
  description: string;
  minOrderAmount: number;
  maxDiscount: number | null;
  maxUses: number | null;
  expiresAt: Date | null;
  isActive: boolean;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

// Validates a full create/update payload for an admin coupon.
export function validateCouponPayload(body: unknown): CouponInputPayload {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }

  const code = normalizeCouponCode(body.code);
  if (!code || !isValidCouponCode(code)) {
    throw new HttpError(
      400,
      'Promo code must be 3–32 characters using only letters, numbers, hyphens, or underscores',
    );
  }

  const type = body.type as CouponType;
  if (!COUPON_TYPES.includes(type)) {
    throw new HttpError(400, 'Discount type must be percentage, fixed, or free_delivery');
  }

  let value = 0;
  if (type === 'percentage') {
    const parsed = Number(body.value);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > MAX_PERCENTAGE_DISCOUNT) {
      throw new HttpError(400, `Percentage discount must be between 1 and ${MAX_PERCENTAGE_DISCOUNT}`);
    }
    value = Math.round(parsed * 100) / 100;
  } else if (type === 'fixed') {
    const parsed = Number(body.value);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_FIXED_DISCOUNT) {
      throw new HttpError(400, `Fixed discount must be greater than 0 and at most ₵${MAX_FIXED_DISCOUNT}`);
    }
    value = Math.round(parsed * 100) / 100;
  } else {
    value = 0;
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 200) {
    throw new HttpError(400, 'Description / note must be 200 characters or fewer');
  }

  let minOrderAmount = 0;
  if (body.minOrderAmount !== undefined && body.minOrderAmount !== null && body.minOrderAmount !== '') {
    const parsed = Number(body.minOrderAmount);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
      throw new HttpError(400, 'Minimum order amount must be 0 or greater');
    }
    minOrderAmount = Math.round(parsed * 100) / 100;
  }

  let maxDiscount: number | null = null;
  if (type === 'percentage' && body.maxDiscount !== undefined && body.maxDiscount !== null && body.maxDiscount !== '') {
    const parsed = Number(body.maxDiscount);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_FIXED_DISCOUNT) {
      throw new HttpError(400, 'Maximum discount cap must be greater than 0');
    }
    maxDiscount = Math.round(parsed * 100) / 100;
  }

  let maxUses: number | null = null;
  if (body.maxUses !== undefined && body.maxUses !== null && body.maxUses !== '') {
    const parsed = Number(body.maxUses);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1_000_000) {
      throw new HttpError(400, 'Usage limit must be a whole number of at least 1');
    }
    maxUses = parsed;
  }

  let expiresAt: Date | null = null;
  if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
    if (typeof body.expiresAt !== 'string') {
      throw new HttpError(400, 'Expiry date must be a valid date string');
    }
    const parsed = new Date(body.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpError(400, 'Expiry date is invalid');
    }
    expiresAt = parsed;
  }

  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  return {
    code,
    type,
    value,
    description,
    minOrderAmount,
    maxDiscount,
    maxUses,
    expiresAt,
    isActive,
  };
}
