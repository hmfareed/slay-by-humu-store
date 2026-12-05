import { HttpError, handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser, requireUser } from '@/src/server/auth';
import { Cart, Order, type IOrder } from '@/src/server/models';
import { buildOrderItems } from '@/src/server/orders';
import { EMAIL_REGEX, generateAccessToken, generateOrderNumber, hashToken } from '@/src/server/orderAccess';

const createOrderLimiter = rateLimit({ name: 'order-create', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many orders from this device. Please try again later.' });

// GET /api/orders — the logged-in user's orders
export const GET = handler(async (req) => {
  const user = await requireUser(req);
  const orders = await Order.find({ user: user.id }).populate('items.product').sort({ createdAt: -1 });
  return json(orders);
});

// POST /api/orders — place an order (logged in or guest)
export const POST = handler(async (req) => {
  const limited = await createOrderLimiter(req);
  if (limited) return limited;

  const user = await optionalUser(req);
  const userId = user ? user.id : null;
  const { shippingAddress, items, guest } = await readJson(req);

  try {
    // Guests must provide contact details (email is required for Paystack + order lookup)
    let guestInfo: { name: string; email: string; phone: string } | undefined;
    if (!userId) {
      const name = String(guest?.name || '').trim();
      const email = String(guest?.email || '').trim().toLowerCase();
      const phone = String(guest?.phone || shippingAddress?.phoneNumber || '').trim();
      if (!name || !EMAIL_REGEX.test(email) || phone.length < 10) {
        return fail(400, 'Please provide your name, a valid email and phone number');
      }
      guestInfo = { name: name.slice(0, 100), email: email.slice(0, 254), phone: phone.slice(0, 30) };
    }

    // Prefer the authenticated user's server-side cart; otherwise use the submitted items
    let requested: { product?: unknown; quantity?: unknown }[] = [];
    if (userId) {
      const cart = await Cart.findOne({ user: userId });
      if (cart && cart.items.length > 0) {
        requested = cart.items.map((i) => ({ product: i.product, quantity: i.quantity }));
      }
    }
    if (requested.length === 0 && Array.isArray(items)) requested = items;
    if (requested.length === 0) return fail(400, 'No valid products in cart');

    const { orderItems, totalAmount } = await buildOrderItems(requested);

    const rawAccessToken = userId ? null : generateAccessToken();

    const order = await Order.create({
      user: userId || undefined,
      guest: guestInfo,
      isGuest: !userId,
      accessTokenHash: rawAccessToken ? hashToken(rawAccessToken) : undefined,
      orderNumber: generateOrderNumber(),
      items: orderItems,
      totalAmount,
      shippingAddress,
      // Paystack is the only supported payment method for now
      paymentMethod: 'Paystack',
    });

    if (userId) await Cart.findOneAndUpdate({ user: userId }, { items: [] });

    // Never send the guest token's hash back
    const orderJson: Partial<IOrder> = order.toObject();
    delete orderJson.accessTokenHash;

    return json(
      {
        message: 'Order placed successfully',
        order: orderJson,
        // Returned exactly once; the guest needs it to pay for and track this order
        ...(rawAccessToken ? { guestToken: rawAccessToken } : {}),
      },
      201,
    );
  } catch (error) {
    if (error instanceof HttpError) throw error; // keeps its status and message
    if (error instanceof Error && error.name === 'ValidationError') return fail(400, error.message);
    console.error('Order Error:', error);
    return fail(500, 'Failed to create order');
  }
});
