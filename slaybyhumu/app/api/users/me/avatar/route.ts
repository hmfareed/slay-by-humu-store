import { handler, json, fail, readForm } from '@/src/server/http';
import { publicUser, requireUser } from '@/src/server/auth';
import { deleteImages, uploadImage } from '@/src/server/cloudinary';
import { User } from '@/src/server/models';

// PUT /api/users/me/avatar — upload a profile picture (multipart field "avatar")
export const PUT = handler(async (req) => {
  const authUser = await requireUser(req);
  const { files } = await readForm(req, 'avatar', 1);
  if (files.length === 0) return fail(400, 'No image file provided');

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  const previousAvatar = user.avatar;
  user.avatar = await uploadImage(files[0], {
    folder: 'slaybyhumu_avatars',
    width: 400,
    height: 400,
    crop: 'fill',
  });
  await user.save();

  if (previousAvatar && previousAvatar !== user.avatar) {
    await deleteImages([previousAvatar]);
  }

  return json(publicUser(user));
});

// DELETE /api/users/me/avatar — remove the signed-in user's profile picture
export const DELETE = handler(async (req) => {
  const authUser = await requireUser(req);
  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  const previousAvatar = user.avatar;
  user.avatar = '';
  await user.save();

  if (previousAvatar) {
    await deleteImages([previousAvatar]);
  }

  return json(publicUser(user));
});
