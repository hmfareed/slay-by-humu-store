import type { Types } from 'mongoose';
import { Notification, User, type NotificationType } from './models';
import { getStoreSettings } from './storeSettings';
import type { StoreNotificationsConfig } from '@/src/lib/storeSettings';

type NotificationOptions = {
  /** When set, skips creating the notification if the store setting toggle is turned off. */
  settingKey?: keyof StoreNotificationsConfig;
};

async function isNotificationEnabled(settingKey?: keyof StoreNotificationsConfig): Promise<boolean> {
  if (!settingKey) return true;
  try {
    const settings = await getStoreSettings();
    return settings.notifications[settingKey] !== false;
  } catch (error) {
    console.error('Failed to check notification settings; defaulting to enabled:', error);
    return true;
  }
}

// Stores a notification for a user. Clients pick it up by polling
// GET /api/notifications/poll. Failures are logged, never thrown, so a
// notification problem can't fail the request that triggered it.
export async function createNotification(
  userId: Types.ObjectId | string,
  title: string,
  message: string,
  type: NotificationType = 'system',
  options?: NotificationOptions,
) {
  try {
    if (!(await isNotificationEnabled(options?.settingKey))) return null;
    return await Notification.create({ user: userId, title, message, type });
  } catch (error) {
    console.error('Failed to create notification:', error);
    return null;
  }
}

// Notifies every active admin. Like createNotification, it never throws.
export async function notifyAdmins(
  title: string,
  message: string,
  type: NotificationType = 'order',
  options?: NotificationOptions,
) {
  try {
    if (!(await isNotificationEnabled(options?.settingKey))) return;
    const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').lean();
    await Promise.all(admins.map((admin) => createNotification(admin._id, title, message, type)));
  } catch (error) {
    console.error('Failed to notify admins:', error);
  }
}
