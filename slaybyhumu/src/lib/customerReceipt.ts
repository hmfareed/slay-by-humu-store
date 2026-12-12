export interface ReceiptLineItem {
  name: string;
  quantity: number;
  price: number;
}

export interface CustomerReceiptData {
  orderId?: string;
  orderNumber?: string;
  createdAt?: string;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentReference?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  shippingAddress?: {
    address?: string;
    city?: string;
    region?: string;
    country?: string;
    postalCode?: string;
    deliveryInstructions?: string;
  };
  fulfillment?: {
    courierName?: string;
    courierPhone?: string;
    trackingNumber?: string;
  };
  items: ReceiptLineItem[];
  subtotal?: number;
  deliveryFee?: number;
  discountAmount?: number;
  couponCode?: string;
  processingFee?: number;
  chargedAmount?: number;
  totalAmount: number;
}

export interface ReceiptStoreInfo {
  storeName?: string;
  contactEmail?: string;
  contactPhone?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatGhs(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₵${safe.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso?: string): string {
  if (!iso) return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolvePaymentBadge(paymentStatus?: string): { label: string; bg: string; color: string; border: string } {
  const normalized = (paymentStatus || 'unpaid').toLowerCase();
  if (normalized === 'paid') {
    return { label: 'Paid', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
  }
  if (normalized === 'refunded') {
    return { label: 'Refunded', bg: '#f0f9ff', color: '#0369a1', border: '#bae6fd' };
  }
  return { label: 'Payment Pending', bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
}

function formatOrderStatus(status?: string): string {
  if (!status) return 'Processing';
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Generates a self-contained, XSS-safe, print-ready HTML receipt for customers.
 * Never includes internal admin fields.
 */
export function buildCustomerReceiptHtml(
  order: CustomerReceiptData,
  store?: ReceiptStoreInfo,
): string {
  const storeName = escapeHtml((store?.storeName || 'Slay by Humu').trim() || 'Slay by Humu');
  const storePhone = escapeHtml((store?.contactPhone || '').trim());
  const storeEmail = escapeHtml((store?.contactEmail || '').trim());

  const orderCode = escapeHtml(
    order.orderNumber || (order.orderId ? `#${order.orderId.slice(-8).toUpperCase()}` : 'ORDER'),
  );
  const dateStr = escapeHtml(formatDate(order.createdAt));
  const statusLabel = escapeHtml(formatOrderStatus(order.status));
  const badge = resolvePaymentBadge(order.paymentStatus);
  const paymentMethod = escapeHtml((order.paymentMethod || 'Paystack').trim());
  const paymentRef = escapeHtml((order.paymentReference || '').trim());

  const customerName = escapeHtml((order.customerName || '').trim());
  const customerEmail = escapeHtml((order.customerEmail || '').trim());
  const customerPhone = escapeHtml((order.customerPhone || '').trim());

  const addrStreet = escapeHtml((order.shippingAddress?.address || '').trim());
  const addrLocation = escapeHtml(
    [order.shippingAddress?.city, order.shippingAddress?.region, order.shippingAddress?.country]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim())
      .join(', '),
  );
  const addrPostal = escapeHtml((order.shippingAddress?.postalCode || '').trim());
  const addrNotes = escapeHtml((order.shippingAddress?.deliveryInstructions || '').trim());

  const courierName = escapeHtml((order.fulfillment?.courierName || '').trim());
  const courierPhone = escapeHtml((order.fulfillment?.courierPhone || '').trim());
  const trackingNumber = escapeHtml((order.fulfillment?.trackingNumber || '').trim());
  const hasFulfillment = Boolean(courierName || courierPhone || trackingNumber);

  const hasCustomerBox = Boolean(customerName || customerEmail || customerPhone);
  const hasDeliveryBox = Boolean(addrStreet || addrLocation || addrPostal || addrNotes || hasFulfillment);

  const items = Array.isArray(order.items) ? order.items : [];
  const computedItemsSum = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.price) || 0) * Math.max(0, Number(item.quantity) || 0),
    0,
  );

  const deliveryFee = Math.max(0, Number(order.deliveryFee) || 0);
  const discountAmount = Math.max(0, Number(order.discountAmount) || 0);
  const processingFee = Math.max(0, Number(order.processingFee) || 0);
  const orderTotal = Math.max(0, Number(order.totalAmount) || 0);
  const subtotal =
    order.subtotal !== undefined && Number.isFinite(Number(order.subtotal))
      ? Math.max(0, Number(order.subtotal))
      : items.length > 0
      ? computedItemsSum
      : Math.max(0, orderTotal + discountAmount - deliveryFee);

  const finalTotal =
    order.chargedAmount && Number(order.chargedAmount) > 0
      ? Number(order.chargedAmount)
      : orderTotal;

  const couponCode = escapeHtml((order.couponCode || '').trim());

  const itemRows = items
    .map((item) => {
      const name = escapeHtml((item.name || 'Item').trim() || 'Item');
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = Math.max(0, Number(item.price) || 0);
      const lineTotal = unitPrice * qty;
      return `<tr>
        <td class="item-name">${name}</td>
        <td class="num">${qty}</td>
        <td class="num">${escapeHtml(formatGhs(unitPrice))}</td>
        <td class="num strong">${escapeHtml(formatGhs(lineTotal))}</td>
      </tr>`;
    })
    .join('');

  const storeContactLine = [storePhone, storeEmail].filter(Boolean).join(' &middot; ');

  const infoGridHtml =
    hasCustomerBox || hasDeliveryBox
      ? `<div class="info-grid ${hasCustomerBox && hasDeliveryBox ? 'two-col' : 'one-col'}">
          ${
            hasCustomerBox
              ? `<div class="info-box">
                  <h3>Billed To</h3>
                  ${customerName ? `<div class="primary">${customerName}</div>` : ''}
                  ${customerPhone ? `<div>${customerPhone}</div>` : ''}
                  ${customerEmail ? `<div>${customerEmail}</div>` : ''}
                </div>`
              : ''
          }
          ${
            hasDeliveryBox
              ? `<div class="info-box">
                  <h3>Delivery Details</h3>
                  ${addrStreet ? `<div class="primary">${addrStreet}</div>` : ''}
                  ${addrLocation ? `<div>${addrLocation}</div>` : ''}
                  ${addrPostal ? `<div>Postal / GPS: ${addrPostal}</div>` : ''}
                  ${addrNotes ? `<div class="note">Note: ${addrNotes}</div>` : ''}
                  ${
                    hasFulfillment
                      ? `<div class="dispatch">
                          <span class="dispatch-label">Dispatch:</span>
                          ${[
                            courierName,
                            courierPhone,
                            trackingNumber ? `Ref ${trackingNumber}` : '',
                          ]
                            .filter(Boolean)
                            .join(' &middot; ')}
                        </div>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>`
      : '';

  const totalLabel =
    (order.paymentStatus || '').toLowerCase() === 'paid' ? 'Total Paid' : 'Total Due';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Receipt ${orderCode} - ${storeName}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: #f5f4f1;
      color: #18181b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .toolbar {
      max-width: 720px;
      margin: 0 auto 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #18181b;
      color: #ffffff;
      padding: 12px 18px;
      border-radius: 14px;
      font-size: 13px;
    }
    .toolbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn {
      appearance: none;
      border: 0;
      border-radius: 999px;
      padding: 8px 18px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .btn-gold { background: #C5A059; color: #ffffff; }
    .btn-gold:hover { background: #b08d4b; }
    .btn-ghost { background: rgba(255,255,255,0.12); color: #ffffff; }
    .btn-ghost:hover { background: rgba(255,255,255,0.2); }

    .sheet {
      max-width: 720px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e7e5e0;
      border-radius: 20px;
      padding: 36px 32px;
      box-shadow: 0 12px 40px -16px rgba(0, 0, 0, 0.08);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 22px;
      border-bottom: 2px solid #18181b;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    .brand {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 28px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #18181b;
    }
    .brand-sub {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.2em;
      color: #a6843d;
      margin-top: 4px;
      font-weight: 600;
    }
    .brand-contact {
      font-size: 12px;
      color: #71717a;
      margin-top: 6px;
    }
    .meta {
      text-align: right;
      font-size: 12px;
      color: #52525b;
      line-height: 1.6;
    }
    .order-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 16px;
      font-weight: 700;
      color: #18181b;
      letter-spacing: 0.03em;
    }
    .badge {
      display: inline-block;
      margin-top: 6px;
      padding: 3px 11px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      background: ${badge.bg};
      color: ${badge.color};
      border: 1px solid ${badge.border};
    }

    .summary-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
      background: #faf9f7;
      border: 1px solid #eceae4;
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 22px;
      font-size: 12px;
    }
    .summary-strip .k {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #71717a;
      margin-bottom: 3px;
    }
    .summary-strip .v {
      font-weight: 600;
      color: #18181b;
      word-break: break-word;
    }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

    .info-grid {
      display: grid;
      gap: 14px;
      margin-bottom: 24px;
    }
    .info-grid.two-col { grid-template-columns: 1fr 1fr; }
    .info-grid.one-col { grid-template-columns: 1fr; }
    .info-box {
      border: 1px solid #e7e5e0;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 12.5px;
      line-height: 1.55;
      color: #3f3f46;
    }
    .info-box h3 {
      margin: 0 0 8px;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: #a6843d;
    }
    .info-box .primary { font-weight: 600; color: #18181b; }
    .info-box .note { margin-top: 6px; font-style: italic; color: #52525b; }
    .info-box .dispatch {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px dashed #e4e4e7;
      font-size: 12px;
    }
    .info-box .dispatch-label { font-weight: 600; color: #18181b; }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
      font-size: 13px;
    }
    thead th {
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #71717a;
      border-bottom: 1px solid #d4d4d8;
      padding: 10px 8px;
    }
    tbody td {
      padding: 12px 8px;
      border-bottom: 1px solid #f1f0ec;
      vertical-align: top;
    }
    .item-name { font-weight: 500; color: #18181b; }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .strong { font-weight: 600; color: #18181b; }

    .totals {
      max-width: 300px;
      margin-left: auto;
      font-size: 13px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding: 6px 0;
      color: #52525b;
    }
    .totals-row.discount { color: #047857; font-weight: 500; }
    .totals-row.grand {
      border-top: 2px solid #18181b;
      margin-top: 8px;
      padding-top: 12px;
      font-size: 16px;
      font-weight: 700;
      color: #18181b;
    }

    .footer {
      margin-top: 34px;
      padding-top: 16px;
      border-top: 1px dashed #d4d4d8;
      text-align: center;
      font-size: 11.5px;
      color: #71717a;
      line-height: 1.6;
    }
    .footer strong { color: #18181b; }

    @media (max-width: 600px) {
      .sheet { padding: 24px 18px; }
      .meta { text-align: left; }
      .info-grid.two-col { grid-template-columns: 1fr; }
      .totals { max-width: 100%; }
    }

    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .sheet {
        max-width: none;
        border: 0;
        border-radius: 0;
        box-shadow: none;
        padding: 16px;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <span>Save as PDF or print a copy for your records.</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-gold" onclick="window.print()">Print / Save PDF</button>
      <button type="button" class="btn btn-ghost" onclick="window.close()">Close</button>
    </div>
  </div>

  <main class="sheet">
    <header class="header">
      <div>
        <div class="brand">${storeName}</div>
        <div class="brand-sub">Official Order Receipt</div>
        ${storeContactLine ? `<div class="brand-contact">${storeContactLine}</div>` : ''}
      </div>
      <div class="meta">
        <div class="order-code">${orderCode}</div>
        <div>${dateStr}</div>
        <div><span class="badge">${escapeHtml(badge.label)}</span></div>
      </div>
    </header>

    <section class="summary-strip" aria-label="Order summary">
      <div>
        <div class="k">Order Status</div>
        <div class="v">${statusLabel}</div>
      </div>
      <div>
        <div class="k">Payment Method</div>
        <div class="v">${paymentMethod}</div>
      </div>
      ${
        paymentRef
          ? `<div>
              <div class="k">Payment Ref</div>
              <div class="v mono">${paymentRef}</div>
            </div>`
          : ''
      }
      <div>
        <div class="k">Currency</div>
        <div class="v">GHS (₵)</div>
      </div>
    </section>

    ${infoGridHtml}

    ${
      items.length > 0
        ? `<table>
            <thead>
              <tr>
                <th>Item</th>
                <th class="num">Qty</th>
                <th class="num">Unit Price</th>
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemRows}
            </tbody>
          </table>`
        : ''
    }

    <section class="totals" aria-label="Totals breakdown">
      <div class="totals-row">
        <span>Items Subtotal</span>
        <span class="num">${escapeHtml(formatGhs(subtotal))}</span>
      </div>
      <div class="totals-row">
        <span>Delivery</span>
        <span class="num">${deliveryFee > 0 ? escapeHtml(formatGhs(deliveryFee)) : 'Free'}</span>
      </div>
      ${
        discountAmount > 0
          ? `<div class="totals-row discount">
              <span>Promo Discount${couponCode ? ` (${couponCode})` : ''}</span>
              <span class="num">-${escapeHtml(formatGhs(discountAmount))}</span>
            </div>`
          : ''
      }
      ${
        processingFee > 0
          ? `<div class="totals-row">
              <span>Processing Fee</span>
              <span class="num">${escapeHtml(formatGhs(processingFee))}</span>
            </div>`
          : ''
      }
      <div class="totals-row grand">
        <span>${escapeHtml(totalLabel)}</span>
        <span class="num">${escapeHtml(formatGhs(finalTotal))}</span>
      </div>
    </section>

    <footer class="footer">
      <div><strong>Thank you for shopping with ${storeName}.</strong></div>
      <div>Please keep this receipt for your records.${storeContactLine ? ` Need help? Reach us at ${storeContactLine}.` : ''}</div>
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Opens a branded, print-ready customer receipt in a new tab and triggers print/PDF dialog.
 * If pop-ups are blocked, falls back seamlessly to a hidden print iframe so it still works.
 */
export function openCustomerReceipt(
  order: CustomerReceiptData,
  store?: ReceiptStoreInfo,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const html = buildCustomerReceiptHtml(order, store);

  try {
    const popup = window.open('', '_blank', 'width=840,height=960');
    if (popup) {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      // Give the browser a moment to finish layout before opening the print/Save-as-PDF sheet
      window.setTimeout(() => {
        try {
          popup.print();
        } catch {
          // User can still use the built-in Print / Save PDF button in the receipt toolbar
        }
      }, 250);
      return true;
    }
  } catch {
    // Fall through to hidden iframe fallback
  }

  // Fallback when pop-ups are blocked: render into a hidden iframe and print it directly
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(cleanup, 60_000);
      }
    }, 250);
    return true;
  } catch {
    return false;
  }
}
