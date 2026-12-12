import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import { Notification, Order, Product, StoreSettings } from '@/src/server/models';
import { invalidateStoreSettingsCache } from '@/src/server/storeSettings';
import * as adminSettings from '@/app/api/admin/settings/route';
import * as publicSettings from '@/app/api/settings/route';
import * as orders from '@/app/api/orders/route';
import * as orderStatus from '@/app/api/orders/[id]/status/route';
import * as initialize from '@/app/api/payments/initialize/route';
import * as register from '@/app/api/users/register/route';
import * as me from '@/app/api/users/me/route';
import { contactMessage, formatPhoneDisplay, productInquiryMessage, whatsappLink } from '@/src/lib/contact';
import { productJsonLd, productMetadata, type SeoProduct } from '@/src/server/seo';

let wigId: string;

beforeAll(async () => {
  const wig = await Product.create({
    name: 'Luxury Lace Wig',
    description: 'Raw straight wig',
    price: 500,
    category: 'Wigs',
    stock: 100,
  });
  wigId = wig._id.toString();
});

beforeEach(async () => {
  await StoreSettings.collection.deleteMany({});
  await invalidateStoreSettingsCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin and public store settings security', () => {
  it('enforces admin-only access on /api/admin/settings', async () => {
    const customer = await createUser();
    expect((await call(adminSettings.GET, 'GET', '/api/admin/settings')).status).toBe(401);
    expect((await call(adminSettings.GET, 'GET', '/api/admin/settings', { token: customer.token })).status).toBe(403);
    expect(
      (
        await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
          token: customer.token,
          body: { storeOpen: false },
        })
      ).status,
    ).toBe(403);
  });

  it('never leaks legacy paymentMethods apiKeys, migrates legacy deliveryRegions, and scrubs secrets on save', async () => {
    const admin = await createUser({ role: 'admin' });
    await StoreSettings.collection.insertOne({
      storeName: 'Legacy Atelier',
      deliveryFee: 30,
      deliveryRegions: ['Greater Accra', 'Ashanti'],
      paymentMethods: [{ name: 'Card', enabled: true, apiKey: 'sk_live_super_secret_leaked' }],
    });
    await invalidateStoreSettingsCache();

    const adminRes = await call(adminSettings.GET, 'GET', '/api/admin/settings', { token: admin.token });
    expect(adminRes.status).toBe(200);
    expect(adminRes.data.paymentMethods).toBeUndefined();
    expect(JSON.stringify(adminRes.data)).not.toContain('sk_live_super_secret_leaked');
    expect(adminRes.data.paystackStatus).toEqual({ connected: true, mode: 'test' });
    expect(adminRes.data.deliveryRegions).toEqual([
      { region: 'Greater Accra', fee: 30 },
      { region: 'Ashanti', fee: 30 },
    ]);

    const pubRes = await call(publicSettings.GET, 'GET', '/api/settings');
    expect(pubRes.status).toBe(200);
    expect(pubRes.data).toMatchObject({
      storeName: 'Legacy Atelier',
      storeOpen: true,
    });
    expect(pubRes.data.notifications).toBeUndefined();
    expect(pubRes.data.changeHistory).toBeUndefined();
    expect(pubRes.data.paystackStatus).toBeUndefined();
    expect(pubRes.data.paymentMethods).toBeUndefined();

    // Saving cleans up legacy paymentMethods from MongoDB
    const saved = await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { storeName: 'Slay by Humu Atelier' },
    });
    expect(saved.status).toBe(200);
    const rawDoc = await StoreSettings.collection.findOne({});
    expect(rawDoc?.paymentMethods).toBeUndefined();
    expect(rawDoc?.currency).toBeUndefined();
  });
});

