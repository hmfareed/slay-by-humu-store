import { handler, json, fail, isObjectId } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Subscriber } from '@/src/server/models';

type Params = { id: string };

// DELETE /api/admin/subscribers/:id — remove a subscriber from the VIP list (admin)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid subscriber ID');

  const deleted = await Subscriber.findByIdAndDelete(id).lean();
  if (!deleted) return fail(404, 'Subscriber not found');

  return json({ message: 'Subscriber removed', id });
});
