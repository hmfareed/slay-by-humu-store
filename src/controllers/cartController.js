const Cart = require('../models/Cart');
const Product = require('../models/Product');

// Same per-item limit that checkout enforces (MAX_QTY_PER_ITEM in orderController)
const MAX_QTY_PER_ITEM = 50;

const isObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));

// Returns a whole number between 1 and MAX_QTY_PER_ITEM, or null if invalid.
// A missing quantity means 1.
const parseQuantity = (value) => {
  if (value === undefined || value === null) return 1;
  const qty = Number(value);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) return null;
  return qty;
};

// Checks the request's product ID and that the product can be bought.
// Returns an error { status, message } or null.
const checkProduct = async (productId) => {
  if (!isObjectId(productId)) return { status: 400, message: 'Invalid product' };
  const product = await Product.findById(productId).select('isSoldOut');
  if (!product) return { status: 404, message: 'Product not found' };
  if (product.isSoldOut) return { status: 400, message: 'This product is sold out' };
  return null;
};

// Carts saved before quantities were validated may hold 0, negative or
// fractional quantities, which would now fail the model's validation on save.
// Drop those lines and cap the rest so the customer is never stuck.
const cleanItems = (cart) => {
  cart.items = cart.items.filter((item) => Number.isFinite(item.quantity) && item.quantity >= 1);
  for (const item of cart.items) {
    item.quantity = Math.min(Math.floor(item.quantity), MAX_QTY_PER_ITEM);
  }
  return cart;
};

const getOrCreateCart = async (userId) => {
  const cart = await Cart.findOne({ user: userId });
  return cart ? cleanItems(cart) : Cart.create({ user: userId, items: [] });
};

// POST /api/cart — add a quantity of a product (adds to any already in the cart)
const addToCart = async (req, res) => {
  const { productId } = req.body;
  const quantity = parseQuantity(req.body.quantity);
  if (quantity === null) {
    return res.status(400).json({ message: `Quantity must be a whole number from 1 to ${MAX_QTY_PER_ITEM}` });
  }

  try {
    const productError = await checkProduct(productId);
    if (productError) return res.status(productError.status).json({ message: productError.message });

    const cart = await getOrCreateCart(req.user.id);
    const existingItem = cart.items.find(item => item.product.toString() === String(productId));

    if (existingItem) {
      existingItem.quantity = Math.min(existingItem.quantity + quantity, MAX_QTY_PER_ITEM);
    } else {
      cart.items.push({ product: productId, quantity });
    }

    await cart.save();
    res.json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/cart/:productId — set the quantity of a product in the cart.
// The cart page and slide-out cart call this when a quantity changes; before
// this route existed those changes never reached the server cart, which is
// what checkout charges for.
const updateCartItem = async (req, res) => {
  const { productId } = req.params;
  if (req.body.quantity === undefined) {
    return res.status(400).json({ message: 'Quantity is required' });
  }
  const quantity = parseQuantity(req.body.quantity);
  if (quantity === null) {
    return res.status(400).json({ message: `Quantity must be a whole number from 1 to ${MAX_QTY_PER_ITEM}` });
  }

  try {
    const productError = await checkProduct(productId);
    if (productError) return res.status(productError.status).json({ message: productError.message });

    const cart = await getOrCreateCart(req.user.id);
    const existingItem = cart.items.find(item => item.product.toString() === productId);

    if (existingItem) {
      existingItem.quantity = quantity;
    } else {
      // Keep the server in step with what the customer sees
      cart.items.push({ product: productId, quantity });
    }

    await cart.save();
    res.json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user.id }).populate('items.product');
    res.json(cart || { items: [] });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const removeFromCart = async (req, res) => {
  const { productId } = req.params;
  const userId = req.user.id;

  try {
    const cart = await Cart.findOne({ user: userId });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });

    cart.items = cart.items.filter(item => item.product.toString() !== productId);
    cleanItems(cart);
    await cart.save();
    res.json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { addToCart, updateCartItem, getCart, removeFromCart };
