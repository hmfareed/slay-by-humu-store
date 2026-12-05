import { handler, json, fail, readJson } from '@/src/server/http';
import { generateToken, requireUser } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { EMAIL_REGEX } from '@/src/server/orderAccess';
import { EMAIL_COLLATION, normalizeEmail } from '@/src/server/users';

// GET /api/users/me — current user profile
export const GET = handler(async (req) => {
  const authUser = await requireUser(req);
  const user = await User.findById(authUser.id).select('-password');
  if (!user) return fail(404, 'User not found');
  return json(user);
});

// PUT /api/users/me — update profile (name, email, phone)
export const PUT = handler(async (req) => {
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
    const taken = await User.findOne({ email, _id: { $ne: user._id } }).collation(EMAIL_COLLATION);
    if (taken) return fail(400, 'That email is already in use');
    user.email = email;
  }
  if (body.phone !== undefined) user.phone = body.phone;

  await user.save();

  return json({ _id: user._id, name: user.name, email: user.email, role: user.role, token: generateToken(user) });
});
