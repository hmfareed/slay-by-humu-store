import type { Types } from 'mongoose';
import { Order, type IOrder, type OrderStatus } from './models';
import { EMAIL_REGEX } from './orderAccess';
import { getStoreSettings } from './storeSettings';
import { recordError } from './errorLog';
import { formatPhoneDisplay, whatsappLink } from '@/src/lib/contact';
import { SITE_NAME, SITE_URL } from '@/src/lib/site';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM_EMAIL = `${SITE_NAME} <onboarding@resend.dev>`;
const EMAIL_TIMEOUT_MS = 10_000;

// Keep in sync with src/server/paystack.ts so phone-only guest placeholder
// addresses are never emailed.
const PLACEHOLDER_EMAIL_DOMAIN = 'slaybyhumu.vercel.app';

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export type SendEmailResult =
  | { sent: true; id: string }
  | { sent: false; skipped: true; reason: string }
  | { sent: false; skipped?: false; error: string };

export const isResendConfigured = () => Boolean((process.env.RESEND_API_KEY || '').trim());

export const getFromAddress = () => (process.env.EMAIL_FROM || '').trim() || DEFAULT_FROM_EMAIL;

export const getSiteBaseUrl = () => {
  const raw = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return SITE_URL;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.startsWith('localhost') || raw.startsWith('127.0.0.1') ? `http://${raw}` : `https://${raw}`;
};

