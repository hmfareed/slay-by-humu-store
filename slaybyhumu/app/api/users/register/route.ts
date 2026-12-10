import bcrypt from 'bcryptjs';
import { handler, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { sessionResponse } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { EMAIL_REGEX } from '@/src/server/orderAccess';
import { EMAIL_COLLATION, normalizeEmail, passwordError } from '@/src/server/users';
import { sendWelcomeEmail } from '@/src/server/email';

// Generous because many customers on mobile networks share one public IP
const registerLimiter = rateLimit({ name: 'register', windowMs: 60 * 60 * 1000, max: 10, message: 'Too many sign-up attempts. Please try again later.' });

export const POST = handler(async (req) => {
  const limited = await registerLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const { password, phone } = body;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);

  if (!name) return fail(400, 'Name is required');
  if (!EMAIL_REGEX.test(email)) return fail(400, 'Please provide a valid email address');
  const pwError = passwordError(password);
  if (pwError) return fail(400, pwError);

  const userExists = await User.findOne({ email }).collation(EMAIL_COLLATION);
  if (userExists) return fail(400, 'User already exists');

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const user = await User.create({
    name: name.slice(0, 100),
    email,
    password: hashedPassword,
    phone: typeof phone === 'string' ? phone.trim().slice(0, 30) : '',
  });

  // Never throws: a mail outage can't block sign-up
  await sendWelcomeEmail({ to: user.email, name: user.name });

  return sessionResponse(user, 201);
});
