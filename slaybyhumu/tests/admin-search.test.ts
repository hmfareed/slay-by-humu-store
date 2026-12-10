import { describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Order, Product, Review, User } from '@/src/server/models';
import * as adminSearch from '@/app/api/admin/search/route';

describe('admin search', () => {
  it('requires an authenticated admin', async () => {
    const customer = await createUser({ role: 'user' });

    const unauth = await call(adminSearch.GET, 'GET', '/api/admin/search?q=wig');
    expect(unauth.status).toBe(401);

    const forbidden = await call(adminSearch.GET, 'GET', '/api/admin/search?q=wig', {
      token: customer.token,
    });
    expect(forbidden.status).toBe(403);
  });

  it('returns empty groups for an empty query', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await call(adminSearch.GET, 'GET', '/api/admin/search?q=%20%20', {
      token: admin.token,
    });

    expect(res.status).toBe(200);
    expect(res.data).toEqual({
      query: '',
      products: [],
      orders: [],
      customers: [],
      reviews: [],
    });
  });

  it('finds matching products, orders, customers, and reviews without exposing secrets', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await User.create({
      name: 'Ama Mensah',
      email: 'ama.mensah@example.com',
      phone: '0241234567',
      password: 'hashed-secret-password',
      role: 'user',
    });

    const product = await Product.create({
      name: 'Burmese Curly 30"',
      description: 'Raw unprocessed curls with HD lace',
      price: 1800,
      salePrice: 1500,
      category: 'Curly',
      stock: 8,
      images: ['https://res.cloudinary.com/test/image/upload/v1/burmese.jpg'],
    });

    const order = await Order.create({
      user: customer._id,
      orderNumber: 'SBH-998877',
      items: [{ product: product._id, quantity: 2, price: 1500 }],
      totalAmount: 3000,
      status: 'processing',
      paymentStatus: 'paid',
      shippingAddress: { address: 'East Legon', city: 'Accra', country: 'Ghana' },
      contact: { name: 'Ama Mensah', email: 'ama.mensah@example.com', phone: '0241234567' },
      accessTokenHash: 'secret-token-hash',
    });

    await Review.create({
      product: product._id,
      user: customer._id,
      rating: 5,
      comment: 'Loved these Burmese curls so much!',
    });

    // Search by product term -> matches product & review
    const byProduct = await call(adminSearch.GET, 'GET', '/api/admin/search?q=Burmese', {
      token: admin.token,
    });
    expect(byProduct.status).toBe(200);
    expect(byProduct.data.products).toHaveLength(1);
    expect(byProduct.data.products[0]).toMatchObject({
      _id: product._id.toString(),
      name: 'Burmese Curly 30"',
      category: 'Curly',
      price: 1800,
      salePrice: 1500,
    });
    expect(byProduct.data.reviews).toHaveLength(1);
    expect(byProduct.data.reviews[0]).toMatchObject({
      rating: 5,
      productName: 'Burmese Curly 30"',
      userName: 'Ama Mensah',
    });

    // Search by customer name -> matches customer, their order, and their review
    const byCustomer = await call(adminSearch.GET, 'GET', '/api/admin/search?q=Ama%20Mensah', {
      token: admin.token,
    });
    expect(byCustomer.status).toBe(200);
    expect(byCustomer.data.customers).toHaveLength(1);
    expect(byCustomer.data.customers[0]).toMatchObject({
      _id: customer._id.toString(),
      name: 'Ama Mensah',
      email: 'ama.mensah@example.com',
      phone: '0241234567',
    });
    expect(byCustomer.data.customers[0]).not.toHaveProperty('password');

    expect(byCustomer.data.orders).toHaveLength(1);
    expect(byCustomer.data.orders[0]).toMatchObject({
      _id: order._id.toString(),
      orderNumber: 'SBH-998877',
      customerName: 'Ama Mensah',
      totalAmount: 3000,
      itemCount: 2,
    });
    expect(byCustomer.data.orders[0]).not.toHaveProperty('accessTokenHash');

    // Search by order number with leading #
    const byOrderNum = await call(adminSearch.GET, 'GET', '/api/admin/search?q=%23SBH-998877', {
      token: admin.token,
    });
    expect(byOrderNum.status).toBe(200);
    expect(byOrderNum.data.orders.map((o: { _id: string }) => o._id)).toEqual([order._id.toString()]);

    // Search by 8-char dashboard short ID prefix with leading #
    const shortPrefix = order._id.toString().slice(0, 8);
    const byShortId = await call(
      adminSearch.GET,
      'GET',
      `/api/admin/search?q=${encodeURIComponent(`#${shortPrefix}`)}`,
      { token: admin.token },
    );
    expect(byShortId.status).toBe(200);
    expect(byShortId.data.orders.map((o: { _id: string }) => o._id)).toContain(order._id.toString());
  });

  it('safely handles regex metacharacters, lone hash, and limit clamping', async () => {
    const admin = await createUser({ role: 'admin' });
    await Product.create([
      { name: 'Alpha (Special) Wig', description: 'd', price: 100, category: 'Straight' },
      { name: 'Beta Wig', description: 'd', price: 200, category: 'Straight' },
      { name: 'Gamma Wig', description: 'd', price: 300, category: 'Straight' },
    ]);

    const special = await call(
      adminSearch.GET,
      'GET',
      `/api/admin/search?q=${encodeURIComponent('(Special)')}`,
      { token: admin.token },
    );
    expect(special.status).toBe(200);
    expect(special.data.products).toHaveLength(1);
    expect(special.data.products[0].name).toBe('Alpha (Special) Wig');

    const loneHash = await call(adminSearch.GET, 'GET', '/api/admin/search?q=%23', {
      token: admin.token,
    });
    expect(loneHash.status).toBe(200);
    expect(loneHash.data.orders).toEqual([]);

    const limited = await call(adminSearch.GET, 'GET', '/api/admin/search?q=Wig&limit=2', {
      token: admin.token,
    });
    expect(limited.status).toBe(200);
    expect(limited.data.products).toHaveLength(2);
  });
});