describe('store settings validation and change history', () => {
  it('rejects unknown fields and invalid values', async () => {
    const admin = await createUser({ role: 'admin' });
    const put = (body: unknown) =>
      call(adminSettings.PUT, 'PUT', '/api/admin/settings', { token: admin.token, body });

    expect((await put({})).status).toBe(400);
    expect((await put({ currency: 'USD' })).status).toBe(400);
    expect((await put({ paymentMethods: [{ name: 'MoMo', enabled: true }] })).status).toBe(400);
    expect((await put({ deliveryFee: 20 })).status).toBe(400);
    expect((await put({ storeName: '   ' })).status).toBe(400);
    expect((await put({ contactEmail: 'not-an-email' })).status).toBe(400);
    expect((await put({ contactPhone: '123' })).status).toBe(400);
    expect((await put({ storeOpen: 'yes' })).status).toBe(400);
    expect((await put({ deliveryRegions: [] })).status).toBe(400);
    expect((await put({ deliveryRegions: [{ region: 'Greater Accra', fee: -5 }] })).status).toBe(400);
    expect((await put({ deliveryRegions: [{ region: 'Narnia', fee: 10 }] })).status).toBe(400);
    expect(
      (
        await put({
          deliveryRegions: [
            { region: 'Greater Accra', fee: 20 },
            { region: 'Greater Accra', fee: 30 },
          ],
        })
      ).status,
    ).toBe(400);
    expect((await put({ notifications: { bogus: true } })).status).toBe(400);
  });

  it('records who changed which settings and when', async () => {
    const admin = await createUser({ role: 'admin', name: 'Humu Owner' });

    const res1 = await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: {
        deliveryRegions: [
          { region: 'Greater Accra', fee: 35 },
          { region: 'Ashanti', fee: 60 },
        ],
      },
    });
    expect(res1.status).toBe(200);
    expect(res1.data.changeHistory).toHaveLength(1);
    expect(res1.data.changeHistory[0]).toMatchObject({
      changedBy: admin.id,
      changedByName: 'Humu Owner',
    });
    expect(res1.data.changeHistory[0].changes[0].field).toBe('deliveryRegions');

    const res2 = await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { storeOpen: false, closedMessage: 'Back Monday!' },
    });
    expect(res2.status).toBe(200);
    expect(res2.data.changeHistory).toHaveLength(2);
    expect(res2.data.changeHistory[0].changes.map((c: { field: string }) => c.field).sort()).toEqual([
      'closedMessage',
      'storeOpen',
    ]);
  });
});

describe('delivery fees, allowed regions, and store-open switch at checkout', () => {
  const guest = { name: 'Ama', email: 'ama@example.com', phone: '0241234567' };

  it('computes per-region delivery fees on the server, includes them in Paystack totals, and preserves older orders', async () => {
    const admin = await createUser({ role: 'admin' });
    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: {
        deliveryRegions: [
          { region: 'Greater Accra', fee: 35 },
          { region: 'Ashanti', fee: 60 },
        ],
      },
    });

    // Region not enabled is rejected
    const blockedRegion = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '1 High St', city: 'Ho', region: 'Volta' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(blockedRegion.status).toBe(400);
    expect(blockedRegion.data.errors?.region).toBeDefined();

    // Allowed region charges server fee (ignores any client-supplied deliveryFee / totalAmount)
    const placed = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
        deliveryFee: 0,
        totalAmount: 1,
      },
    });
    expect(placed.status).toBe(201);
    expect(placed.data.order).toMatchObject({
      subtotal: 500,
      deliveryFee: 35,
      totalAmount: 535,
    });

    // Paystack charges (subtotal + deliveryFee) / (1 - 0.0195)
    const fetchMock = vi.fn(async () =>
      Response.json({
        status: true,
        data: { authorization_url: 'https://checkout.paystack.com/x', access_code: 'ac', reference: 'ref-del' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const pay = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId: placed.data.order._id, guestToken: placed.data.guestToken },
    });
    expect(pay.status).toBe(200);
    const expectedCharged = parseFloat((535 / (1 - 0.0195)).toFixed(2));
    expect(pay.data.chargedAmount).toBe(expectedCharged);

    // Changing delivery fees later does NOT alter existing orders
    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { deliveryRegions: [{ region: 'Ashanti', fee: 90 }] },
    });
    const stored = await Order.findById(placed.data.order._id).lean();
    expect(stored).toMatchObject({ subtotal: 500, deliveryFee: 35, totalAmount: 535 });
  });

  it('blocks new orders with 503 when the store is closed and resumes when reopened', async () => {
    const admin = await createUser({ role: 'admin' });
    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { storeOpen: false, closedMessage: 'Closed for restocking until Friday.' },
    });

    const closedRes = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(closedRes.status).toBe(503);
    expect(closedRes.data).toMatchObject({
      storeClosed: true,
      message: 'Closed for restocking until Friday.',
    });

    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { storeOpen: true },
    });

    const openRes = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(openRes.status).toBe(201);
  });
});