// Reject blank values, malformed emails, header-injection characters, and our
// internal Paystack placeholder domain for phone-only guests.
export function isDeliverableEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const cleaned = value.trim().toLowerCase();
  if (!cleaned || /[\r\n]/.test(cleaned)) return false;
  if (!EMAIL_REGEX.test(cleaned)) return false;
  if (cleaned.endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`)) return false;
  return true;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const formatGhs = (amount: number) => `GHS ${(Number(amount) || 0).toFixed(2)}`;

// Low-level Resend REST caller. Never throws, so a mail outage can never break
// checkout, webhooks, or order management.
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }
  if (!isDeliverableEmail(input.to)) {
    return { sent: false, skipped: true, reason: 'Recipient does not have a deliverable email' };
  }

  const replyTo = (input.replyTo || process.env.EMAIL_REPLY_TO || '').trim();
  const body: Record<string, unknown> = {
    from: getFromAddress(),
    to: [input.to.trim()],
    subject: input.subject.replace(/[\r\n]+/g, ' ').trim(),
    html: input.html,
    text: input.text,
  };
  if (isDeliverableEmail(replyTo)) {
    body.reply_to = replyTo;
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });

    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const message = payload?.message || `Resend request failed (${res.status})`;
      console.error('Resend send failed:', message);
      await recordError({
        source: 'api',
        error: new Error(`Email send failed: ${message}`),
        path: 'email/resend',
        method: 'POST',
      });
      return { sent: false, error: message };
    }

    return { sent: true, id: String(payload?.id ?? '') };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Resend network error:', message);
    await recordError({
      source: 'api',
      error: error instanceof Error ? error : new Error(message),
      path: 'email/resend',
      method: 'POST',
    });
    return { sent: false, error: message };
  }
}

type EmailBrand = {
  storeName: string;
  contactEmail: string;
  contactPhone: string;
  estimatedDeliveryTime: string;
};

async function loadBrand(): Promise<EmailBrand> {
  try {
    const s = await getStoreSettings();
    return {
      storeName: s.storeName || SITE_NAME,
      contactEmail: s.contactEmail || '',
      contactPhone: s.contactPhone || '',
      estimatedDeliveryTime: s.estimatedDeliveryTime || '',
    };
  } catch {
    return {
      storeName: SITE_NAME,
      contactEmail: '',
      contactPhone: '',
      estimatedDeliveryTime: '',
    };
  }
}

function renderLayout(params: {
  brand: EmailBrand;
  preheader: string;
  heading: string;
  bodyHtml: string;
}) {
  const { brand, preheader, heading, bodyHtml } = params;
  const safeStore = escapeHtml(brand.storeName);
  const supportPhone = brand.contactPhone ? formatPhoneDisplay(brand.contactPhone) : '';
  const waUrl = brand.contactPhone ? whatsappLink(undefined, brand.contactPhone) : '';

  const supportLine = [
    waUrl && supportPhone
      ? `<a href="${escapeHtml(waUrl)}" style="color:#B8860B;text-decoration:none;">WhatsApp ${escapeHtml(supportPhone)}</a>`
      : '',
    brand.contactEmail
      ? `<a href="mailto:${escapeHtml(brand.contactEmail)}" style="color:#B8860B;text-decoration:none;">${escapeHtml(brand.contactEmail)}</a>`
      : '',
  ]
    .filter(Boolean)
    .join(' &middot; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F5F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F5F2;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #EAE4DC;">
          <tr>
            <td style="background-color:#121212;padding:28px 32px;text-align:center;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:2px;color:#D4AF37;text-transform:uppercase;">${safeStore}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:#121212;">${escapeHtml(heading)}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#FAF8F5;border-top:1px solid #EAE4DC;text-align:center;font-size:12px;color:#736D65;line-height:1.6;">
              ${supportLine ? `<p style="margin:0 0 6px;">Need help? Reach us on ${supportLine}</p>` : ''}
              <p style="margin:0;">&copy; ${new Date().getFullYear()} ${safeStore}. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

type PopulatedOrderItem = {
  product: { _id?: Types.ObjectId; name?: string } | Types.ObjectId | null;
  quantity: number;
  price: number;
};

type PopulatedOrder = Omit<IOrder, 'items' | 'user'> & {
  user?: { _id: Types.ObjectId; name?: string; email?: string; notificationPreferences?: { orderUpdates?: boolean } } | null;
  items: PopulatedOrderItem[];
};

async function loadOrderForEmail(orderId: Types.ObjectId | string): Promise<PopulatedOrder | null> {
  return (await Order.findById(orderId)
    .populate('items.product', 'name')
    .populate('user', 'name email notificationPreferences')
    .lean()) as PopulatedOrder | null;
}

function resolveOrderRecipient(order: PopulatedOrder) {
  const email = [order.contact?.email, order.guest?.email, order.user?.email].find(isDeliverableEmail) || '';
  const name = (order.contact?.name || order.guest?.name || order.user?.name || 'Valued Customer').trim();
  return { email, name };
}

function trackingUrlForOrder(order: PopulatedOrder) {
  const base = getSiteBaseUrl();
  if (order.user) return `${base}/account/orders`;
  const ref = order.orderNumber ? `?order=${encodeURIComponent(order.orderNumber)}` : '';
  return `${base}/track-order${ref}`;
}

function renderOrderItemsTable(items: PopulatedOrderItem[]) {
  const rows = items
    .map((item) => {
      const prodName =
        item.product && typeof item.product === 'object' && 'name' in item.product && item.product.name
          ? item.product.name
          : 'Hair Piece';
      const lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #EFECE6;font-size:14px;color:#1A1A1A;">
          ${escapeHtml(prodName)} <span style="color:#736D65;">&times; ${item.quantity}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EFECE6;font-size:14px;color:#1A1A1A;white-space:nowrap;">
          ${escapeHtml(formatGhs(lineTotal))}
        </td>
      </tr>`;
    })
    .join('');

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border-top:1px solid #EFECE6;">
    ${rows}
  </table>`;
}

function plainOrderItemsList(items: PopulatedOrderItem[]) {
  return items
    .map((item) => {
      const prodName =
        item.product && typeof item.product === 'object' && 'name' in item.product && item.product.name
          ? item.product.name
          : 'Hair Piece';
      const lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
      return `- ${prodName} x ${item.quantity}: ${formatGhs(lineTotal)}`;
    })
    .join('\n');
}

// ── 1. Order Confirmation / Receipt (after payment confirmed) ──────────────

export async function sendOrderConfirmationEmail(orderId: Types.ObjectId | string): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const order = await loadOrderForEmail(orderId);
  if (!order) return { sent: false, skipped: true, reason: 'Order not found' };

  const { email, name } = resolveOrderRecipient(order);
  if (!email) return { sent: false, skipped: true, reason: 'No deliverable email on order' };

  const brand = await loadBrand();
  const orderRef = order.orderNumber || String(order._id).slice(-8).toUpperCase();
  const deliveryFee = Number(order.deliveryFee) || 0;
  const discountAmount = Number(order.discountAmount) || 0;
  const subtotal = order.subtotal ?? Math.max(0, order.totalAmount + discountAmount - deliveryFee);
  const processingFee = Number(order.processingFee) || 0;
  const totalPaid = Number(order.chargedAmount) > 0 ? order.chargedAmount : order.totalAmount;
  const trackUrl = trackingUrlForOrder(order);

  const addressParts = [
    order.shippingAddress?.address,
    order.shippingAddress?.city,
    order.shippingAddress?.region,
    order.shippingAddress?.country,
  ].filter(Boolean);
  const formattedAddress = addressParts.join(', ');

  const totalsHtml = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;font-size:14px;color:#55504A;">
    <tr>
      <td style="padding:4px 0;">Subtotal</td>
      <td align="right" style="padding:4px 0;">${escapeHtml(formatGhs(subtotal))}</td>
    </tr>
    <tr>
      <td style="padding:4px 0;">Delivery${order.shippingAddress?.region ? ` (${escapeHtml(order.shippingAddress.region)})` : ''}</td>
      <td align="right" style="padding:4px 0;">${deliveryFee > 0 ? escapeHtml(formatGhs(deliveryFee)) : 'Free'}</td>
    </tr>
    ${
      discountAmount > 0
        ? `<tr>
      <td style="padding:4px 0;color:#15803D;">Promo Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</td>
      <td align="right" style="padding:4px 0;color:#15803D;font-weight:600;">-${escapeHtml(formatGhs(discountAmount))}</td>
    </tr>`
        : ''
    }
    ${
      processingFee > 0
        ? `<tr>
      <td style="padding:4px 0;">Payment Processing Fee</td>
      <td align="right" style="padding:4px 0;">${escapeHtml(formatGhs(processingFee))}</td>
    </tr>`
        : ''
    }
    <tr>
      <td style="padding:12px 0 0;border-top:1px solid #EAE4DC;font-weight:700;font-size:16px;color:#121212;">Total Paid</td>
      <td align="right" style="padding:12px 0 0;border-top:1px solid #EAE4DC;font-weight:700;font-size:16px;color:#B8860B;">${escapeHtml(formatGhs(totalPaid))}</td>
    </tr>
  </table>`;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(name)}, thank you for shopping with ${escapeHtml(brand.storeName)}! Your payment has been received and your order is now being prepared.
    </p>
    <div style="background-color:#FAF8F5;border:1px solid #EAE4DC;border-radius:12px;padding:16px 20px;margin:0 0 20px;">
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#736D65;">Order Number</p>
      <p style="margin:0;font-family:monospace;font-size:18px;font-weight:700;color:#121212;">${escapeHtml(orderRef)}</p>
      ${brand.estimatedDeliveryTime ? `<p style="margin:8px 0 0;font-size:13px;color:#55504A;">Estimated delivery: ${escapeHtml(brand.estimatedDeliveryTime)}</p>` : ''}
    </div>
    ${renderOrderItemsTable(order.items)}
    ${totalsHtml}
    ${
      formattedAddress
        ? `<div style="background-color:#FAF8F5;border-radius:12px;padding:14px 18px;margin:0 0 24px;font-size:13px;line-height:1.6;color:#55504A;">
            <strong style="color:#121212;">Delivering to:</strong><br />
            ${escapeHtml(formattedAddress)}
            ${order.shippingAddress?.deliveryInstructions ? `<br /><span style="color:#736D65;">Note: ${escapeHtml(order.shippingAddress.deliveryInstructions)}</span>` : ''}
          </div>`
        : ''
    }
    <p style="margin:0 0 8px;text-align:center;">
      <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Track Your Order
      </a>
    </p>
    <p style="margin:12px 0 0;font-size:12px;text-align:center;color:#736D65;">
      Keep your order number <strong>${escapeHtml(orderRef)}</strong> handy for tracking or support.
    </p>`;

  const text = [
    `Hi ${name},`,
    '',
    `Thank you for your order with ${brand.storeName}! Your payment has been confirmed.`,
    `Order Number: ${orderRef}`,
    brand.estimatedDeliveryTime ? `Estimated Delivery: ${brand.estimatedDeliveryTime}` : '',
    '',
    'Items:',
    plainOrderItemsList(order.items),
    '',
    `Subtotal: ${formatGhs(subtotal)}`,
    `Delivery: ${deliveryFee > 0 ? formatGhs(deliveryFee) : 'Free'}`,
    discountAmount > 0
      ? `Promo Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatGhs(discountAmount)}`
      : '',
    processingFee > 0 ? `Processing Fee: ${formatGhs(processingFee)}` : '',
    `Total Paid: ${formatGhs(totalPaid)}`,
    '',
    formattedAddress ? `Delivering to: ${formattedAddress}` : '',
    `Track your order: ${trackUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendEmail({
    to: email,
    subject: `Order Confirmed — ${orderRef} | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Your payment of ${formatGhs(totalPaid)} was received for order ${orderRef}.`,
      heading: 'Thank you for your order!',
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 2. Store Owner Alert on Paid Order ─────────────────────────────────────

export async function sendNewOrderAdminEmail(orderId: Types.ObjectId | string): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const settings = await getStoreSettings().catch(() => null);
  if (!settings || settings.notifications.newOrder === false) {
    return { sent: false, skipped: true, reason: 'Admin new-order notifications are disabled' };
  }
  if (!isDeliverableEmail(settings.contactEmail)) {
    return { sent: false, skipped: true, reason: 'No store contactEmail configured' };
  }

  const order = await loadOrderForEmail(orderId);
  if (!order) return { sent: false, skipped: true, reason: 'Order not found' };

  const brand = await loadBrand();
  const orderRef = order.orderNumber || String(order._id).slice(-8).toUpperCase();
  const customerName = order.contact?.name || order.guest?.name || order.user?.name || 'Customer';
  const customerPhone = order.contact?.phone || order.guest?.phone || order.shippingAddress?.phoneNumber || '';
  const adminUrl = `${getSiteBaseUrl()}/admin/orders`;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      <strong>${escapeHtml(customerName)}</strong> just paid for order <strong>${escapeHtml(orderRef)}</strong> (${escapeHtml(formatGhs(order.totalAmount))}).
    </p>
    <p style="margin:0 0 16px;font-size:14px;color:#55504A;">
      Region: <strong>${escapeHtml(order.shippingAddress?.region || 'N/A')}</strong>
      ${customerPhone ? `<br />Phone: ${escapeHtml(customerPhone)}` : ''}
      ${order.stockShortfall ? `<br /><strong style="color:#DC2626;">Warning: Stock shortfall detected — review inventory before fulfilling.</strong>` : ''}
    </p>
    ${renderOrderItemsTable(order.items)}
    <p style="margin:24px 0 0;text-align:center;">
      <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background-color:#121212;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        View in Admin Dashboard
      </a>
    </p>`;

  const text = [
    `New paid order: ${orderRef}`,
    `Customer: ${customerName}${customerPhone ? ` (${customerPhone})` : ''}`,
    `Order Total: ${formatGhs(order.totalAmount)}`,
    `Region: ${order.shippingAddress?.region || 'N/A'}`,
    order.stockShortfall ? 'WARNING: Stock shortfall detected on this order.' : '',
    '',
    plainOrderItemsList(order.items),
    '',
    `Manage order: ${adminUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendEmail({
    to: settings.contactEmail,
    subject: `New Paid Order ${orderRef} — ${formatGhs(order.totalAmount)}`,
    html: renderLayout({
      brand,
      preheader: `${customerName} placed a paid order for ${formatGhs(order.totalAmount)}.`,
      heading: `New Paid Order (${orderRef})`,
      bodyHtml,
    }),
    text,
  });
}

// ── 3. Order Status Update (registered users & guests) ─────────────────────

const STATUS_COPY: Record<OrderStatus, { label: string; headline: string; body: string }> = {
  pending: {
    label: 'Pending',
    headline: 'Your order is pending',
    body: 'We have received your order and will update you as soon as it moves forward.',
  },
  processing: {
    label: 'Processing',
    headline: 'Your order is being prepared',
    body: 'Our team is carefully preparing your pieces for dispatch.',
  },
  shipped: {
    label: 'Shipped',
    headline: 'Your order is on the way!',
    body: 'Your order has been dispatched and is heading to your delivery address.',
  },
  picked_up: {
    label: 'Picked Up',
    headline: 'Your order has been picked up',
    body: 'Your order has been marked as picked up. We hope you love your new look!',
  },
  delivered: {
    label: 'Delivered',
    headline: 'Your order has been delivered!',
    body: 'Your order has arrived. Thank you for choosing us — we would love to hear your review!',
  },
  cancelled: {
    label: 'Cancelled',
    headline: 'Your order has been cancelled',
    body: 'This order has been cancelled. If you already paid or have any questions, please reach out to us on WhatsApp.',
  },
};

export async function sendOrderStatusEmail(
  orderId: Types.ObjectId | string,
  status: OrderStatus,
): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const settings = await getStoreSettings().catch(() => null);
  if (settings && settings.notifications.statusUpdate === false) {
    return { sent: false, skipped: true, reason: 'Store statusUpdate notifications are disabled' };
  }

  const order = await loadOrderForEmail(orderId);
  if (!order) return { sent: false, skipped: true, reason: 'Order not found' };

  // Respect signed-in customer's preference for order update notifications
  if (order.user && order.user.notificationPreferences?.orderUpdates === false) {
    return { sent: false, skipped: true, reason: 'Customer disabled order update notifications' };
  }

  const { email, name } = resolveOrderRecipient(order);
  if (!email) return { sent: false, skipped: true, reason: 'No deliverable email on order' };

  const brand = await loadBrand();
  const copy = STATUS_COPY[status] || STATUS_COPY.processing;
  const orderRef = order.orderNumber || String(order._id).slice(-8).toUpperCase();
  const trackUrl = trackingUrlForOrder(order);

  const fulfillment = order.fulfillment;
  const hasFulfillment = Boolean(
    fulfillment?.courierName || fulfillment?.courierPhone || fulfillment?.trackingNumber,
  );
  const fulfillmentHtml = hasFulfillment
    ? `
    <div style="background-color:#FAF8F5;border:1px solid #EAE4DC;border-radius:12px;padding:14px 18px;margin:0 0 20px;font-size:13px;line-height:1.6;color:#3D3A36;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#B8860B;font-weight:700;">Delivery &amp; Rider Details</p>
      ${fulfillment?.courierName ? `<p style="margin:0 0 2px;"><strong>Courier:</strong> ${escapeHtml(fulfillment.courierName)}</p>` : ''}
      ${fulfillment?.courierPhone ? `<p style="margin:0 0 2px;"><strong>Rider Phone:</strong> ${escapeHtml(fulfillment.courierPhone)}</p>` : ''}
      ${fulfillment?.trackingNumber ? `<p style="margin:0;"><strong>Tracking Ref:</strong> <span style="font-family:monospace;">${escapeHtml(fulfillment.trackingNumber)}</span></p>` : ''}
    </div>`
    : '';

  const fulfillmentTextLines = hasFulfillment
    ? [
        'Delivery & Rider Details:',
        ...(fulfillment?.courierName ? [`Courier: ${fulfillment.courierName}`] : []),
        ...(fulfillment?.courierPhone ? [`Rider Phone: ${fulfillment.courierPhone}`] : []),
        ...(fulfillment?.trackingNumber ? [`Tracking Ref: ${fulfillment.trackingNumber}`] : []),
        '',
      ]
    : [];

  // Prompt verified buyers to review each purchased piece once delivered or picked up
  const reviewableItems: { id: string; name: string; url: string }[] = [];
  if ((status === 'delivered' || status === 'picked_up') && order.paymentStatus === 'paid') {
    const base = getSiteBaseUrl();
    const seen = new Set<string>();
    for (const item of order.items) {
      if (item.product && typeof item.product === 'object' && '_id' in item.product && item.product._id) {
        const id = String(item.product._id);
        if (seen.has(id)) continue;
        seen.add(id);
        const productName = 'name' in item.product && item.product.name ? item.product.name : 'Your Hair Piece';
        reviewableItems.push({
          id,
          name: productName,
          url: `${base}/products/${encodeURIComponent(id)}#reviews`,
        });
      }
    }
  }

  const reviewInviteHtml =
    reviewableItems.length > 0
      ? `
    <div style="background-color:#FAF8F5;border:1px solid #EAE4DC;border-radius:12px;padding:18px 20px;margin:20px 0 0;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#B8860B;font-weight:700;">Share Your Experience</p>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#55504A;">
        Loving your new look? Tap a piece below to leave a Verified Buyer review:
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        ${reviewableItems
          .map(
            (item) => `<tr>
          <td style="padding:7px 0;border-top:1px solid #EFECE6;font-size:13px;color:#1A1A1A;font-weight:600;">
            ${escapeHtml(item.name)}
          </td>
          <td align="right" style="padding:7px 0;border-top:1px solid #EFECE6;white-space:nowrap;">
            <a href="${escapeHtml(item.url)}" style="display:inline-block;color:#B8860B;font-size:12px;font-weight:700;text-decoration:none;">
              Leave a Review &rarr;
            </a>
          </td>
        </tr>`,
          )
          .join('')}
      </table>
      ${
        !order.user
          ? `<p style="margin:10px 0 0;font-size:11px;color:#736D65;">Checked out as a guest? Save your order to an account to post a Verified Buyer review.</p>`
          : ''
      }
    </div>`
      : '';

  const reviewInviteTextLines =
    reviewableItems.length > 0
      ? [
          '',
          'Leave a Verified Buyer review:',
          ...reviewableItems.map((item) => `- ${item.name}: ${item.url}`),
        ]
      : [];

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(name)}, ${escapeHtml(copy.body)}
    </p>
    <div style="background-color:#FAF8F5;border:1px solid #EAE4DC;border-radius:12px;padding:16px 20px;margin:0 0 20px;">
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#736D65;">Order ${escapeHtml(orderRef)}</p>
      <p style="margin:0;font-size:16px;font-weight:700;color:#B8860B;">Status: ${escapeHtml(copy.label)}</p>
    </div>
    ${fulfillmentHtml}
    ${renderOrderItemsTable(order.items)}
    ${reviewInviteHtml}
    <p style="margin:24px 0 0;text-align:center;">
      <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        View Order Details
      </a>
    </p>`;

  const text = [
    `Hi ${name},`,
    '',
    `Order ${orderRef} — Status: ${copy.label}`,
    copy.body,
    '',
    ...fulfillmentTextLines,
    plainOrderItemsList(order.items),
    ...reviewInviteTextLines,
    '',
    `View your order: ${trackUrl}`,
  ].join('\n');

  return sendEmail({
    to: email,
    subject: `Order ${copy.label} — ${orderRef} | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Order ${orderRef} is now ${copy.label.toLowerCase()}.`,
      heading: copy.headline,
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 4. Refund Confirmation ─────────────────────────────────────────────────

export async function sendOrderRefundedEmail(orderId: Types.ObjectId | string): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const order = await loadOrderForEmail(orderId);
  if (!order) return { sent: false, skipped: true, reason: 'Order not found' };

  const { email, name } = resolveOrderRecipient(order);
  if (!email) return { sent: false, skipped: true, reason: 'No deliverable email on order' };

  const brand = await loadBrand();
  const orderRef = order.orderNumber || String(order._id).slice(-8).toUpperCase();
  const refundAmount = Number(order.chargedAmount) > 0 ? order.chargedAmount : order.totalAmount;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(name)}, your refund for order <strong>${escapeHtml(orderRef)}</strong> (${escapeHtml(formatGhs(refundAmount))}) has been processed.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#55504A;">
      Depending on your bank or mobile money provider, it may take a short while to reflect on your statement. Reach out anytime if you have questions.
    </p>`;

  const text = [
    `Hi ${name},`,
    '',
    `Your refund for order ${orderRef} (${formatGhs(refundAmount)}) has been processed.`,
    'Depending on your bank or mobile money provider, it may take a short while to reflect on your statement.',
  ].join('\n');

  return sendEmail({
    to: email,
    subject: `Refund Processed — ${orderRef} | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Your refund for order ${orderRef} has been processed.`,
      heading: 'Your refund has been processed',
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 5. Self-Service Password Reset ─────────────────────────────────────────

export async function sendPasswordResetEmail(params: {
  to: string;
  name?: string;
  resetUrl: string;
  expiresInMinutes?: number;
}): Promise<SendEmailResult> {
  const brand = await loadBrand();
  const greetingName = (params.name || 'there').trim();
  const mins = params.expiresInMinutes ?? 30;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(greetingName)}, we received a request to reset the password for your ${escapeHtml(brand.storeName)} account.
    </p>
    <p style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Reset Password
      </a>
    </p>
    <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#55504A;">
      This link will expire in <strong>${mins} minutes</strong> and can only be used once. If you didn&apos;t request a password reset, you can safely ignore this email — your password won&apos;t change.
    </p>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#736D65;word-break:break-all;">
      If the button doesn&apos;t work, copy and paste this link into your browser:<br />
      <a href="${escapeHtml(params.resetUrl)}" style="color:#B8860B;">${escapeHtml(params.resetUrl)}</a>
    </p>`;

  const text = [
    `Hi ${greetingName},`,
    '',
    `We received a request to reset your ${brand.storeName} password.`,
    `Reset link (expires in ${mins} minutes):`,
    params.resetUrl,
    '',
    "If you didn't request this, you can safely ignore this email.",
  ].join('\n');

  return sendEmail({
    to: params.to,
    subject: `Reset your password | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Reset your ${brand.storeName} password (link expires in ${mins} minutes).`,
      heading: 'Reset your password',
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 6. Password Changed (security alert) ───────────────────────────────────

export type PasswordChangeReason = 'reset_link' | 'self_change' | 'admin_reset';

const PASSWORD_CHANGE_COPY: Record<PasswordChangeReason, string> = {
  reset_link: 'Your password was just reset using a password reset link.',
  self_change: 'Your password was just changed from your account settings.',
  admin_reset:
    'Our team set a temporary password for your account at your request. You will be asked to choose a new password the next time you sign in.',
};

// Sent whenever a password changes, so the owner hears about it even if
// someone else has taken over the account. Never includes the password itself.
export async function sendPasswordChangedEmail(params: {
  to: string;
  name?: string;
  reason: PasswordChangeReason;
}): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const brand = await loadBrand();
  const greetingName = (params.name || 'there').trim();
  const detail = PASSWORD_CHANGE_COPY[params.reason];
  const loginUrl = `${getSiteBaseUrl()}/login`;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(greetingName)}, ${escapeHtml(detail)}
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#55504A;">
      For your security, you have been signed out on all other devices.
    </p>
    <div style="background-color:#FEF7E6;border:1px solid #F3E2B3;border-radius:12px;padding:14px 18px;margin:0 0 24px;font-size:13px;line-height:1.6;color:#55504A;">
      <strong style="color:#121212;">Wasn&apos;t you?</strong> Reset your password right away and contact us so we can secure your account.
    </div>
    <p style="margin:0;text-align:center;">
      <a href="${escapeHtml(loginUrl)}" style="display:inline-block;background-color:#121212;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Sign In
      </a>
    </p>`;

  const text = [
    `Hi ${greetingName},`,
    '',
    detail,
    'For your security, you have been signed out on all other devices.',
    '',
    "Wasn't you? Reset your password right away and contact us so we can secure your account.",
    `Sign in: ${loginUrl}`,
  ].join('\n');

  return sendEmail({
    to: params.to,
    subject: `Your password was changed | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `The password for your ${brand.storeName} account was changed.`,
      heading: 'Your password was changed',
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 7. Welcome (new account) ───────────────────────────────────────────────

export async function sendWelcomeEmail(params: { to: string; name?: string }): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }

  const brand = await loadBrand();
  const greetingName = (params.name || 'there').trim();
  const base = getSiteBaseUrl();
  const shopUrl = `${base}/products`;
  const accountUrl = `${base}/account`;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Hi ${escapeHtml(greetingName)}, welcome to ${escapeHtml(brand.storeName)}! Your account is ready.
    </p>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#55504A;">
      With your account you can check out faster, track every order in one place, and save your delivery details for next time.
    </p>
    <p style="margin:0 0 12px;text-align:center;">
      <a href="${escapeHtml(shopUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Start Shopping
      </a>
    </p>
    <p style="margin:0;font-size:12px;text-align:center;color:#736D65;">
      Manage your account anytime at <a href="${escapeHtml(accountUrl)}" style="color:#B8860B;">${escapeHtml(accountUrl)}</a>
    </p>`;

  const text = [
    `Hi ${greetingName},`,
    '',
    `Welcome to ${brand.storeName}! Your account is ready.`,
    'With your account you can check out faster, track every order in one place, and save your delivery details for next time.',
    '',
    `Start shopping: ${shopUrl}`,
    `Your account: ${accountUrl}`,
  ].join('\n');

  return sendEmail({
    to: params.to,
    subject: `Welcome to ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Your ${brand.storeName} account is ready.`,
      heading: `Welcome to ${brand.storeName}!`,
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 8. Back-in-Stock Alert ─────────────────────────────────────────────────

export async function sendBackInStockEmail(params: {
  to: string;
  product: {
    _id: Types.ObjectId | string;
    name: string;
    price: number;
    salePrice?: number | null;
    images?: string[];
  };
}): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }
  if (!isDeliverableEmail(params.to)) {
    return { sent: false, skipped: true, reason: 'Recipient email is not deliverable' };
  }

  const brand = await loadBrand();
  const base = getSiteBaseUrl();
  const productUrl = `${base}/products/${encodeURIComponent(String(params.product._id))}`;
  const effectivePrice =
    params.product.salePrice != null &&
    Number(params.product.salePrice) > 0 &&
    Number(params.product.salePrice) < Number(params.product.price)
      ? Number(params.product.salePrice)
      : Number(params.product.price);
  const priceLabel = formatGhs(effectivePrice);
  const heroImage = params.product.images?.[0];
  const safeImage = heroImage && /^https?:\/\//i.test(heroImage) ? heroImage : '';

  const bodyHtml = `
    <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Good news! The piece you asked to be notified about is back in stock at ${escapeHtml(brand.storeName)}.
    </p>
    <div style="background-color:#FAF8F5;border:1px solid #EAE4DC;border-radius:14px;padding:18px;margin:0 0 24px;text-align:center;">
      ${
        safeImage
          ? `<img src="${escapeHtml(safeImage)}" alt="${escapeHtml(params.product.name)}" width="180" style="width:180px;max-width:100%;height:auto;border-radius:10px;margin:0 auto 14px;display:block;" />`
          : ''
      }
      <p style="margin:0 0 6px;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:700;color:#121212;">
        ${escapeHtml(params.product.name)}
      </p>
      <p style="margin:0;font-size:15px;font-weight:600;color:#B8860B;">
        ${escapeHtml(priceLabel)}
      </p>
    </div>
    <p style="margin:0 0 12px;text-align:center;">
      <a href="${escapeHtml(productUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Shop Now
      </a>
    </p>
    <p style="margin:12px 0 0;font-size:12px;text-align:center;color:#736D65;">
      Limited quantities available — order soon before it sells out again.
    </p>`;

  const text = [
    `Good news from ${brand.storeName}!`,
    '',
    `${params.product.name} (${priceLabel}) is back in stock.`,
    '',
    `Shop now: ${productUrl}`,
    '',
    'Limited quantities available — order soon before it sells out again.',
  ].join('\n');

  return sendEmail({
    to: params.to,
    subject: `Back in stock: ${params.product.name} | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `${params.product.name} is back in stock at ${brand.storeName}.`,
      heading: 'Back in Stock',
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}

// ── 9. VIP Newsletter Welcome ──────────────────────────────────────────────

export async function sendNewsletterWelcomeEmail(params: { to: string }): Promise<SendEmailResult> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true, reason: 'RESEND_API_KEY is not configured' };
  }
  if (!isDeliverableEmail(params.to)) {
    return { sent: false, skipped: true, reason: 'Recipient email is not deliverable' };
  }

  const brand = await loadBrand();
  const base = getSiteBaseUrl();
  const shopUrl = `${base}/products`;

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3D3A36;">
      Welcome to the ${escapeHtml(brand.storeName)} VIP community!
    </p>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#55504A;">
      You&apos;re now first in line for new luxury hair drops, exclusive promo codes, and restock announcements.
    </p>
    <p style="margin:0 0 12px;text-align:center;">
      <a href="${escapeHtml(shopUrl)}" style="display:inline-block;background-color:#B8860B;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:14px 28px;border-radius:999px;">
        Explore the Collection
      </a>
    </p>`;

  const text = [
    `Welcome to the ${brand.storeName} VIP community!`,
    '',
    "You're now first in line for new luxury hair drops, exclusive promo codes, and restock announcements.",
    '',
    `Explore the collection: ${shopUrl}`,
  ].join('\n');

  return sendEmail({
    to: params.to,
    subject: `You're on the VIP list | ${brand.storeName}`,
    html: renderLayout({
      brand,
      preheader: `Welcome to the ${brand.storeName} VIP community.`,
      heading: "You're on the VIP List",
      bodyHtml,
    }),
    text,
    replyTo: brand.contactEmail,
  });
}
