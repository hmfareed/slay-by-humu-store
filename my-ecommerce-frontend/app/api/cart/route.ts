import { Types } from 'mongoose';
import { handler, json, fail, readJson } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Cart, MAX_QTY_PER_ITEM } from '@/src/server/models';
import { checkProduct, getOrCreateCart, parseQuantity, quantityError } from '@/src/server/cart';

// GET /api/cart
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  const cart = await Cart.findOne({ user: user.id }).populate('items.product');
  return json(cart || { items: [] });
});

// POST /api/cart — add a quantity of a product (adds to any already in the cart)
export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const body = await readJson(req);
  const { productId } = body;
  const quantity = parseQuantity(body.quantity);
  if (quantity === null) return fail(400, quantityError);

  const productError = await checkProduct(productId);
  if (productError) return fail(productError.status, productError.message);

  const cart = await getOrCreateCart(user.id);
  const existingItem = cart.items.find((item) => item.product.toString() === String(productId));

  if (existingItem) {
    existingItem.quantity = Math.min(existingItem.quantity + quantity, MAX_QTY_PER_ITEM);
  } else {
    cart.items.push({ product: new Types.ObjectId(String(productId)), quantity });
  }

  await cart.save();
  return json(cart);
});
