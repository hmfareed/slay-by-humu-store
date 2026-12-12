import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Coupon, Order, Product, StoreSettings } from '@/src/server/models';
import { invalidateStoreSettingsCache } from '@/src/server/storeSettings';
import { computeCouponDiscount } from '@/src/lib/coupons';
import * as adminCoupons from '@/app/api/admin/coupons/route';
import * as adminCouponById from '@/app/api/admin/coupons/[id]/route';
import * as validateCoupon from '@/app/api/coupons/validate/route';
import * as orders from '@/app/api/orders/route';
import * as initialize from '@/app/api/payments/initialize/route';
import * as trackOrder from '@/app/api/orders/track/[token]/route';

let wigId: string;

beforeAll(async () => {
  const wig = await Product.create({
    name: 'Luxury HD Lace Wig',
    description: 'Raw straight unit',
    price: 500,
    category: 'Wigs',
    stock: 100,
  });
  wigId = wig._id.toString();
});

beforeEach(async () => {
  await Coupon.deleteMany({});
  await Order.deleteMany({});
  await StoreSettings.collection.deleteMany({});
  await invalidateStoreSettingsCache();
  await StoreSettings.create({
    deliveryRegions: [
      { region: 'Greater Accra', fee: 40 },
      { region: 'Ashanti', fee: 60 },
    ],
    storeOpen: true,
  });
  await invalidateStoreSettingsCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('coupon math helpers', () => {
  it('computes percentage (with cap), fixed, and free delivery discounts safely', () => {
    expect(computeCouponDiscount({ type: 'percentage', value: 10 }, 500, 40)).toBe(50);
    expect(computeCouponDiscount({ type: 'percentage', value: 25, maxDiscount: 80 }, 500, 40)).toBe(80);
    expect(computeCouponDiscount({ type: 'fixed', value: 75 }, 500, 40)).toBe(75);
    expect(computeCouponDiscount({ type: 'fixed', value: 999 }, 500, 0)).toBe(499); // leaves ₵1 for Paystack
    expect(computeCouponDiscount({ type: 'free_delivery', value: 0 }, 500, 40)).toBe(40);
  });
});

describe('admin coupons CRUD and authorization', () => {
  it('blocks unauthenticated and non-admin callers', async () => {
    const customer = await createUser();
    expect((await call(adminCoupons.GET, 'GET', '/api/admin/coupons')).status).toBe(401);
    expect((await call(adminCoupons.GET, 'GET', '/api/admin/coupons', { token: customer.token })).status).toBe(403);
    expect(
      (
        await call(adminCoupons.POST, 'POST', '/api/admin/coupons', {
          token: customer.token,
          body: { code: 'SLAY10', type: 'percentage', value: 10 },
        })
      ).status,
    ).toBe(403);
  });

  it('creates, prevents duplicates, updates, toggles, and deletes promo codes', async () => {
    const admin = await createUser({ role: 'admin' });

    // Rejects invalid codes / values
    expect(
      (
        await call(adminCoupons.POST, 'POST', '/api/admin/coupons', {
          token: admin.token,
          body: { code: 'A', type: 'percentage', value: 10 },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(adminCoupons.POST, 'POST', '/api/admin/coupons', {
          token: admin.token,
          body: { code: 'TOO_HIGH', type: 'percentage', value: 100 },
        })
      ).status,
    ).toBe(400);

    // Creates normalized uppercase code
    const created = await call(adminCoupons.POST, 'POST', '/api/admin/coupons', {
      token: admin.token,
      body: {
        code: ' slay10 ',
        type: 'percentage',
        value: 10,
        minOrderAmount: 200,
        maxDiscount: 100,
        maxUses: 50,
        description: 'Influencer: Ama K',
      },
    });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({
      code: 'SLAY10',
      type: 'percentage',
      value: 10,
      minOrderAmount: 200,
      maxDiscount: 100,
      maxUses: 50,
      usedCount: 0,
      isActive: true,
    });

    // Rejects duplicate code
    const dup = await call(adminCoupons.POST, 'POST', '/api/admin/coupons', {
      token: admin.token,
      body: { code: 'SLAY10', type: 'fixed', value: 20 },
    });
    expect(dup.status).toBe(409);

    const id = created.data._id;

    // Quick toggle via PATCH
    const paused = await call(adminCouponById.PATCH, 'PATCH', `/api/admin/coupons/${id}`, {
      token: admin.token,
      params: { id },
      body: { isActive: false },
    });
    expect(paused.status).toBe(200);
    expect(paused.data.isActive).toBe(false);

    // Edit via PUT
    const updated = await call(adminCouponById.PUT, 'PUT', `/api/admin/coupons/${id}`, {
      token: admin.token,
      params: { id },
      body: {
        code: 'SLAY15',
        type: 'percentage',
        value: 15,
        isActive: true,
        description: 'Updated influencer code',
      },
    });
    expect(updated.status).toBe(200);
    expect(updated.data).toMatchObject({ code: 'SLAY15', value: 15, isActive: true });

    // Delete
    const deleted = await call(adminCouponById.DELETE, 'DELETE', `/api/admin/coupons/${id}`, {
      token: admin.token,
      params: { id },
    });
    expect(deleted.status).toBe(200);
    expect(await Coupon.exists({ _id: id })).toBeNull();
  });
});

describe('public validation, checkout redemption, usage limits, and revenue stats', () => {
  const guest = { name: 'Ama', email: 'ama@example.com', phone: '0241234567' };

  it('validates codes and rejects expired, inactive, under-minimum, and maxed-out codes', async () => {
    await Coupon.create({
      code: 'MIN600',
      type: 'fixed',
      value: 50,
      minOrderAmount: 600,
      isActive: true,
    });
    await Coupon.create({
      code: 'EXPIRED',
      type: 'percentage',
      value: 10,
      expiresAt: new Date(Date.now() - 60_000),
      isActive: true,
    });
    await Coupon.create({
      code: 'PAUSED',
      type: 'percentage',
      value: 10,
      isActive: false,
    });

    expect(
      (
        await call(validateCoupon.POST, 'POST', '/api/coupons/validate', {
          body: { code: 'MIN600', subtotal: 500, deliveryFee: 40 },
        })
      ).status,
    ).toBe(400);

    const ok = await call(validateCoupon.POST, 'POST', '/api/coupons/validate', {
      body: { code: 'min600', subtotal: 650, deliveryFee: 40 },
    });
    expect(ok.status).toBe(200);
    expect(ok.data).toMatchObject({ valid: true, code: 'MIN600', discountAmount: 50 });

    expect(
      (
        await call(validateCoupon.POST, 'POST', '/api/coupons/validate', {
          body: { code: 'EXPIRED', subtotal: 500, deliveryFee: 40 },
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await call(validateCoupon.POST, 'POST', '/api/coupons/validate', {
          body: { code: 'PAUSED', subtotal: 500, deliveryFee: 40 },
        })
      ).status,
    ).toBe(400);
  });

  it('applies promo discount on server at order creation, charges discounted Paystack total, enforces maxUses, and tracks paid revenue', async () => {
    const admin = await createUser({ role: 'admin' });
    await Coupon.create({
      code: 'VIP100',
      type: 'fixed',
      value: 100,
      maxUses: 1,
      isActive: true,
      description: 'Single-use VIP code',
    });

    // Place order with VIP100: subtotal 500 + delivery 40 - discount 100 = 440
    const placed = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
        couponCode: 'vip100',
      },
    });
    expect(placed.status).toBe(201);
    expect(placed.data.order).toMatchObject({
      subtotal: 500,
      deliveryFee: 40,
      discountAmount: 100,
      couponCode: 'VIP100',
      totalAmount: 440,
    });

    // Second order using the same single-use code is rejected
    const second = await call(orders.POST, 'POST', '/api/orders', {
      body: {
        contact: guest,
        shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra' },
        items: [{ product: wigId, quantity: 1 }],
        couponCode: 'VIP100',
      },
    });
    expect(second.status).toBe(400);

    // Paystack charges discounted total (440 / (1 - 0.0195))
    const fetchMock = vi.fn(async () =>
      Response.json({
        status: true,
        data: { authorization_url: 'https://checkout.paystack.com/vip', access_code: 'ac', reference: 'ref-vip' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const pay = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId: placed.data.order._id, guestToken: placed.data.guestToken },
    });
    expect(pay.status).toBe(200);
    const expectedCharged = parseFloat((440 / (1 - 0.0195)).toFixed(2));
    expect(pay.data.chargedAmount).toBe(expectedCharged);

    // Guest tracking view includes discountAmount and couponCode
    const tracked = await call(trackOrder.GET, 'GET', `/api/orders/track/${placed.data.guestToken}`, {
      params: { token: placed.data.guestToken },
    });
    expect(tracked.status).toBe(200);
    expect(tracked.data).toMatchObject({
      couponCode: 'VIP100',
      discountAmount: 100,
      totalAmount: 440,
    });

    // Mark paid and verify admin coupon list aggregates paidOrders and paidRevenue
    await Order.findByIdAndUpdate(placed.data.order._id, { paymentStatus: 'paid', status: 'processing' });
    const list = await call(adminCoupons.GET, 'GET', '/api/admin/coupons', { token: admin.token });
    expect(list.status).toBe(200);
    expect(list.data[0]).toMatchObject({
      code: 'VIP100',
      usedCount: 1,
      paidOrders: 1,
      paidRevenue: 440,
      totalDiscountGiven: 100,
    });
  });
});
