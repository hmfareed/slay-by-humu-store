import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order } from '@/src/server/models';

const DEFAULT_HOURS = 48;
const MIN_HOURS = 1;
const MAX_HOURS = 720; // 30 days

// POST /api/admin/orders/cancel-stale — safely cancel abandoned unpaid pending orders
// older than `olderThanHours` (default 48h). Paid, refunded, or already-processing
// orders are never touched.
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const body: Record<string, unknown> = await readJson(req).catch(() => ({}));

  const rawHours = body.olderThanHours === undefined ? DEFAULT_HOURS : Number(body.olderThanHours);
  if (!Number.isFinite(rawHours) || !Number.isInteger(rawHours) || rawHours < MIN_HOURS || rawHours > MAX_HOURS) {
    return fail(400, `olderThanHours must be a whole number between ${MIN_HOURS} and ${MAX_HOURS}.`);
  }

  const cutoff = new Date(Date.now() - rawHours * 60 * 60 * 1000);
  const result = await Order.updateMany(
    {
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: { $lte: cutoff },
    },
    {
      $set: { status: 'cancelled' },
    },
  );

  return json({
    success: true,
    cancelledCount: result.modifiedCount,
    olderThanHours: rawHours,
    cutoff: cutoff.toISOString(),
  });
});
