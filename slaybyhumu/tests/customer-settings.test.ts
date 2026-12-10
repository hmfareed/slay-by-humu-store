import { describe, expect, it, vi } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import {
  Address,
  Cart,
  Notification,
  Order,
  Product,
  Review,
  User,
  Wishlist,
} from '@/src/server/models';
import * as register from '@/app/api/users/register/route';
import * as me from '@/app/api/users/me/route';
import * as avatar from '@/app/api/users/me/avatar/route';
import * as orderStatus from '@/app/api/orders/[id]/status/route';
import * as messages from '@/app/api/admin/messages/route';
import * as passwordReset from '@/app/api/users/[id]/password-reset/route';

const deleteImages = vi.fn(async (urls: unknown[]) => urls.length);
vi.mock('@/src/server/cloudinary', () => ({
  uploadImage: vi.fn(async () => 'https://res.cloudinary.com/test/image/upload/v1/slaybyhumu_avatars/new.jpg'),
  uploadImages: vi.fn(async () => []),
  deleteImages: (urls: unknown[]) => deleteImages(urls),
}));

let counter = 0;
async function registerCustomer(overrides: { name?: string; password?: string } = {}) {
  counter += 1;
  const email = `cust-settings-${counter}@example.com`;
  const password = overrides.password ?? 'password123';
  const res = await call(register.POST, 'POST', '/api/users/register', {
    body: { name: overrides.name ?? `Customer ${counter}`, email, password },
  });
  return {
    id: res.data._id as string,
    email,
    password,
    token: sessionCookie(res)!.value,
  };
}

describe('customer profile validation and preferences', () => {
  it('rejects unknown fields and invalid profile or notification inputs', async () => {
    const customer = await registerCustomer();
    const put = (body: unknown) => call(me.PUT, 'PUT', '/api/users/me', { token: customer.token, body });

    expect((await put({})).status).toBe(400);
    expect((await put({ role: 'admin' })).status).toBe(400);
    expect((await put({ isActive: false })).status).toBe(400);
    expect((await put({ name: '   ' })).status).toBe(400);
    expect((await put({ phone: '123' })).status).toBe(400);
    expect((await put({ notificationPreferences: {} })).status).toBe(400);
    expect((await put({ notificationPreferences: { sms: true } })).status).toBe(400);
    expect((await put({ notificationPreferences: { orderUpdates: 'yes' } })).status).toBe(400);

    // Valid name + phone update works without currentPassword
    const ok = await put({ name: 'Ama Serwaa', phone: '024 555 1234' });
    expect(ok.status).toBe(200);
    expect(ok.data).toMatchObject({
      name: 'Ama Serwaa',
      phone: '024 555 1234',
      notificationPreferences: { orderUpdates: true, promotions: true },
    });
  });

  it('removes a profile avatar and cleans up the Cloudinary image', async () => {
    const customer = await registerCustomer();
    const oldUrl = 'https://res.cloudinary.com/test/image/upload/v1/slaybyhumu_avatars/old.jpg';
    await User.updateOne({ _id: customer.id }, { avatar: oldUrl });

    const res = await call(avatar.DELETE, 'DELETE', '/api/users/me/avatar', { token: customer.token });
    expect(res.status).toBe(200);
    expect(res.data.avatar).toBe('');
    expect((await User.findById(customer.id).lean())?.avatar).toBe('');
    expect(deleteImages).toHaveBeenCalledWith([oldUrl]);
  });
});

describe('customer notification preferences control in-app notifications', () => {
  it('skips order-update notifications when orderUpdates is false and delivers them when true', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await registerCustomer();
    const product = await Product.create({ name: 'Silky Bob', description: 'x', price: 300, category: 'Wigs', stock: 10 });
    const order = await Order.create({
      user: customer.id,
      items: [{ product: product._id, quantity: 1, price: 300 }],
      totalAmount: 300,
      shippingAddress: { address: '1 Main St', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
    });

    // Turn off orderUpdates
    const offRes = await call(me.PUT, 'PUT', '/api/users/me', {
      token: customer.token,
      body: { notificationPreferences: { orderUpdates: false } },
    });
    expect(offRes.status).toBe(200);
    expect(offRes.data.notificationPreferences).toEqual({ orderUpdates: false, promotions: true });

    await call(orderStatus.PUT, 'PUT', 'x', {
      token: admin.token,
      params: { id: order._id.toString() },
      body: { status: 'shipped' },
    });
    expect(await Notification.countDocuments({ user: customer.id, type: 'order' })).toBe(0);

    // Turn orderUpdates back on
    await call(me.PUT, 'PUT', '/api/users/me', {
      token: customer.token,
      body: { notificationPreferences: { orderUpdates: true } },
    });

    await call(orderStatus.PUT, 'PUT', 'x', {
      token: admin.token,
      params: { id: order._id.toString() },
      body: { status: 'delivered' },
    });
    expect(await Notification.countDocuments({ user: customer.id, type: 'order', title: 'Order Delivered' })).toBe(1);
  });

  it('honors promotions preference for both direct and broadcast store messages, while still delivering account alerts', async () => {
    const admin = await createUser({ role: 'admin' });
    const optedOut = await registerCustomer();
    const optedIn = await registerCustomer();

    await call(me.PUT, 'PUT', '/api/users/me', {
      token: optedOut.token,
      body: { notificationPreferences: { orderUpdates: false, promotions: false } },
    });

    // Direct message to opted-out customer is skipped
    await call(messages.POST, 'POST', '/api/admin/messages', {
      token: admin.token,
      body: { title: 'Direct Promo', message: '10% off', targetUserId: optedOut.id },
    });
    expect(await Notification.countDocuments({ user: optedOut.id, type: 'system' })).toBe(0);

    // Broadcast message skips opted-out customer, delivers to opted-in customer
    await call(messages.POST, 'POST', '/api/admin/messages', {
      token: admin.token,
      body: { title: 'Flash Sale', message: 'Weekend drop', targetUserId: 'all' },
    });
    expect(await Notification.countDocuments({ user: optedOut.id, title: 'Flash Sale' })).toBe(0);
    expect(await Notification.countDocuments({ user: optedIn.id, title: 'Flash Sale' })).toBe(1);

    // Account security alerts (password reset) are ALWAYS delivered
    await call(passwordReset.POST, 'POST', 'x', { token: admin.token, params: { id: optedOut.id } });
    expect(await Notification.countDocuments({ user: optedOut.id, type: 'account' })).toBe(1);
  });
});

