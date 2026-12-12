import { beforeEach, describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Order, Product, StoreSettings } from '@/src/server/models';
import { invalidateStoreSettingsCache } from '@/src/server/storeSettings';
import * as manualOrders from '@/app/api/admin/orders/manual/route';
import * as trackByToken from '@/app/api/orders/track/[token]/route';

beforeEach(async () => {
  await Order.deleteMany({});
  await Product.deleteMany({});
  await StoreSettings.collection.deleteMany({});
  await invalidateStoreSettingsCache();
  await StoreSettings.create({
    deliveryRegions: [
      { region: 'Greater Accra', fee: 35 },
      { region: 'Ashanti', fee: 60 },
    ],
    storeOpen: true,
  });
  await invalidateStoreSettingsCache();
});

describe('admin manual / WhatsApp / walk-in order creation', () => {
  it('enforces admin-only access', async () => {
    const customer = await createUser();
    expect((await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', { body: {} })).status).toBe(401);
    expect(
      (
        await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', {
          token: customer.token,
          body: {},
        })
      ).status,
    ).toBe(403);
  });

  it('records a paid WhatsApp delivery order, deducts stock, applies discount, and returns a working guest tracking link', async () => {
    const admin = await createUser({ role: 'admin' });
    const wig = await Product.create({
      name: 'Burmese Curly 24"',
      description: 'Raw curly',
      price: 900,
      category: 'Curly',
      stock: 5,
    });

    const res = await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', {
      token: admin.token,
      body: {
        items: [{ product: wig._id.toString(), quantity: 2 }],
        customer: { name: 'Efua Boateng', phone: '0241234567' },
        fulfillmentType: 'delivery',
        shippingAddress: { region: 'Greater Accra', city: 'Accra', address: 'East Legon, American House' },
        paymentMethod: 'Mobile Money',
        paymentStatus: 'paid',
        discountAmount: 100,
        adminNotes: 'Paid via MTN MoMo ref 88421',
      },
    });

    expect(res.status).toBe(201);
    expect(res.data.order).toMatchObject({
      subtotal: 1800,
      deliveryFee: 35,
      discountAmount: 100,
      totalAmount: 1735,
      paymentStatus: 'paid',
      paymentMethod: 'Mobile Money',
      status: 'processing',
      adminNotes: 'Paid via MTN MoMo ref 88421',
      isGuest: true,
    });
    expect(res.data.order.orderNumber).toMatch(/^SBH-/);
    expect(res.data.trackingPath).toMatch(/^\/track-order\/[a-f0-9]{64}$/i);

    // Stock deducted atomically from 5 -> 3
    const updatedWig = await Product.findById(wig._id).lean();
    expect(updatedWig?.stock).toBe(3);

    // Tracking token works on the public tracking endpoint
    const token = res.data.trackingPath.replace('/track-order/', '');
    const tracked = await call(trackByToken.GET, 'GET', `/api/orders/track/${token}`, { params: { token } });
    expect(tracked.status).toBe(200);
    expect(tracked.data).toMatchObject({
      orderNumber: res.data.order.orderNumber,
      paymentStatus: 'paid',
      totalAmount: 1735,
      discountAmount: 100,
    });
  });

  it('records a paid walk-in pickup order, links to existing account by email, and leaves unpaid orders without stock deduction', async () => {
    const admin = await createUser({ role: 'admin' });
    const existingCustomer = await createUser({ name: 'Ama Mensah' });
    const bob = await Product.create({
      name: 'Bone Straight Bob',
      description: 'Sleek bob',
      price: 550,
      category: 'Straight',
      stock: 4,
    });

    // Walk-in paid pickup linked to existing customer
    const pickup = await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', {
      token: admin.token,
      body: {
        items: [{ product: bob._id.toString(), quantity: 1 }],
        customer: { name: 'Ama Mensah', phone: '0551234567', email: existingCustomer.user.email },
        fulfillmentType: 'pickup',
        paymentMethod: 'Cash',
        paymentStatus: 'paid',
        sendReceiptEmail: false,
      },
    });
    expect(pickup.status).toBe(201);
    expect(pickup.data.order).toMatchObject({
      deliveryFee: 0,
      totalAmount: 550,
      status: 'picked_up',
      paymentStatus: 'paid',
      isGuest: false,
    });
    expect(String(pickup.data.order.user._id)).toBe(existingCustomer.id);
    expect((await Product.findById(bob._id).lean())?.stock).toBe(3);

    // Unpaid manual order does NOT deduct stock yet
    const unpaid = await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', {
      token: admin.token,
      body: {
        items: [{ product: bob._id.toString(), quantity: 1 }],
        customer: { name: 'Pending Buyer', phone: '0201234567' },
        fulfillmentType: 'pickup',
        paymentStatus: 'unpaid',
      },
    });
    expect(unpaid.status).toBe(201);
    expect(unpaid.data.order).toMatchObject({ paymentStatus: 'unpaid', status: 'pending' });
    expect((await Product.findById(bob._id).lean())?.stock).toBe(3);

    // Rejects quantity exceeding stock
    const tooMany = await call(manualOrders.POST, 'POST', '/api/admin/orders/manual', {
      token: admin.token,
      body: {
        items: [{ product: bob._id.toString(), quantity: 10 }],
        customer: { name: 'Too Many', phone: '0201234567' },
        fulfillmentType: 'pickup',
        paymentStatus: 'paid',
      },
    });
    expect(tooMany.status).toBe(400);
  });
});
