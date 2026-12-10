import { handler, json, fail, readJson } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Order } from '@/src/server/models';
import { hashToken } from '@/src/server/orderAccess';
import { TOKEN_REGEX } from '@/src/server/orders';

// POST /api/orders/claim — attach a guest order to the logged-in account
// (ownership proved by the order's access token)
export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const { token } = await readJson(req);
  if (!TOKEN_REGEX.test(token || '')) return fail(400, 'Invalid order token');

  try {
    const order = await Order.findOneAndUpdate(
      { accessTokenHash: hashToken(token), user: null },
      { $set: { user: user.id } },
      { new: true },
    );
    if (!order) return fail(404, 'Order not found or already linked to an account');
    return json({ message: 'Order linked to your account', orderId: order._id, orderNumber: order.orderNumber });
  } catch {
    return fail(500, 'Failed to link order');
  }
});
