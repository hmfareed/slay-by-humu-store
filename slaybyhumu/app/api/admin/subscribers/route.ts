import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Subscriber } from '@/src/server/models';

// GET /api/admin/subscribers — list VIP newsletter subscribers newest first (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const subscribers = await Subscriber.find()
    .populate('user', 'name')
    .sort({ createdAt: -1 })
    .lean();

  return json(subscribers);
});
