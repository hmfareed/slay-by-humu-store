import { describe, expect, it } from 'vitest';
import { buildOrderPackingSlipHtml, buildOrdersCsv } from '@/src/lib/adminOrderExport';
import { isValidSocialLink, normalizeSocialUrl } from '@/src/lib/storeSettings';

describe('admin order CSV and packing slip promo discounts', () => {
  const discountedOrder = {
    _id: '65f123456789abcdef012345',
    orderNumber: 'SBH-20261212-3001',
    createdAt: '2026-12-12T13:00:00.000Z',
    status: 'processing',
    paymentStatus: 'paid',
    deliveryFee: 30,
    discountAmount: 80,
    couponCode: 'SLAY10',
    totalAmount: 750, // subtotal 800 + 30 delivery - 80 discount = 750
    chargedAmount: 764.63,
    processingFee: 14.63,
    contact: { name: 'Abena Boateng', email: 'abena@example.com', phone: '0241234567' },
    shippingAddress: { address: '22 Ring Rd', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
    items: [{ product: { name: 'Raw Straight Wig 22"' }, quantity: 1, price: 800 }],
  };

  it('includes Coupon Code, Promo Discount, and accurate subtotal fallback in CSV export', () => {
    const csv = buildOrdersCsv([discountedOrder]);
    expect(csv).toContain('Coupon Code,Promo Discount (GHS)');
    expect(csv).toContain(',800.00,30.00,SLAY10,80.00,14.63,750.00,764.63,');
  });

  it('renders promo discount row and escapes unsafe coupon codes in packing slip HTML', () => {
    const html = buildOrderPackingSlipHtml({
      ...discountedOrder,
      deliveryFee: 0,
      totalAmount: 720,
      couponCode: '<script>SLAY</script>',
    });

    expect(html).toContain('Promo Discount (&lt;script&gt;SLAY&lt;/script&gt;)');
    expect(html).toContain('-GHS 80.00');
    expect(html).toContain('>Free<');
    expect(html).not.toContain('<script>SLAY</script>');
  });
});

describe('social media URL normalization and validation', () => {
  it('normalizes handles and full URLs for Instagram and TikTok', () => {
    expect(normalizeSocialUrl('instagram', '@slaybyhumu')).toBe('https://instagram.com/slaybyhumu');
    expect(normalizeSocialUrl('instagram', 'slay.by.humu')).toBe('https://instagram.com/slay.by.humu');
    expect(normalizeSocialUrl('instagram', 'https://www.instagram.com/slaybyhumu/')).toBe(
      'https://www.instagram.com/slaybyhumu/',
    );

    expect(normalizeSocialUrl('tiktok', '@slaybyhumu')).toBe('https://www.tiktok.com/@slaybyhumu');
    expect(normalizeSocialUrl('tiktok', 'slaybyhumu')).toBe('https://www.tiktok.com/@slaybyhumu');
    expect(normalizeSocialUrl('tiktok', 'https://www.tiktok.com/@slaybyhumu')).toBe(
      'https://www.tiktok.com/@slaybyhumu',
    );
  });

  it('allows empty strings to clear links and rejects unsafe or mismatched URLs', () => {
    expect(normalizeSocialUrl('instagram', '   ')).toBe('');
    expect(isValidSocialLink('tiktok', '')).toBe(true);

    expect(normalizeSocialUrl('instagram', 'javascript:alert(1)')).toBeNull();
    expect(normalizeSocialUrl('instagram', 'https://evil.com/slaybyhumu')).toBeNull();
    expect(normalizeSocialUrl('instagram', 'https://instagram.com/')).toBeNull();
    expect(normalizeSocialUrl('tiktok', 'https://instagram.com/slaybyhumu')).toBeNull();
    expect(isValidSocialLink('tiktok', 'not a handle with spaces')).toBe(false);
  });
});
