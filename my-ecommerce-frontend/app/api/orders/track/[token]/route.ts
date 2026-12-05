import { handler, json, fail } from '@/src/server/http';
import { Order } from '@/src/server/models';
import { hashToken } from '@/src/server/orderAccess';
import { TOKEN_REGEX, toTrackingView } from '@/src/server/orders';
import { trackLimiter } from '@/src/server/trackLimiter';

// GET /api/orders/track/:token — guest: view an order with its access token
export const GET = handler<{ token: string }>(async (req, { token }) => {
  const limited = await trackLimiter(req);
  if (limited) return limited;

  if (!TOKEN_REGEX.test(token || '')) return fail(404, 'Order not found');
  try {
    const order = await Order.findOne({ accessTokenHash: hashToken(token) }).populate('items.product', 'name images');
    if (!order) return fail(404, 'Order not found');
    return json(toTrackingView(order));
  } catch {
    return fail(500, 'Failed to load order');
  }
});
