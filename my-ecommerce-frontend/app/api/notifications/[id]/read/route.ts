import { handler, json, fail } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Notification } from '@/src/server/models';

// PUT /api/notifications/:id/read
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  const user = await requireUser(req);
  const notification = await Notification.findById(id);
  if (!notification) return fail(404, 'Notification not found');
  if (notification.user.toString() !== user.id) return fail(401, 'Not authorized');

  notification.isRead = true;
  await notification.save();
  return json(notification);
});
