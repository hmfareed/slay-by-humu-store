export interface ExportableOrder {
  _id: string;
  orderNumber?: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  paystackReference?: string | null;
  subtotal?: number;
  deliveryFee?: number;
  discountAmount?: number;
  couponCode?: string;
  processingFee?: number;
  chargedAmount?: number;
  totalAmount: number;
  user?: { name?: string; email?: string; phone?: string } | null;
  guest?: { name?: string; email?: string; phone?: string };
  contact?: { name?: string; email?: string; phone?: string };
  shippingAddress?: {
    address?: string;
    city?: string;
    region?: string;
    country?: string;
    postalCode?: string;
    phoneNumber?: string;
    deliveryInstructions?: string;
  };
  fulfillment?: {
    courierName?: string;
    courierPhone?: string;
    trackingNumber?: string;
  };
  items: { product?: { name?: string } | null; quantity: number; price: number }[];
}

const orderCode = (o: ExportableOrder) => o.orderNumber || `#${o._id.substring(0, 8)}`;
const clientName = (o: ExportableOrder) => o.contact?.name || o.user?.name || o.guest?.name || 'Guest';
const clientEmail = (o: ExportableOrder) => o.contact?.email || o.user?.email || o.guest?.email || '';
const clientPhone = (o: ExportableOrder) =>
  o.contact?.phone || o.shippingAddress?.phoneNumber || o.user?.phone || o.guest?.phone || '';

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Guard against spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildOrdersCsv(orders: ExportableOrder[]): string {
  const headers = [
    'Order Number',
    'Date',
    'Customer',
    'Email',
    'Phone',
    'Order Status',
    'Payment Status',
    'Subtotal (GHS)',
    'Delivery Fee (GHS)',
    'Coupon Code',
    'Promo Discount (GHS)',
    'Processing Fee (GHS)',
    'Order Total (GHS)',
    'Total Charged (GHS)',
    'Paystack Ref',
    'Region',
    'City',
    'Address',
    'Courier',
    'Tracking Number',
    'Items',
  ];

  const rows = orders.map((o) => {
    const discountAmount = Math.max(0, Number(o.discountAmount ?? 0));
    const deliveryFee = Math.max(0, Number(o.deliveryFee ?? 0));
    const subtotal =
      o.subtotal !== undefined && Number.isFinite(Number(o.subtotal))
        ? Math.max(0, Number(o.subtotal))
        : Math.max(0, Number(o.totalAmount ?? 0) + discountAmount - deliveryFee);
    const itemsSummary = (o.items || [])
      .map((item) => `${item.quantity}x ${item.product?.name || 'Product'}`)
      .join('; ');
    return [
      orderCode(o),
      new Date(o.createdAt).toISOString().slice(0, 19).replace('T', ' '),
      clientName(o),
      clientEmail(o),
      clientPhone(o),
      (o.status || '').replace(/_/g, ' '),
      o.paymentStatus || 'unpaid',
      subtotal.toFixed(2),
      deliveryFee.toFixed(2),
      o.couponCode || '',
      discountAmount.toFixed(2),
      Number(o.processingFee ?? 0).toFixed(2),
      Number(o.totalAmount ?? 0).toFixed(2),
      Number(o.chargedAmount || o.totalAmount || 0).toFixed(2),
      o.paystackReference || '',
      o.shippingAddress?.region || '',
      o.shippingAddress?.city || '',
      o.shippingAddress?.address || '',
      o.fulfillment?.courierName || '',
      o.fulfillment?.trackingNumber || '',
      itemsSummary,
    ].map(csvCell);
  });

  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

export function exportOrdersCsv(orders: ExportableOrder[]): void {
  const csv = buildOrdersCsv(orders);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `slaybyhumu-orders-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Builds a clean, print-ready packing slip / receipt HTML document (never includes internal adminNotes).
export function buildOrderPackingSlipHtml(order: ExportableOrder): string {
  const code = escapeHtml(orderCode(order));
  const dateStr = escapeHtml(new Date(order.createdAt).toLocaleString());
  const name = escapeHtml(clientName(order));
  const email = escapeHtml(clientEmail(order));
  const phone = escapeHtml(clientPhone(order));
  const address = escapeHtml(order.shippingAddress?.address || '');
  const location = escapeHtml(
    [order.shippingAddress?.city, order.shippingAddress?.region, order.shippingAddress?.country]
      .filter(Boolean)
      .join(', '),
  );
  const postalCode = escapeHtml(order.shippingAddress?.postalCode || '');
  const instructions = escapeHtml(order.shippingAddress?.deliveryInstructions || '');
  const paymentStatus = escapeHtml((order.paymentStatus || 'unpaid').toUpperCase());
  const orderStatus = escapeHtml((order.status || 'pending').replace(/_/g, ' ').toUpperCase());
  const courierLine = [
    order.fulfillment?.courierName,
    order.fulfillment?.courierPhone,
    order.fulfillment?.trackingNumber ? `Ref: ${order.fulfillment.trackingNumber}` : '',
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  const deliveryFee = Math.max(0, Number(order.deliveryFee ?? 0));
  const discountAmount = Math.max(0, Number(order.discountAmount ?? 0));
  const couponCode = escapeHtml((order.couponCode || '').trim());
  const total = Math.max(0, Number(order.totalAmount ?? 0));
  const subtotal =
    order.subtotal !== undefined && Number.isFinite(Number(order.subtotal))
      ? Math.max(0, Number(order.subtotal))
      : Math.max(0, total + discountAmount - deliveryFee);

  const itemRows = (order.items || [])
    .map((item) => {
      const itemName = escapeHtml(item.product?.name || 'Product');
      const lineTotal = (item.quantity * item.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const unitPrice = Number(item.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return `<tr>
        <td>${itemName}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">GHS ${unitPrice}</td>
        <td class="num">GHS ${lineTotal}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Packing Slip - ${code}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; margin: 0; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #18181b; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-family: Georgia, serif; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #a8853f; margin-top: 2px; }
    .meta { text-align: right; font-size: 12px; color: #52525b; }
    .meta strong { font-size: 15px; color: #18181b; font-family: monospace; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .box { border: 1px solid #e4e4e7; border-radius: 10px; padding: 14px; font-size: 12px; line-height: 1.55; }
    .box h3 { margin: 0 0 8px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: #71717a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #71717a; border-bottom: 1px solid #e4e4e7; padding: 10px 8px; }
    td { padding: 11px 8px; border-bottom: 1px solid #f4f4f5; }
    .num { text-align: right; font-family: monospace; }
    .totals { width: 280px; margin-left: auto; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 5px 0; color: #52525b; }
    .totals-row.discount { color: #047857; font-weight: 500; }
    .totals-row.grand { border-top: 2px solid #18181b; margin-top: 8px; padding-top: 10px; font-weight: 700; font-size: 16px; color: #18181b; }
    .footer { margin-top: 36px; padding-top: 14px; border-top: 1px dashed #d4d4d8; font-size: 11px; color: #71717a; text-align: center; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Slay by Humu</div>
      <div class="subtitle">Packing Slip &amp; Order Receipt</div>
    </div>
    <div class="meta">
      <div><strong>${code}</strong></div>
      <div>${dateStr}</div>
      <div>Status: ${orderStatus} · Payment: ${paymentStatus}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <h3>Customer</h3>
      <div><strong>${name}</strong></div>
      ${phone ? `<div>${phone}</div>` : ''}
      ${email ? `<div>${email}</div>` : ''}
    </div>
    <div class="box">
      <h3>Delivery Address</h3>
      <div><strong>${address}</strong></div>
      ${location ? `<div>${location}</div>` : ''}
      ${postalCode ? `<div>GPS / Postal: ${postalCode}</div>` : ''}
      ${instructions ? `<div style="margin-top:6px;"><em>Note: ${instructions}</em></div>` : ''}
      ${courierLine ? `<div style="margin-top:6px;"><strong>Courier:</strong> ${courierLine}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th class="num">Qty</th>
        <th class="num">Unit Price</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Items Subtotal</span><span class="num">GHS ${subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
    <div class="totals-row"><span>Delivery Fee</span><span class="num">${deliveryFee > 0 ? `GHS ${deliveryFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Free'}</span></div>
    ${discountAmount > 0 ? `<div class="totals-row discount"><span>Promo Discount${couponCode ? ` (${couponCode})` : ''}</span><span class="num">-GHS ${discountAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>` : ''}
    <div class="totals-row grand"><span>Order Total</span><span class="num">GHS ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
  </div>

  <div class="footer">Thank you for shopping with Slay by Humu.</div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;
}

// Opens a clean, print-ready packing slip / receipt window (never includes internal adminNotes).
export function printOrderPackingSlip(order: ExportableOrder): boolean {
  const popup = window.open('', '_blank', 'width=820,height=920');
  if (!popup) return false;

  const html = buildOrderPackingSlipHtml(order);
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}
