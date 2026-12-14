import { handler, json, fail } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { isDay, visitLog } from '@/src/server/visits';

// GET /api/admin/visits/log?date=YYYY-MM-DD&page=1 — each visit that started
// on that day (Ghana time), latest first: when, the device, where from and
// the pages seen (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const params = req.nextUrl.searchParams;
  const date = params.get('date') ?? new Date().toISOString().slice(0, 10);
  if (!isDay(date)) return fail(400, 'date must be YYYY-MM-DD');
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
  return json(await visitLog(date, page));
});
