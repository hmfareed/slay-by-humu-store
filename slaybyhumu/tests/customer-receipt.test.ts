import { describe, expect, it } from 'vitest';
import { buildCustomerReceiptHtml } from '@/src/lib/customerReceipt';

describe('buildCustomerReceiptHtml', () => {
  it('renders itemized order details, promo discount, delivery fee, processing fee, and store contact', () => {
    const html = buildCustomerReceiptHtml(
      {
        orderId: '65f123456789abcdef012345',
        orderNumber: 'SBH-20261212-1042',
        createdAt: '2026-12-12T10:30:00.000Z',
        status: 'shipped',
        paymentStatus: 'paid',
        paymentMethod: 'Paystack',
        paymentReference: 'PAY_REF_9981',
        customerName: 'Ama Mensah',
        customerEmail: 'ama@example.com',
        customerPhone: '0241234567',
        shippingAddress: {
          address: '14 Oxford St, Osu',
          city: 'Accra',
          region: 'Greater Accra',
          country: 'Ghana',
          postalCode: 'GA-123-4567',
          deliveryInstructions: 'Call at the gate',
        },
        fulfillment: {
          courierName: 'Bolt Send',
          courierPhone: '0559876543',
          trackingNumber: 'BLT-7788',
        },
        items: [
          { name: 'HD Lace Frontal Wig 24"', quantity: 1, price: 850 },
          { name: 'Silk Bonnet', quantity: 2, price: 50 },
        ],
        subtotal: 950,
        deliveryFee: 40,
        discountAmount: 95,
        couponCode: 'SLAY10',
        processingFee: 17.45,
        chargedAmount: 912.45,
        totalAmount: 895,
      },
      {
        storeName: 'Slay by Humu',
        contactEmail: 'hello@slaybyhumu.com',
        contactPhone: '+233240000000',
      },
    );

    expect(html).toContain('SBH-20261212-1042');
    expect(html).toContain('Slay by Humu');
    expect(html).toContain('Official Order Receipt');
    expect(html).toContain('Paid');
    expect(html).toContain('Total Paid');
    expect(html).toContain('PAY_REF_9981');
    expect(html).toContain('Ama Mensah');
    expect(html).toContain('14 Oxford St, Osu');
    expect(html).toContain('Bolt Send');
    expect(html).toContain('Ref BLT-7788');
    expect(html).toContain('HD Lace Frontal Wig 24&quot;');
    expect(html).toContain('Silk Bonnet');
    expect(html).toContain('Promo Discount (SLAY10)');
    expect(html).toContain('-₵95.00');
    expect(html).toContain('Processing Fee');
    expect(html).toContain('₵17.45');
    expect(html).toContain('₵912.45');
    expect(html).toContain('hello@slaybyhumu.com');
  });

  it('shows Free delivery, Total Due for unpaid orders, and omits empty Billed To box when PII is absent', () => {
    const html = buildCustomerReceiptHtml({
      orderNumber: 'SBH-20261212-2001',
      status: 'pending',
      paymentStatus: 'unpaid',
      shippingAddress: {
        city: 'Kumasi',
        region: 'Ashanti',
        country: 'Ghana',
      },
      items: [{ name: 'Edge Control Gel', quantity: 2, price: 60 }],
      subtotal: 120,
      deliveryFee: 0,
      totalAmount: 120,
    });

    expect(html).toContain('Payment Pending');
    expect(html).toContain('Total Due');
    expect(html).toContain('>Free<');
    expect(html).not.toContain('Billed To');
    expect(html).toContain('Kumasi, Ashanti, Ghana');
  });

  it('escapes HTML special characters across all dynamic fields to prevent XSS', () => {
    const html = buildCustomerReceiptHtml(
      {
        orderNumber: 'SBH-<script>alert(1)</script>',
        customerName: '<img src=x onerror=alert(1)>',
        couponCode: '<b>PROMO</b>',
        shippingAddress: {
          address: '"><script>evil()</script>',
        },
        items: [{ name: '<svg onload=alert(1)>Wig', quantity: 1, price: 200 }],
        totalAmount: 200,
      },
      { storeName: 'Slay & <Humu>' },
    );

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg onload=');
    expect(html).not.toContain('<script>evil()</script>');
    expect(html).toContain('Slay &amp; &lt;Humu&gt;');
    expect(html).toContain('&lt;svg onload=alert(1)&gt;Wig');
  });
});
