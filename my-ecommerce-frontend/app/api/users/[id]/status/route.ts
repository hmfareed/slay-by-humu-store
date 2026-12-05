import { handler, json, fail } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { User } from '@/src/server/models';

// PUT /api/users/:id/status — enable/disable an account (admin)
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  const admin = await requireAdmin(req);

  const user = await User.findById(id);
  if (!user) return fail(404, 'User not found');

  if (user._id.toString() === admin.id) return fail(400, 'You cannot disable your own account');

  user.isActive = !user.isActive;
  await user.save();

  return json({ message: `User ${user.isActive ? 'enabled' : 'disabled'} successfully`, isActive: user.isActive });
});
