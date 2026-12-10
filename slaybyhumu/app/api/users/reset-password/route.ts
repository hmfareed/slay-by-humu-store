import bcrypt from 'bcryptjs';
import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { User } from '@/src/server/models';
import { hashToken } from '@/src/server/orderAccess';
import { TOKEN_REGEX } from '@/src/server/orders';
import { passwordError } from '@/src/server/users';
import { createNotification } from '@/src/server/notifications';
import { sendPasswordChangedEmail } from '@/src/server/email';

const resetPasswordLimiter = rateLimit({
  name: 'reset-password',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password reset attempts. Please try again later.',
});

// POST /api/users/reset-password — consume a one-time reset token and set a new password.
export const POST = handler(async (req) => {
  const limited = await resetPasswordLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const newPassword = body.newPassword;

  if (!TOKEN_REGEX.test(token)) {
    return fail(400, 'This password reset link is invalid or has expired.');
  }

  const pwError = passwordError(newPassword);
  if (pwError) return fail(400, pwError);

  const tokenHash = hashToken(token);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    isActive: { $ne: false },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    return fail(400, 'This password reset link is invalid or has expired.');
  }

  const salt = await bcrypt.genSalt(10);
  user.password = await bcrypt.hash(newPassword, salt);
  user.mustChangePassword = false;
  // Invalidates every existing session across all devices
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  await createNotification(
    user._id,
    'Password Updated',
    'Your password was recently reset. If this was not you, please contact support immediately.',
    'account',
  );
  await sendPasswordChangedEmail({ to: user.email, name: user.name, reason: 'reset_link' });

  return json(
    { message: 'Your password has been reset. You can now sign in with your new password.' },
    200,
    { 'Cache-Control': 'no-store' },
  );
});