describe('notification toggles', () => {
  it('honors notifications.newOrder and notifications.statusUpdate', async () => {
    await Notification.deleteMany({});
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    // Disable both toggles
    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { notifications: { newOrder: false, statusUpdate: false } },
    });

    const order1 = await call(orders.POST, 'POST', '/api/orders', {
      token: customer.token,
      body: {
        contact: { name: 'Ama', phone: '0241234567' },
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(order1.status).toBe(201);
    expect(await Notification.countDocuments({ user: admin.id })).toBe(0);

    await call(orderStatus.PUT, 'PUT', '/api/orders/x/status', {
      token: admin.token,
      params: { id: order1.data.order._id },
      body: { status: 'shipped' },
    });
    expect(await Notification.countDocuments({ user: customer.id })).toBe(0);

    // Re-enable both toggles
    await call(adminSettings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: { notifications: { newOrder: true, statusUpdate: true } },
    });

    const order2 = await call(orders.POST, 'POST', '/api/orders', {
      token: customer.token,
      body: {
        contact: { name: 'Ama', phone: '0241234567' },
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(order2.status).toBe(201);
    expect(await Notification.countDocuments({ user: admin.id, title: 'New Order Received' })).toBe(1);

    await call(orderStatus.PUT, 'PUT', '/api/orders/x/status', {
      token: admin.token,
      params: { id: order2.data.order._id },
      body: { status: 'delivered' },
    });
    expect(await Notification.countDocuments({ user: customer.id, title: 'Order Delivered' })).toBe(1);
  });
});

describe('email change password verification and rate limiting', () => {
  it('requires current password to change email and rate-limits repeated updates', async () => {
    const reg = await call(register.POST, 'POST', '/api/users/register', {
      body: { name: 'Admin Person', email: 'admin-email-test@example.com', password: 'password123' },
    });
    const token = sessionCookie(reg)!.value;

    const missingPw = await call(me.PUT, 'PUT', '/api/users/me', {
      token,
      body: { email: 'new-admin@example.com' },
    });
    expect(missingPw.status).toBe(400);

    const wrongPw = await call(me.PUT, 'PUT', '/api/users/me', {
      token,
      body: { email: 'new-admin@example.com', currentPassword: 'wrongpassword' },
    });
    expect(wrongPw.status).toBe(400);

    const ok = await call(me.PUT, 'PUT', '/api/users/me', {
      token,
      body: { email: 'new-admin@example.com', currentPassword: 'password123' },
    });
    expect(ok.status).toBe(200);
    expect(ok.data.email).toBe('new-admin@example.com');

    // Rate limit on repeated profile writes from the same IP
    let lastStatus = 0;
    for (let i = 0; i < 21; i++) {
      lastStatus = (
        await call(me.PUT, 'PUT', '/api/users/me', {
          token,
          body: { name: `Admin ${i}` },
          ip: '198.51.100.42',
        })
      ).status;
    }
    expect(lastStatus).toBe(429);
  });
});

describe('dynamic store profile helpers (WhatsApp & SEO)', () => {
  it('formats dynamic phone numbers and store names with safe defaults', () => {
    expect(whatsappLink('Hello', '024 123 4567')).toBe('https://wa.me/233241234567?text=Hello');
    expect(formatPhoneDisplay('0241234567')).toBe('+233 24 123 4567');
    expect(contactMessage({ name: 'Ama', message: 'Hi', storeName: 'Humu Atelier' })).toBe(
      'Hi Humu Atelier, this is Ama.\n\nHi',
    );
    expect(
      productInquiryMessage({
        productName: 'Curly Wig',
        price: 400,
        productUrl: 'https://slaybyhumu.store/products/123',
        storeName: 'Humu Atelier',
      }),
    ).toBe('Hi Humu Atelier, I have a question about "Curly Wig" (₵400.00).\nhttps://slaybyhumu.store/products/123');
    expect(
      productInquiryMessage({
        productName: 'Curly Wig',
        price: 400,
        isSoldOut: true,
        storeName: 'Humu Atelier',
      }),
    ).toBe('Hi Humu Atelier, is "Curly Wig" (₵400.00) going to be restocked soon?');

    const product: SeoProduct = {
      _id: { toString: () => '64b000000000000000000001' },
      name: 'Curly Wig',
      description: '',
      price: 400,
      salePrice: null,
      category: 'Wigs',
      stock: 5,
      images: [],
      isSoldOut: false,
      averageRating: 0,
      numReviews: 0,
    };
    expect(productMetadata('64b000000000000000000001', product, 'Humu Atelier').title).toBe(
      'Curly Wig | Humu Atelier',
    );
    expect(productJsonLd(product, 'Humu Atelier').offers.seller.name).toBe('Humu Atelier');
  });
});

describe('storefront announcement bar settings', () => {
  it('defaults to disabled and validates text/link before saving and exposing publicly', async () => {
    const admin = await createUser({ role: 'admin', name: 'Humu Owner' });
    const put = (body: unknown) =>
      call(adminSettings.PUT, 'PUT', '/api/admin/settings', { token: admin.token, body });

    // Default public response includes disabled announcement
    const initialPub = await call(publicSettings.GET, 'GET', '/api/settings');
    expect(initialPub.status).toBe(200);
    expect(initialPub.data.announcement).toEqual({ enabled: false, text: '', link: '' });

    // Rejects invalid announcement payloads
    expect((await put({ announcement: {} })).status).toBe(400);
    expect((await put({ announcement: { bogus: true } })).status).toBe(400);
    expect((await put({ announcement: { enabled: true, text: '' } })).status).toBe(400);
    expect((await put({ announcement: { enabled: true, text: 'x'.repeat(161) } })).status).toBe(400);
    expect(
      (await put({ announcement: { enabled: true, text: 'Promo', link: 'javascript:alert(1)' } })).status,
    ).toBe(400);
    expect(
      (await put({ announcement: { enabled: true, text: 'Promo', link: '//evil.example/phish' } })).status,
    ).toBe(400);

    // Accepts valid relative link and exposes on /api/settings
    const saved = await put({
      announcement: {
        enabled: true,
        text: 'Free Accra delivery over ₵1,500',
        link: '/products?category=Wigs',
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.data.announcement).toEqual({
      enabled: true,
      text: 'Free Accra delivery over ₵1,500',
      link: '/products?category=Wigs',
    });
    expect(saved.data.changeHistory[0].changes.map((c: { field: string }) => c.field).sort()).toEqual([
      'announcement.enabled',
      'announcement.link',
      'announcement.text',
    ]);

    const pubAfter = await call(publicSettings.GET, 'GET', '/api/settings');
    expect(pubAfter.status).toBe(200);
    expect(pubAfter.data.announcement).toEqual({
      enabled: true,
      text: 'Free Accra delivery over ₵1,500',
      link: '/products?category=Wigs',
    });

    // Accepts valid https:// link and disabling keeps saved text
    const disabled = await put({
      announcement: { enabled: false, link: 'https://instagram.com/slaybyhumu' },
    });
    expect(disabled.status).toBe(200);
    expect(disabled.data.announcement).toEqual({
      enabled: false,
      text: 'Free Accra delivery over ₵1,500',
      link: 'https://instagram.com/slaybyhumu',
    });
  });
});

describe('free delivery threshold setting and server checkout enforcement', () => {
  const guest = { name: 'Ama', email: 'ama@example.com', phone: '0241234567' };

  it('validates freeDeliveryThreshold and waives delivery fee once items subtotal reaches it', async () => {
    const admin = await createUser({ role: 'admin', name: 'Humu Owner' });
    const put = (body: unknown) =>
      call(adminSettings.PUT, 'PUT', '/api/admin/settings', { token: admin.token, body });

    expect((await put({ freeDeliveryThreshold: -10 })).status).toBe(400);
    expect((await put({ freeDeliveryThreshold: '1000' })).status).toBe(400);

    const saved = await put({
      freeDeliveryThreshold: 1000,
      deliveryRegions: [{ region: 'Greater Accra', fee: 45 }],
    });
    expect(saved.status).toBe(200);
    expect(saved.data.freeDeliveryThreshold).toBe(1000);

    const pub = await call(publicSettings.GET, 'GET', '/api/settings');
    expect(pub.status).toBe(200);
    expect(pub.data.freeDeliveryThreshold).toBe(1000);

    // Order below threshold (₵500 < ₵1000) pays full ₵45 region delivery fee
    const below = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
      },
    });
    expect(below.status).toBe(201);
    expect(below.data.order).toMatchObject({ subtotal: 500, deliveryFee: 45, totalAmount: 545 });

    // Order meeting threshold (₵1000 >= ₵1000) automatically gets free delivery (₵0)
    const unlocked = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 2 }],
      },
    });
    expect(unlocked.status).toBe(201);
    expect(unlocked.data.order).toMatchObject({ subtotal: 1000, deliveryFee: 0, totalAmount: 1000 });
  });
});

