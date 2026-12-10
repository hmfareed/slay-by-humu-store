import bcrypt from 'bcryptjs';
import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { publicUser, requireUser } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { EMAIL_REGEX } from '@/src/server/orderAccess';
import { EMAIL_COLLATION, normalizeEmail } from '@/src/server/users';

const profileUpdateLimiter = rateLimit({
  name: 'profile-update',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many profile update attempts. Please try again later.',
});

// GET /api/users/me — current user profile
export const GET = handler(async (req) => {
  const authUser = await requireUser(req);
  const user = await User.findById(authUser.id).select('-password');
  if (!user) return fail(404, 'User not found');
  return json(user);
});

// PUT /api/users/me — update profile (name, email, phone).
// Changing the email requires the current password.
export const PUT = handler(async (req) => {
  const limited = await profileUpdateLimiter(req);
  if (limited) return limited;

  const authUser = await requireUser(req);
  const body = await readJson(req);

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  if (typeof body.name === 'string' && body.name.trim()) {
    user.name = body.name.trim().slice(0, 100);
  }
  if (body.email !== undefined && body.email !== '') {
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
  if (body.phone !== undefined) user.phone = body.phone;

  await user.save();

  return json(publicUser(user));
});
