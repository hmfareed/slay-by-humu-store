import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { handler, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { publicUser, requireUser, setSession } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { passwordError } from '@/src/server/users';
import { sendPasswordChangedEmail } from '@/src/server/email';

const passwordLimiter = rateLimit({ name: 'password-change', windowMs: 15 * 60 * 1000, max: 10, message: 'Too many password change attempts. Please try again later.' });

// PUT /api/users/me/password — change password. Signs out every other device;
// this one gets a fresh session.
export const PUT = handler(async (req) => {
  const limited = await passwordLimiter(req);
  if (limited) return limited;

  const authUser = await requireUser(req);
  const { currentPassword, newPassword } = await readJson(req);

  if (typeof currentPassword !== 'string' || !currentPassword || !newPassword) {
    return fail(400, 'Current and new password are required');
  }
  const pwError = passwordError(newPassword);
  if (pwError) return fail(400, pwError);
  if (newPassword === currentPassword) return fail(400, 'Choose a password different from your current one');

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) return fail(400, 'Current password is incorrect');

  const salt = await bcrypt.genSalt(10);
  user.password = await bcrypt.hash(newPassword, salt);
  // A temporary password from the store has now been replaced
  user.mustChangePassword = false;
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  await sendPasswordChangedEmail({ to: user.email, name: user.name, reason: 'self_change' });

  return setSession(NextResponse.json({ message: 'Password changed successfully', user: publicUser(user) }), user);
});
