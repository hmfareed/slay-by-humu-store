export const COUPON_TYPES = ['percentage', 'fixed', 'free_delivery'] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{3,32}$/;
export const MAX_PERCENTAGE_DISCOUNT = 95;
export const MAX_FIXED_DISCOUNT = 100_000;

export function normalizeCouponCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function isValidCouponCode(code: string): boolean {
  return COUPON_CODE_REGEX.test(code);
}

export interface CouponSummaryInput {
  type: CouponType;
  value: number;
  maxDiscount?: number | null;
}

export function formatCouponBenefit(coupon: CouponSummaryInput): string {
  if (coupon.type === 'free_delivery') {
    return 'Free Delivery';
  }
  if (coupon.type === 'percentage') {
    const pct = Number(coupon.value) || 0;
    const cap = coupon.maxDiscount && coupon.maxDiscount > 0 ? ` (max ₵${Number(coupon.maxDiscount).toFixed(2)})` : '';
    return `${pct}% off${cap}`;
  }
  return `₵${Number(coupon.value || 0).toFixed(2)} off`;
}

// Computes the GHS discount amount for a coupon against a given items subtotal and delivery fee.
// Keeps the payable order total at least ₵1.00 when the pre-discount total is >= ₵1.00 so Paystack
// never receives a zero-pesewa charge.
export function computeCouponDiscount(
  coupon: CouponSummaryInput,
  subtotal: number,
  deliveryFee: number,
): number {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeDelivery = Math.max(0, Number(deliveryFee) || 0);
  const preTotal = safeSubtotal + safeDelivery;
  if (preTotal <= 0) return 0;

  let rawDiscount = 0;
  if (coupon.type === 'free_delivery') {
    rawDiscount = safeDelivery;
  } else if (coupon.type === 'percentage') {
    const pct = Math.min(MAX_PERCENTAGE_DISCOUNT, Math.max(0, Number(coupon.value) || 0));
    rawDiscount = (safeSubtotal * pct) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
    }
    rawDiscount = Math.min(rawDiscount, safeSubtotal);
  } else if (coupon.type === 'fixed') {
    rawDiscount = Math.min(Math.max(0, Number(coupon.value) || 0), safeSubtotal);
  }

  // Leave at least ₵1.00 payable for Paystack unless the order itself was < ₵1.00
  const maxAllowed = preTotal >= 1 ? preTotal - 1 : preTotal;
  const clamped = Math.max(0, Math.min(rawDiscount, maxAllowed));
  return Math.round(clamped * 100) / 100;
}
