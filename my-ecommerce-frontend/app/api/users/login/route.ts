import bcrypt from 'bcryptjs';
import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { generateToken } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { EMAIL_COLLATION, normalizeEmail } from '@/src/server/users';

// Per-IP limit to slow down password guessing
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login attempts. Please try again in a few minutes.' });

export const POST = handler(async (req) => {
  const limited = loginLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  const { password } = body;

  if (!email || typeof password !== 'string' || !password) {
    return fail(400, 'Invalid email or password');
  }

  const user = await User.findOne({ email }).collation(EMAIL_COLLATION);
  if (!user) return fail(400, 'Invalid email or password');

  if (!user.isActive) {
    return fail(403, 'Your account has been disabled. Please contact support.');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return fail(400, 'Invalid email or password');

  return json({ _id: user._id, name: user.name, email: user.email, role: user.role, token: generateToken(user) });
});
