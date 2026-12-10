import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { recordError } from '@/src/server/errorLog';
import { Notification, User } from '@/src/server/models';
import { createNotification } from '@/src/server/notifications';

// POST /api/admin/messages — send a notification to one user or all customers (admin).
// Customers see it on their next poll of /api/notifications/poll.
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const { title, message, targetUserId } = await readJson(req);
  if (!title || !message) return fail(400, 'Title and message are required');

  try {
    if (targetUserId && targetUserId !== 'all') {
      await createNotification(targetUserId, title, message, 'system');
      return json({ message: 'Message sent successfully to the user' });
    }

    const users = await User.find({
      role: 'user',
      'notificationPreferences.promotions': { $ne: false },
    }).select('_id');
    if (users.length > 0) {
      await Notification.insertMany(users.map((user) => ({ user: user._id, title, message, type: 'system' })));
    }
    return json({ message: `Message broadcasted to ${users.length} users successfully` });
  } catch (error) {
    console.error('Error sending message:', error);
    await recordError({ source: 'api', error, path: '/api/admin/messages', method: 'POST' });
    return json({ message: 'Failed to send message' }, 500);
  }
});
