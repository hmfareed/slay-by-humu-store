import { handler, json, fail, readJson } from '@/src/server/http';
import { Order } from '@/src/server/models';
import { toTrackingView } from '@/src/server/orders';
import { trackLimiter } from '@/src/server/trackLimiter';
import { samePhone } from '@/src/lib/checkout';

type PopulatedOrderOwner = { email?: string; phone?: string } | null;

// POST /api/orders/track — look up any order (guest or account) by order number
// plus the email or phone number associated with it
export const POST = handler(async (req) => {
  const limited = await trackLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const orderNumber = String(body.orderNumber || '').trim().toUpperCase();
  // `email` is the field older clients send; it may hold a phone number too
  const contact = String(body.contact || body.email || body.phone || '').trim();
  if (!orderNumber || !contact) return fail(400, 'Order number and email or phone are required');

  try {
    const order = await Order.findOne({ orderNumber })
      .populate('items.product', 'name images')
      .populate('user', 'email phone');

    if (!order) return fail(404, 'No order matches those details');

    const owner = (order.user && typeof order.user === 'object' ? order.user : null) as PopulatedOrderOwner;
    const isEmailLookup = contact.includes('@');
    const normalizedEmail = contact.toLowerCase();

    const candidateEmails = [order.contact?.email, order.guest?.email, owner?.email]
      .filter((e): e is string => Boolean(e))
      .map((e) => e.trim().toLowerCase());
    const candidatePhones = [
      order.contact?.phone,
      order.guest?.phone,
      order.shippingAddress?.phoneNumber,
      owner?.phone,
    ].filter((p): p is string => Boolean(p));

    const matches = isEmailLookup
      ? candidateEmails.includes(normalizedEmail)
      : candidatePhones.some((phone) => samePhone(phone, contact));

    // Same response whether the number or the contact is wrong
    if (!matches) return fail(404, 'No order matches those details');
    return json(toTrackingView(order));
  } catch {
    return fail(500, 'Failed to look up order');
  }
});
