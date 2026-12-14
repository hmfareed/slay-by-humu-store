import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { VISIT_RANGES, visitStats } from '@/src/server/visits';

// GET /api/admin/visits?days=7|14|30|90 — visits per day, devices, sources
// and top pages over the last few days, today included (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const asked = Number(req.nextUrl.searchParams.get('days'));
  const days = (VISIT_RANGES as readonly number[]).includes(asked) ? asked : 7;
  return json(await visitStats(days));
});
