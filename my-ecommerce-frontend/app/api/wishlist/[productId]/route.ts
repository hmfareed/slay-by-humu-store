import { handler, json, fail } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Wishlist } from '@/src/server/models';

// DELETE /api/wishlist/:productId
export const DELETE = handler<{ productId: string }>(async (req, { productId }) => {
  const user = await requireUser(req);
  const wishlist = await Wishlist.findOne({ user: user.id });
  if (!wishlist) return fail(404, 'Wishlist not found');

  wishlist.items = wishlist.items.filter((item) => item.product.toString() !== productId);
  await wishlist.save();
  return json(wishlist);
});
