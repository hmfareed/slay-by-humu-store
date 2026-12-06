import { handler, json, fail, readJson, isObjectId } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { ErrorEvent } from '@/src/server/models';

// PATCH /api/admin/errors/:id { resolved } — mark an error fixed, or reopen it (admin).
// A resolved error that happens again reopens by itself.
export const PATCH = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid error');
  const { resolved } = await readJson(req);
  if (typeof resolved !== 'boolean') return fail(400, 'resolved must be true or false');

  const error = await ErrorEvent.findByIdAndUpdate(id, { $set: { resolved } }, { new: true }).select('-fingerprint');
  if (!error) return fail(404, 'Error not found');
  return json(error);
});
