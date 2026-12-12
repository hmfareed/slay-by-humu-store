import { beforeEach, describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Order, Product } from '@/src/server/models';
import * as adminStats from '@/app/api/admin/stats/route';

beforeEach(async () => {
  await Order.deleteMany({});
  await Product.deleteMany({});
});

describe('admin stats best-sellers and top regions insights', () => {
  it('blocks non-admin access', async () => {
    const customer = await createUser();
    expect((await call(adminStats.GET, 'GET', '/api/admin/stats')).status).toBe(401);
    expect((await call(adminStats.GET, 'GET', '/api/admin/stats', { token: customer.token })).status).toBe(403);
  });

  it('aggregates topProducts, topRegions, and averageOrderValue strictly from paid non-cancelled orders', async () => {
    const admin = await createUser({ role: 'admin' });
    const buyer = await createUser();

    const curly = await Product.create({
      name: 'Burmese Curly 24"',
      description: 'Curly unit',
      price: 900,
      category: 'Curly',
      stock: 2,
      images: ['https://res.cloudinary.com/test/image/upload/v1/products/curly.jpg'],
    });
    const bob = await Product.create({
      name: 'Bone Straight Bob',
      description: 'Bob unit',
      price: 500,
      category: 'Straight',
      stock: 8,
    });

    const baseAddr = (region: string) => ({
      address: '12 High St',
      city: region === 'Ashanti' ? 'Kumasi' : 'Accra',
      region,
      country: 'Ghana',
    });

    // 2 paid orders in Greater Accra (curly x2 = 1800, bob x1 = 500)
    await Order.create({
      user: buyer.id,
      items: [{ product: curly._id, quantity: 2, price: 900 }],
      totalAmount: 1800,
      status: 'delivered',
      paymentStatus: 'paid',
      shippingAddress: baseAddr('Greater Accra'),
      isGuest: false,
    });
    await Order.create({
      user: buyer.id,
      items: [{ product: bob._id, quantity: 1, price: 500 }],
      totalAmount: 500,
      status: 'processing',
      paymentStatus: 'paid',
      shippingAddress: baseAddr('Greater Accra'),
      isGuest: false,
    });

    // 1 paid order in Ashanti (bob x1 = 500)
    await Order.create({
      user: buyer.id,
      items: [{ product: bob._id, quantity: 1, price: 500 }],
      totalAmount: 500,
      status: 'shipped',
      paymentStatus: 'paid',
      shippingAddress: baseAddr('Ashanti'),
      isGuest: false,
    });

    // Unpaid and cancelled orders must NOT appear in best-sellers or region revenue
    await Order.create({
      user: buyer.id,
      items: [{ product: bob._id, quantity: 5, price: 500 }],
      totalAmount: 2500,
      status: 'pending',
      paymentStatus: 'unpaid',
      shippingAddress: baseAddr('Volta'),
      isGuest: false,
    });
    await Order.create({
      user: buyer.id,
      items: [{ product: curly._id, quantity: 3, price: 900 }],
      totalAmount: 2700,
      status: 'cancelled',
      paymentStatus: 'paid',
      shippingAddress: baseAddr('Volta'),
      isGuest: false,
    });

    const res = await call(adminStats.GET, 'GET', '/api/admin/stats?range=all', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(res.data.data).toMatchObject({
      totalRevenue: 2800,
      paidOrders: 3,
      averageOrderValue: 933.33,
    });

    expect(res.data.data.topProducts).toHaveLength(2);
    expect(res.data.data.topProducts[0]).toMatchObject({
      productId: curly._id.toString(),
      name: 'Burmese Curly 24"',
      unitsSold: 2,
      revenue: 1800,
      stock: 2,
    });
    expect(res.data.data.topProducts[1]).toMatchObject({
      productId: bob._id.toString(),
      name: 'Bone Straight Bob',
      unitsSold: 2,
      revenue: 1000,
    });

    expect(res.data.data.topRegions).toEqual([
      { region: 'Greater Accra', orders: 2, revenue: 2300 },
      { region: 'Ashanti', orders: 1, revenue: 500 },
    ]);
  });
});
