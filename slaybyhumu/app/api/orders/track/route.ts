import { handler, json, fail, readJson } from '@/src/server/http';
import { Order } from '@/src/server/models';
import { toTrackingView } from '@/src/server/orders';
import { trackLimiter } from '@/src/server/trackLimiter';
import { samePhone } from '@/src/lib/checkout';

// POST /api/orders/track — guest: look up an order by order number + the email
// or phone number given at checkout (email is optional, so either works)
export const POST = handler(async (req) => {
  const limited = await trackLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const orderNumber = String(body.orderNumber || '').trim().toUpperCase();
  // `email` is the field older clients send; it may hold a phone number too
  const contact = String(body.contact || body.email || body.phone || '').trim();
  if (!orderNumber || !contact) return fail(400, 'Order number and email or phone are required');

  try {
    const order = await Order.findOne({ orderNumber, isGuest: true }).populate('items.product', 'name images');
    const matches =
      !!order &&
      (contact.includes('@')
        ? !!order.guest?.email && order.guest.email === contact.toLowerCase()
        : !!order.guest?.phone && samePhone(order.guest.phone, contact));
    // Same response whether the number or the contact is wrong
    if (!order || !matches) return fail(404, 'No order matches those details');
    return json(toTrackingView(order));
  } catch {
    return fail(500, 'Failed to look up order');
  }
});
