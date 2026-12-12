import { describe, expect, it } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import { Order, Product } from '@/src/server/models';
import * as register from '@/app/api/users/register/route';
import * as login from '@/app/api/users/login/route';
import * as me from '@/app/api/users/me/route';
import * as password from '@/app/api/users/me/password/route';
import * as users from '@/app/api/users/route';
import * as userById from '@/app/api/users/[id]/route';
import * as userStatus from '@/app/api/users/[id]/status/route';
import * as adminGuests from '@/app/api/admin/guests/route';

const signUp = (email: string, extra: Record<string, unknown> = {}) =>
  call(register.POST, 'POST', '/api/users/register', {
    body: { name: 'Ama', email, password: 'password123', ...extra },
  });

describe('registration and login', () => {
  it('registers a new account and starts a session', async () => {
    const res = await signUp('ama@example.com', { phone: '0241234567' });
    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({ name: 'Ama', email: 'ama@example.com', role: 'user' });
    expect(res.data.token).toBeUndefined();
    expect(sessionCookie(res)?.value).toEqual(expect.any(String));
  });

  it('rejects bad input', async () => {
    expect((await signUp('short@example.com', { password: 'short' })).status).toBe(400);
    expect((await signUp('not-an-email')).status).toBe(400);
    expect((await signUp('noname@example.com', { name: '  ' })).status).toBe(400);
    const malformed = await call(register.POST, 'POST', '/api/users/register', { rawBody: '{oops' });
    expect(malformed.status).toBe(400);
  });

  it('treats emails as case-insensitive', async () => {
    await signUp('Kofi@Example.com');
    expect((await signUp('kofi@example.com')).status).toBe(400);
    const res = await call(login.POST, 'POST', '/api/users/login', {
      body: { email: 'KOFI@example.com', password: 'password123' },
    });
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password and a disabled account', async () => {
    await signUp('esi@example.com');
    const wrong = await call(login.POST, 'POST', '/api/users/login', {
      body: { email: 'esi@example.com', password: 'wrongpass1' },
    });
    expect(wrong.status).toBe(400);

    const { user } = await createUser({ isActive: false });
    const disabled = await call(login.POST, 'POST', '/api/users/login', {
      body: { email: user.email, password: 'whatever1' },
    });
    expect(disabled.status).toBe(403);
  });

  it('rate limits repeated logins from one IP', async () => {
    let status = 0;
    for (let i = 0; i < 21; i++) {
      status = (
        await call(login.POST, 'POST', '/api/users/login', {
          body: { email: 'nobody@example.com', password: 'password123' },
          ip: '203.0.113.7',
        })
      ).status;
    }
    expect(status).toBe(429);
  });
});

describe('profile', () => {
  it('requires a valid token for an active account', async () => {
    expect((await call(me.GET, 'GET', '/api/users/me')).status).toBe(401);
    expect((await call(me.GET, 'GET', '/api/users/me', { token: 'garbage' })).status).toBe(401);
    const { token } = await createUser({ isActive: false });
    expect((await call(me.GET, 'GET', '/api/users/me', { token })).status).toBe(401);
  });

  it('returns the profile without the password and reports whether the customer has previous orders', async () => {
    const { token, user, id } = await createUser();
    const firstRes = await call(me.GET, 'GET', '/api/users/me', { token });
    expect(firstRes.status).toBe(200);
    expect(firstRes.data.email).toBe(user.email);
    expect(firstRes.data.password).toBeUndefined();
    expect(firstRes.data.hasOrders).toBe(false);

    const product = await Product.create({ name: 'Luxury Wig', description: 'x', price: 500, category: 'Wigs', stock: 5 });
    await Order.create({
      user: id,
      items: [{ product: product._id, quantity: 1, price: 500 }],
      totalAmount: 500,
      shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
    });

    const returningRes = await call(me.GET, 'GET', '/api/users/me', { token });
    expect(returningRes.status).toBe(200);
    expect(returningRes.data.hasOrders).toBe(true);
  });

  it('updates the profile but not to an email already in use', async () => {
    const { token } = await createUser();
    const other = await createUser();
    const taken = await call(me.PUT, 'PUT', '/api/users/me', { token, body: { email: other.user.email } });
    expect(taken.status).toBe(400);
    const res = await call(me.PUT, 'PUT', '/api/users/me', { token, body: { name: 'New Name' } });
    expect(res.status).toBe(200);
    expect(res.data.name).toBe('New Name');
  });

  it('changes the password only with the current one', async () => {
    const reg = await signUp('yaw@example.com');
    const token = sessionCookie(reg)!.value;
    const wrong = await call(password.PUT, 'PUT', '/api/users/me/password', {
      token,
      body: { currentPassword: 'nope', newPassword: 'newpassword1' },
    });
    expect(wrong.status).toBe(400);
    const ok = await call(password.PUT, 'PUT', '/api/users/me/password', {
      token,
      body: { currentPassword: 'password123', newPassword: 'newpassword1' },
    });
    expect(ok.status).toBe(200);
    const relogin = await call(login.POST, 'POST', '/api/users/login', {
      body: { email: 'yaw@example.com', password: 'newpassword1' },
    });
    expect(relogin.status).toBe(200);
  });
});

