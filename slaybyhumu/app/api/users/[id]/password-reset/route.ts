import bcrypt from 'bcryptjs';
import { handler, json, fail, isObjectId } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { User } from '@/src/server/models';
import { createNotification } from '@/src/server/notifications';
import { generateTemporaryPassword } from '@/src/server/users';
import { sendPasswordChangedEmail } from '@/src/server/email';

// POST /api/users/:id/password-reset — give a customer who is locked out a
// temporary password (admin). The password is returned once, for the admin to
// pass on (WhatsApp, a call); only its hash is stored.
export const POST = handler<{ id: string }>(async (req, { id }) => {
  const admin = await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid user');

  const user = await User.findById(id);
  if (!user) return fail(404, 'User not found');

  // Admins change their own password in Settings; one admin can't take over another's account
  if (user._id.toString() === admin.id) return fail(400, 'Change your own password in Settings');
  if (user.role === 'admin') return fail(400, "Cannot reset another admin's password");

  const temporaryPassword = generateTemporaryPassword();
  user.password = await bcrypt.hash(temporaryPassword, await bcrypt.genSalt(10));
  // The customer must replace it with their own the next time they sign in
  user.mustChangePassword = true;
  // Signs the customer out everywhere, in case someone else had their account
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();
  console.log(`Admin ${admin.id} reset the password for user ${user._id}`);

  await createNotification(
    user._id,
    'Your password was reset 🔑',
    'The store set a temporary password for your account. You will be asked to choose a new one when you next sign in.',
    'account',
  );
  // The temporary password itself is never emailed; the admin passes it on directly
  await sendPasswordChangedEmail({ to: user.email, name: user.name, reason: 'admin_reset' });

  // Never cached: the response holds a working password
  return json(
    { message: 'Temporary password created', temporaryPassword },
    200,
    { 'Cache-Control': 'no-store' },
  );
});