describe('self-service account deletion (DELETE /api/users/me)', () => {
  it('requires authentication, exact DELETE confirmation, and valid current password, and refuses admins', async () => {
    expect((await call(me.DELETE, 'DELETE', '/api/users/me', { body: { confirmation: 'DELETE', currentPassword: 'x' } })).status).toBe(401);

    const customer = await registerCustomer();
    const del = (body: unknown) => call(me.DELETE, 'DELETE', '/api/users/me', { token: customer.token, body });

    expect((await del({ confirmation: 'delete', currentPassword: customer.password })).status).toBe(400);
    expect((await del({ confirmation: 'DELETE', currentPassword: '' })).status).toBe(400);
    expect((await del({ confirmation: 'DELETE', currentPassword: 'wrong-password' })).status).toBe(400);

    // Account still exists after failed attempts
    expect(await User.exists({ _id: customer.id })).not.toBeNull();

    // Admin accounts cannot self-delete via customer endpoint
    const adminReg = await registerCustomer();
    await User.updateOne({ _id: adminReg.id }, { role: 'admin' });
    const adminDel = await call(me.DELETE, 'DELETE', '/api/users/me', {
      token: adminReg.token,
      body: { confirmation: 'DELETE', currentPassword: adminReg.password },
    });
    expect(adminDel.status).toBe(400);
    expect(await User.exists({ _id: adminReg.id })).not.toBeNull();
  });

  it('deletes the customer account and linked data, keeps orders, and clears the session cookie', async () => {
    const customer = await registerCustomer({ name: 'Abena K.' });
    const product = await Product.create({ name: 'Curly Bundle', description: 'x', price: 250, category: 'Bundles', stock: 5 });

    await User.updateOne(
      { _id: customer.id },
      { avatar: 'https://res.cloudinary.com/test/image/upload/v1/slaybyhumu_avatars/abena.jpg' },
    );
    await Address.create({ user: customer.id, name: 'Abena', phone: '0241234567', region: 'Greater Accra', city: 'Accra', street: '5 Ring Rd' });
    await Cart.create({ user: customer.id, items: [{ product: product._id, quantity: 1 }] });
    await Wishlist.create({ user: customer.id, items: [{ product: product._id }] });
    await Notification.create({ user: customer.id, title: 'Welcome', message: 'Hello' });
    await Review.create({ product: product._id, user: customer.id, rating: 2, comment: 'Okay' });
    const order = await Order.create({
      user: customer.id,
      items: [{ product: product._id, quantity: 1, price: 250 }],
      totalAmount: 250,
      shippingAddress: { address: '5 Ring Rd', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
      contact: { name: 'Abena K.', phone: '0241234567' },
    });

    const res = await call(me.DELETE, 'DELETE', '/api/users/me', {
      token: customer.token,
      body: { confirmation: 'DELETE', currentPassword: customer.password },
    });
    expect(res.status).toBe(200);
    expect(sessionCookie(res)?.attributes['max-age']).toBe('0');

    // Account and personal records are gone
    expect(await User.exists({ _id: customer.id })).toBeNull();
    expect(await Address.countDocuments({ user: customer.id })).toBe(0);
    expect(await Cart.countDocuments({ user: customer.id })).toBe(0);
    expect(await Wishlist.countDocuments({ user: customer.id })).toBe(0);
    expect(await Notification.countDocuments({ user: customer.id })).toBe(0);
    expect(await Review.countDocuments({ user: customer.id })).toBe(0);

    // Past order is preserved for store accounting/legal records
    const keptOrder = await Order.findById(order._id).lean();
    expect(keptOrder?.contact?.name).toBe('Abena K.');

    // Old token immediately stops working
    expect((await call(me.GET, 'GET', '/api/users/me', { token: customer.token })).status).toBe(401);
  });

  it('rate-limits repeated deletion attempts from one IP', async () => {
    const customer = await registerCustomer();
    let lastStatus = 0;
    for (let i = 0; i < 6; i++) {
      lastStatus = (
        await call(me.DELETE, 'DELETE', '/api/users/me', {
          token: customer.token,
          body: { confirmation: 'DELETE', currentPassword: 'wrong' },
          ip: '198.51.100.77',
        })
      ).status;
    }
    expect(lastStatus).toBe(429);
  });
});
