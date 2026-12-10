import type { Types } from 'mongoose';
import { Notification, User, type NotificationType } from './models';

// Stores a notification for a user. Clients pick it up by polling
// GET /api/notifications/poll. Failures are logged, never thrown, so a
// notification problem can't fail the request that triggered it.
export async function createNotification(
  userId: Types.ObjectId | string,
  title: string,
  message: string,
  type: NotificationType = 'system',
) {
  try {
    return await Notification.create({ user: userId, title, message, type });
  } catch (error) {
    console.error('Failed to create notification:', error);
    return null;
  }
}

// Notifies every active admin. Like createNotification, it never throws.
export async function notifyAdmins(title: string, message: string, type: NotificationType = 'order') {
  try {
    const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').lean();
    await Promise.all(admins.map((admin) => createNotification(admin._id, title, message, type)));
  } catch (error) {
    console.error('Failed to notify admins:', error);
  }
}
