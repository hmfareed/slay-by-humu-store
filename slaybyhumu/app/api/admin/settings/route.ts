import { handler, json, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { getAdminStoreSettings, updateStoreSettings } from '@/src/server/storeSettings';

// GET /api/admin/settings — validated store settings, change history, and read-only Paystack status (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json(await getAdminStoreSettings());
});

// PUT /api/admin/settings — validate and merge allowed settings updates, recording change history (admin)
export const PUT = handler(async (req) => {
  const admin = await requireAdmin(req);
  const body = await readJson(req);
  const updated = await updateStoreSettings(body, { id: admin.id, name: admin.name });
  return json(updated);
});
