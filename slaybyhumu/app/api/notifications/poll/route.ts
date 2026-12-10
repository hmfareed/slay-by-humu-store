import { handler, json } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Notification } from '@/src/server/models';

// Replaces the Socket.IO push (Vercel functions can't hold a socket open).
//
// GET /api/notifications/poll?since=<serverTime from the previous poll>
// returns { notifications, serverTime }. The first call, without `since`,
// returns no notifications, only the serverTime to poll from.
//
// Using the server's clock means a wrong clock on the customer's phone can't
// make it miss or repeat notifications. The query reaches back OVERLAP_MS
// further than `since` so a notification saved while the previous poll was
// running isn't missed; the client drops any it has already shown by _id.
const OVERLAP_MS = 5000;
const MAX_RESULTS = 20;

export const GET = handler(async (req) => {
  const user = await requireUser(req);
  const serverTime = new Date();

  const since = new Date(req.nextUrl.searchParams.get('since') ?? '');
  if (Number.isNaN(since.getTime())) {
    return json({ notifications: [], serverTime });
  }

  const notifications = await Notification.find({
    user: user.id,
    createdAt: { $gt: new Date(since.getTime() - OVERLAP_MS) },
  })
    .sort({ createdAt: -1 })
    .limit(MAX_RESULTS);

  return json({ notifications, serverTime });
});
