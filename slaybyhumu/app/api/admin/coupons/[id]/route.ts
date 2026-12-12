import { handler, json, fail, readJson, isObjectId } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Coupon } from '@/src/server/models';
import { validateCouponPayload } from '@/src/server/coupons';

type Params = { id: string };

// PUT /api/admin/coupons/:id — update a promo code's settings (admin)
export const PUT = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid coupon ID');

  const body = await readJson(req);
  const payload = validateCouponPayload(body);

  const existing = await Coupon.findById(id);
  if (!existing) return fail(404, 'Promo code not found');

  if (existing.code !== payload.code) {
    const duplicate = await Coupon.exists({ code: payload.code, _id: { $ne: id } });
    if (duplicate) {
      return fail(409, `Promo code "${payload.code}" already exists`);
    }
  }

  existing.code = payload.code;
  existing.type = payload.type;
  existing.value = payload.value;
  existing.description = payload.description;
  existing.minOrderAmount = payload.minOrderAmount;
  existing.maxDiscount = payload.maxDiscount;
  existing.maxUses = payload.maxUses;
  existing.expiresAt = payload.expiresAt;
  existing.isActive = payload.isActive;

  try {
    await existing.save();
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return fail(409, `Promo code "${payload.code}" already exists`);
    }
    throw error;
  }

  return json(existing.toObject());
});

// PATCH /api/admin/coupons/:id — quick toggle active status (admin)
export const PATCH = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid coupon ID');

  const body = await readJson(req);
  if (typeof body.isActive !== 'boolean') {
    return fail(400, 'isActive must be true or false');
  }

  const updated = await Coupon.findByIdAndUpdate(
    id,
    { $set: { isActive: body.isActive } },
    { new: true },
  ).lean();

  if (!updated) return fail(404, 'Promo code not found');
  return json(updated);
});

// DELETE /api/admin/coupons/:id — delete a promo code (past orders keep their snapshot)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid coupon ID');

  const deleted = await Coupon.findByIdAndDelete(id).lean();
  if (!deleted) return fail(404, 'Promo code not found');
  return json({ message: 'Promo code deleted', id });
});
