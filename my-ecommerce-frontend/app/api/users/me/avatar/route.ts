import { handler, json, fail, readForm } from '@/src/server/http';
import { generateToken, requireUser } from '@/src/server/auth';
import { uploadImage } from '@/src/server/cloudinary';
import { User } from '@/src/server/models';

// PUT /api/users/me/avatar — upload a profile picture (multipart field "avatar")
export const PUT = handler(async (req) => {
  const authUser = await requireUser(req);
  const { files } = await readForm(req, 'avatar', 1);
  if (files.length === 0) return fail(400, 'No image file provided');

  const user = await User.findById(authUser.id);
  if (!user) return fail(404, 'User not found');

  user.avatar = await uploadImage(files[0], {
    folder: 'slaybyhumu_avatars',
    width: 400,
    height: 400,
    crop: 'fill',
  });
  await user.save();

  return json({
    _id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    token: generateToken(user),
  });
});
