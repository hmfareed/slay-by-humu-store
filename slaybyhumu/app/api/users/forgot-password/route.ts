import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { User } from '@/src/server/models';
import { EMAIL_REGEX, generateAccessToken, hashToken } from '@/src/server/orderAccess';
import { EMAIL_COLLATION, normalizeEmail } from '@/src/server/users';
import { sendPasswordResetEmail } from '@/src/server/email';

const RESET_TTL_MINUTES = 30;
const RESET_TTL_MS = RESET_TTL_MINUTES * 60 * 1000;

const forgotPasswordLimiter = rateLimit({
  name: 'forgot-password',
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many password reset requests. Please try again later.',
});

const resolveBaseUrl = (requestOrigin: string) => {
  const raw = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return requestOrigin;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.startsWith('localhost') || raw.startsWith('127.0.0.1') ? `http://${raw}` : `https://${raw}`;
};

const GENERIC_RESPONSE = {
  message: 'If an account exists for that email address, we have sent a password reset link.',
};

// POST /api/users/forgot-password — issue a one-time reset link by email.
// Always responds with the same message so callers cannot probe which emails
// are registered.
export const POST = handler(async (req) => {
  const limited = await forgotPasswordLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const email = normalizeEmail(body.email);

  if (!EMAIL_REGEX.test(email)) {
    return fail(400, 'Please enter a valid email address');
  }

  const user = await User.findOne({ email }).collation(EMAIL_COLLATION);
  if (!user || user.isActive === false) {
    return json(GENERIC_RESPONSE, 200, { 'Cache-Control': 'no-store' });
  }

  const rawToken = generateAccessToken();
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL_MS);
  await user.save();

  const resetUrl = `${resolveBaseUrl(req.nextUrl.origin)}/reset-password?token=${encodeURIComponent(rawToken)}`;
  await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    resetUrl,
    expiresInMinutes: RESET_TTL_MINUTES,
  });

  return json(GENERIC_RESPONSE, 200, { 'Cache-Control': 'no-store' });
});
