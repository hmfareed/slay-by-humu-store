import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Notification, Order, Product } from '@/src/server/models';
import * as notifications from '@/app/api/notifications/route';
import * as poll from '@/app/api/notifications/poll/route';
import * as markRead from '@/app/api/notifications/[id]/read/route';
import * as messages from '@/app/api/admin/messages/route';
import * as stats from '@/app/api/admin/stats/route';
import * as settings from '@/app/api/admin/settings/route';
import * as orderStatus from '@/app/api/orders/[id]/status/route';
import * as health from '@/app/api/health/route';

describe('notification polling', () => {
  it('first poll returns only the server time', async () => {
    const { token } = await createUser();
    const res = await call(poll.GET, 'GET', '/api/notifications/poll', { token });
    expect(res.status).toBe(200);
    expect(res.data.notifications).toEqual([]);
    expect(new Date(res.data.serverTime).getTime()).not.toBeNaN();
  });

  it('returns notifications created since the last poll, for this user only', async () => {
    const customer = await createUser();
    const other = await createUser();
    const admin = await createUser({ role: 'admin' });
    const first = await call(poll.GET, 'GET', '/api/notifications/poll', { token: customer.token });

    // An admin status change notifies the order's owner
    const product = await Product.create({ name: 'Bob', description: 'x', price: 300, category: 'Wigs' });
    const order = await Order.create({
      user: customer.id,
      items: [{ product: product._id, quantity: 1, price: 300 }],
      totalAmount: 300,
      shippingAddress: { address: 'a', city: 'b', country: 'c', postalCode: 'd' },
    });
    await call(orderStatus.PUT, 'PUT', 'x', { token: admin.token, body: { status: 'shipped' }, params: { id: order._id.toString() } });

    const since = encodeURIComponent(first.data.serverTime);
    const mine = await call(poll.GET, 'GET', `/api/notifications/poll?since=${since}`, { token: customer.token });
    expect(mine.data.notifications).toHaveLength(1);
    expect(mine.data.notifications[0]).toMatchObject({ title: 'Order Shipped', type: 'order', isRead: false });
    expect(mine.data.notifications[0].message).toContain('Bob');

    const theirs = await call(poll.GET, 'GET', `/api/notifications/poll?since=${since}`, { token: other.token });
    expect(theirs.data.notifications).toHaveLength(0);
  });

  it('skips notifications older than the poll window', async () => {
    const { token, id } = await createUser();
    await Notification.create({ user: id, title: 'Recent', message: 'm' });
    await Notification.collection.insertOne({
      user: new Types.ObjectId(id),
      title: 'Old',
      message: 'm',
      isRead: false,
      type: 'system',
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
    });
    const since = encodeURIComponent(new Date(Date.now() - 10 * 60 * 1000).toISOString());
    const res = await call(poll.GET, 'GET', `/api/notifications/poll?since=${since}`, { token });
    expect(res.data.notifications.map((n: { title: string }) => n.title)).toEqual(['Recent']);
  });
});

