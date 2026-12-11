import { handler, json, fail } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { Order } from '@/src/server/models';
import { createNotification } from '@/src/server/notifications';
import { sendOrderStatusEmail } from '@/src/server/email';
import { syncOrderStock } from '@/src/server/stock';

// PUT /api/orders/:id/cancel — the owner (if unpaid) or an admin
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  const user = await requireUser(req);
  const order = await Order.findById(id);
  if (!order) return fail(404, 'Order not found');

  const ownerId = order.user ? order.user.toString() : null;
  if (ownerId !== user.id && user.role !== 'admin') {
    return fail(403, 'Not authorized to perform this operation');
  }

  if (order.status !== 'pending' && order.status !== 'processing') {
    return fail(400, `Cannot cancel an order that is ${order.status}`);
  }

  // A paid order needs a refund, which an admin has to arrange. Customers
  // can only cancel orders they have not paid for yet.
  if (order.paymentStatus === 'paid' && user.role !== 'admin') {
    return fail(400, 'This order has already been paid. Please contact us to cancel it and arrange a refund.');
  }

  order.status = 'cancelled';
  await order.save();
  // Put back any stock the order was holding
  await syncOrderStock(order._id);

  // Notify registered customers in-app (same behavior as status updates)
  if (order.user) {
    const populated = await Order.findById(order._id).populate('items.product', 'name');
    const itemNames = (populated?.items ?? [])
      .map((item) => (item.product as unknown as { name?: string } | null)?.name ?? 'Unknown Item')
      .join(', ');

    await createNotification(
      order.user,
      'Order Cancelled',
      `Your order containing [${itemNames}] has been cancelled.`,
      'order',
      { settingKey: 'statusUpdate' },
    );
  }

  // Email both signed-in customers and guests (when an email is on the order)
  await sendOrderStatusEmail(order._id, 'cancelled');

  return json(await Order.findById(order._id));
});
