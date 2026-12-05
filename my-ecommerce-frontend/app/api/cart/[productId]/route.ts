import { Types } from 'mongoose';
import { handler, json, fail, readJson } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Cart } from '@/src/server/models';
import { checkProduct, cleanItems, getOrCreateCart, parseQuantity, quantityError } from '@/src/server/cart';

type Params = { productId: string };

// PUT /api/cart/:productId — set the quantity of a product in the cart.
// The cart page and slide-out cart call this when a quantity changes, so the
// server cart (what checkout charges for) matches what the customer sees.
export const PUT = handler<Params>(async (req, { productId }) => {
  const user = await requireUser(req);
  const body = await readJson(req);
  if (body.quantity === undefined) return fail(400, 'Quantity is required');
  const quantity = parseQuantity(body.quantity);
  if (quantity === null) return fail(400, quantityError);

  const productError = await checkProduct(productId);
  if (productError) return fail(productError.status, productError.message);

  const cart = await getOrCreateCart(user.id);
  const existingItem = cart.items.find((item) => item.product.toString() === productId);

  if (existingItem) {
    existingItem.quantity = quantity;
  } else {
    cart.items.push({ product: new Types.ObjectId(productId), quantity });
  }

  await cart.save();
  return json(cart);
});

// DELETE /api/cart/:productId
export const DELETE = handler<Params>(async (req, { productId }) => {
  const user = await requireUser(req);
  const cart = await Cart.findOne({ user: user.id });
  if (!cart) return fail(404, 'Cart not found');

  cart.items = cart.items.filter((item) => item.product.toString() !== productId);
  cleanItems(cart);
  await cart.save();
  return json(cart);
});
