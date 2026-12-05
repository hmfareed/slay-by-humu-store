import { handler, json, fail, readJson } from '@/src/server/http';
import { Order } from '@/src/server/models';
import { toTrackingView } from '@/src/server/orders';
import { trackLimiter } from '@/src/server/trackLimiter';

// POST /api/orders/track — guest: look up an order by order number + checkout email
export const POST = handler(async (req) => {
  const limited = await trackLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const orderNumber = String(body.orderNumber || '').trim().toUpperCase();
  const email = String(body.email || '').trim().toLowerCase();
  if (!orderNumber || !email) return fail(400, 'Order number and email are required');

  try {
    const order = await Order.findOne({ orderNumber, isGuest: true, 'guest.email': email }).populate(
      'items.product',
      'name images',
    );
    // Same response whether the number or the email is wrong
    if (!order) return fail(404, 'No order matches those details');
    return json(toTrackingView(order));
  } catch {
    return fail(500, 'Failed to look up order');
  }
});