describe('marketing pixels and analytics settings validation', () => {
  it('strictly validates Meta, TikTok, and GA4 IDs and exposes valid IDs publicly', async () => {
    const admin = await createUser({ role: 'admin', name: 'Humu Owner' });
    const put = (body: unknown) =>
      call(adminSettings.PUT, 'PUT', '/api/admin/settings', { token: admin.token, body });

    // Rejects script injection / invalid formats / unknown keys
    expect((await put({ analytics: {} })).status).toBe(400);
    expect((await put({ analytics: { bogus: '123' } })).status).toBe(400);
    expect((await put({ analytics: { metaPixelId: '<script>alert(1)</script>' } })).status).toBe(400);
    expect((await put({ analytics: { metaPixelId: 'abc123' } })).status).toBe(400);
    expect((await put({ analytics: { tiktokPixelId: 'bad-id!' } })).status).toBe(400);
    expect((await put({ analytics: { gaMeasurementId: 'UA-123456-1' } })).status).toBe(400);

    // Accepts valid IDs (normalizing TikTok & GA4 to uppercase)
    const saved = await put({
      analytics: {
        metaPixelId: '123456789012345',
        tiktokPixelId: 'c9abcd12345efgh678',
        gaMeasurementId: 'g-abc123def4',
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.data.analytics).toEqual({
      metaPixelId: '123456789012345',
      tiktokPixelId: 'C9ABCD12345EFGH678',
      gaMeasurementId: 'G-ABC123DEF4',
    });

    const pub = await call(publicSettings.GET, 'GET', '/api/settings');
    expect(pub.status).toBe(200);
    expect(pub.data.analytics).toEqual({
      metaPixelId: '123456789012345',
      tiktokPixelId: 'C9ABCD12345EFGH678',
      gaMeasurementId: 'G-ABC123DEF4',
    });

    // Clearing IDs disables them cleanly
    const cleared = await put({
      analytics: { metaPixelId: '', tiktokPixelId: '', gaMeasurementId: '' },
    });
    expect(cleared.status).toBe(200);
    expect(cleared.data.analytics).toEqual({
      metaPixelId: '',
      tiktokPixelId: '',
      gaMeasurementId: '',
    });
  });
});