describe('notifications', () => {
  it('lists and marks as read, only for the owner', async () => {
    const me = await createUser();
    const other = await createUser();
    const n = await Notification.create({ user: me.id, title: 'Hi', message: 'Hello' });
    const id = n._id.toString();

    expect((await call(notifications.GET, 'GET', '/api/notifications', { token: me.token })).data).toHaveLength(1);
    expect((await call(markRead.PUT, 'PUT', 'x', { token: other.token, params: { id } })).status).toBe(401);
    expect((await call(markRead.PUT, 'PUT', 'x', { token: me.token, params: { id } })).data.isRead).toBe(true);
  });

  it('marks all of the current user’s notifications as read without affecting others', async () => {
    const me = await createUser();
    const other = await createUser();
    await Notification.create([
      { user: me.id, title: 'One', message: 'First' },
      { user: me.id, title: 'Two', message: 'Second' },
      { user: other.id, title: 'Theirs', message: 'Untouched' },
    ]);

    const res = await call(notifications.PUT, 'PUT', '/api/notifications', { token: me.token });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ success: true, modifiedCount: 2 });

    const mine = (await call(notifications.GET, 'GET', '/api/notifications', { token: me.token })).data;
    expect(mine.every((n: { isRead: boolean }) => n.isRead)).toBe(true);

    const theirs = (await call(notifications.GET, 'GET', '/api/notifications', { token: other.token })).data;
    expect(theirs[0].isRead).toBe(false);
  });

  it('admins message one customer or all customers', async () => {
    const admin = await createUser({ role: 'admin' });
    const a = await createUser();
    const b = await createUser();
    const send = (body: unknown) => call(messages.POST, 'POST', '/api/admin/messages', { token: admin.token, body });

    expect((await call(messages.POST, 'POST', '/api/admin/messages', { token: a.token, body: { title: 't', message: 'm' } })).status).toBe(403);
    expect((await send({ title: '' })).status).toBe(400);
    expect((await send({ title: 'Just you', message: 'Hi', targetUserId: a.id })).status).toBe(200);
    expect((await send({ title: 'Sale', message: 'Big sale', targetUserId: 'all' })).status).toBe(200);

    const titles = async (token: string) =>
      (await call(notifications.GET, 'GET', '/api/notifications', { token })).data.map((n: { title: string }) => n.title);
    expect((await titles(a.token)).sort()).toEqual(['Just you', 'Sale']);
    expect(await titles(b.token)).toEqual(['Sale']);
  });
});

describe('admin dashboard', () => {
  it('counts revenue only from paid, non-cancelled orders', async () => {
    // Count only this test's data
    await Promise.all([Order.deleteMany({}), Product.deleteMany({})]);
    const admin = await createUser({ role: 'admin' });
    const product = await Product.create({ name: 'P', description: 'x', price: 100, category: 'Wigs', stock: 3 });
    const base = {
      items: [{ product: product._id, quantity: 1, price: 100 }],
      shippingAddress: { address: 'a', city: 'b', country: 'c', postalCode: 'd' },
      guest: { email: 'g@example.com' },
    };
    await Order.create([
      { ...base, totalAmount: 100, paymentStatus: 'paid', stockShortfall: true },
      { ...base, totalAmount: 200, paymentStatus: 'paid', status: 'cancelled', stockShortfall: true },
      { ...base, totalAmount: 400, paymentStatus: 'refunded' },
      { ...base, totalAmount: 800 },
    ]);

    const res = await call(stats.GET, 'GET', '/api/admin/stats?range=1m', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data.data).toMatchObject({ totalRevenue: 100, totalOrders: 4, lowStockCount: 1, stockShortfallCount: 1 });
    expect(res.data.data.salesTrend[0]).toMatchObject({ revenue: 100, orders: 4 });
    expect(res.data.data.recentActivity).toHaveLength(4);

    const allTime = await call(stats.GET, 'GET', '/api/admin/stats?range=all', { token: admin.token });
    expect(allTime.status).toBe(200);
    expect(allTime.data.data).toMatchObject({ totalRevenue: 100, totalOrders: 4 });
  });

  it('creates default settings and saves changes', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    expect((await call(settings.GET, 'GET', '/api/admin/settings', { token: customer.token })).status).toBe(403);

    const defaults = await call(settings.GET, 'GET', '/api/admin/settings', { token: admin.token });
    expect(defaults.data).toMatchObject({
      storeName: 'Slay by Humu',
      storeOpen: true,
      paystackStatus: { connected: true, mode: 'test' },
    });

    const saved = await call(settings.PUT, 'PUT', '/api/admin/settings', {
      token: admin.token,
      body: {
        deliveryRegions: [{ region: 'Greater Accra', fee: 25 }],
        notifications: { newOrder: false, statusUpdate: true },
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({
      deliveryRegions: [{ region: 'Greater Accra', fee: 25 }],
      notifications: { newOrder: false, statusUpdate: true },
    });
  });
});

describe('health', () => {
  it('responds without a database call', async () => {
    const res = await call(health.GET, 'GET', '/api/health');
    expect(res.data.status).toBe('ok');
  });
});
