import type { HydratedDocument } from 'mongoose';
import { isObjectId } from './http';
import { Cart, MAX_QTY_PER_ITEM, Product, type ICart } from './models';

// Returns a whole number between 1 and MAX_QTY_PER_ITEM, or null if invalid.
// A missing quantity means 1.
export const parseQuantity = (value: unknown): number | null => {
  if (value === undefined || value === null) return 1;
  const qty = Number(value);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) return null;
  return qty;
};

export const quantityError = `Quantity must be a whole number from 1 to ${MAX_QTY_PER_ITEM}`;

// Checks the request's product ID and that the product can be bought.
// Returns an error { status, message } or null.
export const checkProduct = async (productId: unknown) => {
  if (!isObjectId(productId)) return { status: 400, message: 'Invalid product' };
  const product = await Product.findById(productId).select('isSoldOut stock');
  if (!product) return { status: 404, message: 'Product not found' };
  if (product.isSoldOut || product.stock <= 0) return { status: 400, message: 'This product is sold out' };
  return null;
};

// Carts saved before quantities were validated may hold 0, negative or
// fractional quantities, which would now fail the model's validation on save.
// Drop those lines and cap the rest so the customer is never stuck.
export const cleanItems = (cart: HydratedDocument<ICart>) => {
  cart.items = cart.items.filter((item) => Number.isFinite(item.quantity) && item.quantity >= 1);
  for (const item of cart.items) {
    item.quantity = Math.min(Math.floor(item.quantity), MAX_QTY_PER_ITEM);
  }
  return cart;
};

export const getOrCreateCart = async (userId: string) => {
  const cart = await Cart.findOne({ user: userId });
  return cart ? cleanItems(cart) : Cart.create({ user: userId, items: [] });
};
