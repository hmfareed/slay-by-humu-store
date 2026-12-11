import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { ORDER_STATUSES, Order, type OrderStatus } from '@/src/server/models';
import { createNotification } from '@/src/server/notifications';
import { sendOrderStatusEmail } from '@/src/server/email';
import { syncOrderStock } from '@/src/server/stock';

const VALID_STATUSES: readonly OrderStatus[] = ORDER_STATUSES;

const formatStatusLabel = (status: OrderStatus) =>
  status
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

// PUT /api/orders/:id/status — change an order's status and notify the customer (admin)
export const PUT = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  const { status } = await readJson(req);
  const normalizedStatus = String(status ?? '').toLowerCase() as OrderStatus;
  if (!VALID_STATUSES.includes(normalizedStatus)) {
    return fail(400, `Invalid status. Must be: ${VALID_STATUSES.join(', ')}`);
  }

  const order = await Order.findById(id);
  if (!order) return fail(404, 'Order not found');

  const previousStatus = order.status;
  order.status = normalizedStatus;

  // Cash on Delivery orders are paid when they are delivered. Paystack orders
  // are only ever marked paid by a confirmed Paystack payment.
  if (normalizedStatus === 'delivered' && order.paymentMethod === 'Cash on Delivery') {
    order.paymentStatus = 'paid';
  }

  await order.save();
  // Cancelling returns stock; reopening a cancelled paid order takes it again
  await syncOrderStock(order._id);

  // Guest orders have no account to notify
  if (order.user) {
    const populated = await Order.findById(id).populate('items.product', 'name');
    const itemNames = (populated?.items ?? [])
      .map((item) => (item.product as unknown as { name?: string } | null)?.name ?? 'Unknown Item')
      .join(', ');

    const statusLabel = formatStatusLabel(normalizedStatus);
    const title = `Order ${statusLabel}`;
    const message =
      normalizedStatus === 'cancelled'
        ? `Your order containing [${itemNames}] has been cancelled.`
        : `Great news! Your order containing [${itemNames}] has been marked as ${statusLabel.toLowerCase()}. We'll keep you posted on the progress.`;

    await createNotification(order.user, title, message, 'order', { settingKey: 'statusUpdate' });
  }

  // Email both signed-in customers and guests (when an email is on the order)
  if (previousStatus !== normalizedStatus) {
    await sendOrderStatusEmail(order._id, normalizedStatus);
  }

  return json({ message: `Order status updated to ${normalizedStatus}`, order: await Order.findById(id) });
});