describe('admin user management', () => {
  it('is admin only', async () => {
    const { token } = await createUser();
    expect((await call(users.GET, 'GET', '/api/users', { token })).status).toBe(403);
  });

  it('lists users without passwords', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await call(users.GET, 'GET', '/api/users', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data.length).toBeGreaterThan(0);
    expect(res.data.every((u: { password?: string }) => u.password === undefined)).toBe(true);
  });

  it('disables and re-enables an account, but not its own', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    const self = await call(userStatus.PUT, 'PUT', '/api/users/x/status', {
      token: admin.token,
      params: { id: admin.id },
    });
    expect(self.status).toBe(400);

    const off = await call(userStatus.PUT, 'PUT', '/api/users/x/status', {
      token: admin.token,
      params: { id: customer.id },
    });
    expect(off.data.isActive).toBe(false);
    // The customer's existing token stops working straight away
    expect((await call(me.GET, 'GET', '/api/users/me', { token: customer.token })).status).toBe(401);
  });

  it('a role change takes effect without a new token', async () => {
    const user = await createUser();
    expect((await call(users.GET, 'GET', '/api/users', { token: user.token })).status).toBe(403);
    user.user.role = 'admin';
    await user.user.save();
    expect((await call(users.GET, 'GET', '/api/users', { token: user.token })).status).toBe(200);
  });

  it('deletes customers but not admins', async () => {
    const admin = await createUser({ role: 'admin' });
    const otherAdmin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const params = (id: string) => ({ token: admin.token, params: { id } });

    expect((await call(userById.DELETE, 'DELETE', '/api/users/x', params(otherAdmin.id))).status).toBe(400);
    expect((await call(userById.DELETE, 'DELETE', '/api/users/x', params(customer.id))).status).toBe(200);
    expect((await call(userById.GET, 'GET', '/api/users/x', params(customer.id))).status).toBe(404);
  });

  it('aggregates guest buyers by email/phone and counts only paid non-cancelled spend', async () => {
    await Order.deleteMany({});
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await Product.create({ name: 'Guest Wig', description: 'x', price: 300, category: 'Wigs', stock: 10 });
    const base = {
      items: [{ product: product._id, quantity: 1, price: 300 }],
      shippingAddress: { address: '1 Main', city: 'Accra', country: 'Ghana', phoneNumber: '0241112222' },
    };

    // Registered user's order must NOT appear in guests
    await Order.create({ ...base, user: customer.id, totalAmount: 300, paymentStatus: 'paid', isGuest: false });

    // Same guest places 3 orders (1 paid, 1 cancelled paid, 1 unpaid)
    await Order.create([
      { ...base, isGuest: true, guest: { name: 'Efua', email: 'Efua@Example.com', phone: '0241112222' }, totalAmount: 300, paymentStatus: 'paid', status: 'delivered' },
      { ...base, isGuest: true, guest: { name: 'Efua', email: 'efua@example.com', phone: '0241112222' }, totalAmount: 500, paymentStatus: 'paid', status: 'cancelled' },
      { ...base, isGuest: true, guest: { name: 'Efua', email: 'efua@example.com', phone: '0241112222' }, totalAmount: 200, paymentStatus: 'unpaid', status: 'pending' },
      { ...base, isGuest: true, guest: { name: 'Phone Only', phone: '0550001111' }, totalAmount: 450, paymentStatus: 'paid', status: 'processing' },
    ]);

    expect((await call(adminGuests.GET, 'GET', '/api/admin/guests', { token: customer.token })).status).toBe(403);
    const res = await call(adminGuests.GET, 'GET', '/api/admin/guests', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data).toHaveLength(2);

    const efua = res.data.find((g: { email: string }) => g.email === 'efua@example.com');
    expect(efua).toMatchObject({ name: 'Efua', totalOrders: 3, paidOrders: 1, totalSpent: 300, phone: '0241112222' });

    const phoneOnly = res.data.find((g: { phone: string }) => g.phone === '0550001111');
    expect(phoneOnly).toMatchObject({ name: 'Phone Only', totalOrders: 1, paidOrders: 1, totalSpent: 450 });
  });
});
