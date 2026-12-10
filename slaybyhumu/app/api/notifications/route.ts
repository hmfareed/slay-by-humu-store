import { handler, json } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Notification } from '@/src/server/models';

// GET /api/notifications — all of the user's notifications, newest first
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  return json(await Notification.find({ user: user.id }).sort({ createdAt: -1 }));
});
