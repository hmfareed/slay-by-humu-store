import type { Types } from 'mongoose';
import { Notification, User, type NotificationType } from './models';
import { getStoreSettings } from './storeSettings';
import type { StoreNotificationsConfig } from '@/src/lib/storeSettings';

type NotificationOptions = {
  /** When set, skips creating the notification if the store setting toggle is turned off. */
  settingKey?: keyof StoreNotificationsConfig;
  /** Skip checking the recipient user's personal notificationPreferences (used for admin/system alerts). */
  ignoreUserPreferences?: boolean;
};

async function isStoreNotificationEnabled(settingKey?: keyof StoreNotificationsConfig): Promise<boolean> {
  if (!settingKey) return true;
  try {
    const settings = await getStoreSettings();
    return settings.notifications[settingKey] !== false;
  } catch (error) {
    console.error('Failed to check notification settings; defaulting to enabled:', error);
    return true;
  }
}

async function isUserNotificationEnabled(
  userId: Types.ObjectId | string,
  type: NotificationType,
): Promise<boolean> {
  // Security/account alerts (e.g. password reset) are always delivered
  if (type === 'account') return true;
  try {
    const user = await User.findById(userId).select('role notificationPreferences').lean();
    if (!user) return true;
    const prefs = user.notificationPreferences;
    if (!prefs) return true;
    if (type === 'order') return prefs.orderUpdates !== false;
    if (type === 'system' && user.role !== 'admin') return prefs.promotions !== false;
    return true;
  } catch (error) {
    console.error('Failed to check user notification preferences; defaulting to enabled:', error);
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
    if (!(await isStoreNotificationEnabled(options?.settingKey))) return null;
    if (!options?.ignoreUserPreferences && !(await isUserNotificationEnabled(userId, type))) {
      return null;
    }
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
    if (!(await isStoreNotificationEnabled(options?.settingKey))) return;
    const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').lean();
    await Promise.all(
      admins.map((admin) =>
        createNotification(admin._id, title, message, type, { ignoreUserPreferences: true }),
      ),
    );
  } catch (error) {
    console.error('Failed to notify admins:', error);
  }
}
