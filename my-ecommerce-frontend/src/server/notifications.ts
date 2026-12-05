import type { Types } from 'mongoose';
import { Notification, type NotificationType } from './models';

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
