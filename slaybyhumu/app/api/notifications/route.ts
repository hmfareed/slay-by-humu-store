import { handler, json } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Notification } from '@/src/server/models';

// GET /api/notifications — all of the user's notifications, newest first
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  return json(await Notification.find({ user: user.id }).sort({ createdAt: -1 }));
});

// PUT /api/notifications — mark all of the user's unread notifications as read
export const PUT = handler(async (req) => {
  const user = await requireUser(req);
  const result = await Notification.updateMany(
    { user: user.id, isRead: false },
    { $set: { isRead: true } },
  );
  return json({ success: true, modifiedCount: result.modifiedCount });
});
