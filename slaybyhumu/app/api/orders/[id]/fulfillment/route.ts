import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Order } from '@/src/server/models';

const MAX_FULFILLMENT_LEN = 120;
const MAX_NOTES_LEN = 2000;

const cleanString = (value: unknown, maxLen: number) =>
  typeof value === 'string' ? value.trim().slice(0, maxLen) : undefined;

// PATCH /api/orders/:id/fulfillment — update courier/tracking details and private admin notes (admin)
export const PATCH = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  const body = await readJson(req);

  const order = await Order.findById(id).select('+adminNotes');
  if (!order) return fail(404, 'Order not found');

  const courierName = cleanString(body.courierName, MAX_FULFILLMENT_LEN);
  const courierPhone = cleanString(body.courierPhone, MAX_FULFILLMENT_LEN);
  const trackingNumber = cleanString(body.trackingNumber, MAX_FULFILLMENT_LEN);
  const adminNotes = cleanString(body.adminNotes, MAX_NOTES_LEN);

  if (courierName !== undefined || courierPhone !== undefined || trackingNumber !== undefined) {
    order.fulfillment = {
      courierName: courierName ?? order.fulfillment?.courierName ?? '',
      courierPhone: courierPhone ?? order.fulfillment?.courierPhone ?? '',
      trackingNumber: trackingNumber ?? order.fulfillment?.trackingNumber ?? '',
    };
  }

  if (adminNotes !== undefined) {
    order.adminNotes = adminNotes;
  }

  await order.save();
  const updated = await Order.findById(id)
    .select('+adminNotes')
    .populate('user', 'name email phone')
    .populate('items.product');

  return json({ message: 'Delivery details and notes saved', order: updated });
});
