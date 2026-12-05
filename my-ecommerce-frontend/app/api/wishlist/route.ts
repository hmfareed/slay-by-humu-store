import { Types } from 'mongoose';
import { handler, json, fail, readJson, isObjectId } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Wishlist } from '@/src/server/models';

// GET /api/wishlist
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  const wishlist = await Wishlist.findOne({ user: user.id }).populate('items.product');
  if (!wishlist) return json({ items: [] });

  // Leave out items whose product was deleted
  return json({ items: wishlist.items.filter((item) => item.product != null) });
});

// POST /api/wishlist — add a product
export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const { productId } = await readJson(req);
  if (!isObjectId(productId)) return fail(400, 'Invalid product');

  let wishlist = await Wishlist.findOne({ user: user.id });
  if (!wishlist) {
    wishlist = await Wishlist.create({ user: user.id, items: [{ product: productId }] });
    return json(wishlist, 201);
  }

  const itemExists = wishlist.items.find((item) => item.product.toString() === productId);
  if (!itemExists) {
    wishlist.items.push({ product: new Types.ObjectId(String(productId)) });
    await wishlist.save();
  }

  return json(wishlist, 201);
});
