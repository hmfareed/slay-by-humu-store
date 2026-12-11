import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { clearSession, publicUser, requireUser } from '@/src/server/auth';
import { deleteAccount } from '@/src/server/accountDeletion';
import {
  DEFAULT_USER_NOTIFICATION_PREFERENCES,
  Order,
  User,
  type IUserNotificationPreferences,
} from '@/src/server/models';
import { EMAIL_REGEX } from '@/src/server/orderAccess';
import { EMAIL_COLLATION, normalizeEmail } from '@/src/server/users';
import { CHECKOUT_LIMITS, isValidPhone } from '@/src/lib/checkout';

const profileUpdateLimiter = rateLimit({
  name: 'profile-update',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many profile update attempts. Please try again later.',
});

const deleteAccountLimiter = rateLimit({
  name: 'account-delete',
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many account deletion attempts. Please try again later.',
});

const ALLOWED_UPDATE_FIELDS = new Set([
  'name',
  'email',
  'phone',
  'currentPassword',
  'notificationPreferences',
]);

const ALLOWED_PREF_FIELDS = new Set(['orderUpdates', 'promotions']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const normalizeNotificationPrefs = (
  prefs?: Partial<IUserNotificationPreferences> | null,
): IUserNotificationPreferences => ({
  orderUpdates: prefs?.orderUpdates ?? DEFAULT_USER_NOTIFICATION_PREFERENCES.orderUpdates,
  promotions: prefs?.promotions ?? DEFAULT_USER_NOTIFICATION_PREFERENCES.promotions,
});

// GET /api/users/me — current user profile (without password)
export const GET = handler(async (req) => {
  const authUser = await requireUser(req);
  const [user, hasPreviousOrder] = await Promise.all([
    User.findById(authUser.id).select('-password').lean(),
    Order.exists({ user: authUser.id }),
  ]);
  if (!user) return fail(404, 'User not found');
  return json({
    ...user,
    hasOrders: !!hasPreviousOrder,
    notificationPreferences: normalizeNotificationPrefs(user.notificationPreferences),
  });
});

// PUT /api/users/me — update profile (name, email, phone) and/or notification preferences.
// Changing email requires currentPassword. Unknown fields are rejected.
export const PUT = handler(async (req) => {
  const limited = await profileUpdateLimiter(req);
  if (limited) return limited;

  const authUser = await requireUser(req);
  const body = await readJson(req);

  if (!isPlainObject(body)) return fail(400, 'Request body must be a JSON object');

  const keys = Object.keys(body);
  if (keys.length === 0) return fail(400, 'No profile fields provided');

  const unknown = keys.filter((k) => !ALLOWED_UPDATE_FIELDS.has(k));
  if (unknown.length > 0) {
    return fail(400, `Unknown field(s): ${unknown.join(', ')}`);
  }

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  if ('name' in body) {
    if (typeof body.name !== 'string') return fail(400, 'Name must be a string');
    const trimmed = body.name.trim();
    if (!trimmed) return fail(400, 'Name cannot be empty');
    if (trimmed.length > CHECKOUT_LIMITS.name) {
      return fail(400, `Name must be ${CHECKOUT_LIMITS.name} characters or fewer`);
    }
    user.name = trimmed;
  }

  if ('phone' in body) {
    if (typeof body.phone !== 'string') return fail(400, 'Phone number must be a string');
    const trimmed = body.phone.trim();
    if (trimmed && (trimmed.length > CHECKOUT_LIMITS.phone || !isValidPhone(trimmed))) {
      return fail(400, 'Please enter a valid phone number');
    }
    user.phone = trimmed;
  }

  if ('email' in body && body.email !== '') {
    if (typeof body.email !== 'string') return fail(400, 'Email must be a string');
    const email = normalizeEmail(body.email);
    if (!EMAIL_REGEX.test(email)) return fail(400, 'Please provide a valid email address');
    if (email !== user.email.toLowerCase()) {
      if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
        return fail(400, 'Current password is required to change your email');
      }
      const isMatch = await bcrypt.compare(body.currentPassword, user.password);
      if (!isMatch) return fail(400, 'Current password is incorrect');

      const taken = await User.findOne({ email, _id: { $ne: user._id } }).collation(EMAIL_COLLATION);
      if (taken) return fail(400, 'That email is already in use');
      user.email = email;
    }
  }

  if ('notificationPreferences' in body) {
    if (!isPlainObject(body.notificationPreferences)) {
      return fail(400, 'Notification preferences must be an object');
    }
    const prefKeys = Object.keys(body.notificationPreferences);
    if (prefKeys.length === 0) return fail(400, 'Provide at least one notification preference');

    const unknownPrefs = prefKeys.filter((k) => !ALLOWED_PREF_FIELDS.has(k));
    if (unknownPrefs.length > 0) {
      return fail(400, `Unknown notification preference(s): ${unknownPrefs.join(', ')}`);
    }

    const current = normalizeNotificationPrefs(user.notificationPreferences);
    const next = { ...current };

    if ('orderUpdates' in body.notificationPreferences) {
      if (typeof body.notificationPreferences.orderUpdates !== 'boolean') {
        return fail(400, 'orderUpdates must be true or false');
      }
      next.orderUpdates = body.notificationPreferences.orderUpdates;
    }
    if ('promotions' in body.notificationPreferences) {
      if (typeof body.notificationPreferences.promotions !== 'boolean') {
        return fail(400, 'promotions must be true or false');
      }
      next.promotions = body.notificationPreferences.promotions;
    }

    user.notificationPreferences = next;
  }

  await user.save();

  return json({
    ...publicUser(user),
    phone: user.phone,
    notificationPreferences: normalizeNotificationPrefs(user.notificationPreferences),
  });
});

// DELETE /api/users/me — self-service customer account deletion.
// Requires confirmation ("DELETE") + current password, calls deleteAccount, and signs out.
export const DELETE = handler(async (req) => {
  const limited = await deleteAccountLimiter(req);
  if (limited) return limited;

  const authUser = await requireUser(req);
  const body = await readJson(req);

  if (!isPlainObject(body)) return fail(400, 'Request body must be a JSON object');

  const confirmation = typeof body.confirmation === 'string' ? body.confirmation.trim() : '';
  const password =
    typeof body.currentPassword === 'string'
      ? body.currentPassword
      : typeof body.password === 'string'
        ? body.password
        : '';

  if (confirmation !== 'DELETE') {
    return fail(400, 'Type DELETE to confirm account deletion');
  }
  if (!password) {
    return fail(400, 'Current password is required to delete your account');
  }

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  if (user.role === 'admin') {
    return fail(400, 'Admin accounts cannot be deleted from customer settings');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return fail(400, 'Current password is incorrect');
  }

  await deleteAccount(authUser.id);

  return clearSession(NextResponse.json({ message: 'Your account has been deleted' }));
});
