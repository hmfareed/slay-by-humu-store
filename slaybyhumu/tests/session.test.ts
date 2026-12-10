import { describe, expect, it } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import { Cart, Product } from '@/src/server/models';
import * as register from '@/app/api/users/register/route';
import * as login from '@/app/api/users/login/route';
import * as logout from '@/app/api/users/logout/route';
import * as session from '@/app/api/users/session/route';
import * as me from '@/app/api/users/me/route';
import * as cart from '@/app/api/cart/route';
import * as orders from '@/app/api/orders/route';

const SITE = 'http://localhost:3000';

const loginAs = async () => {
  await call(register.POST, 'POST', '/api/users/register', {
    body: { name: 'Abena', email: 'abena@example.com', password: 'password123' },
  });
  const res = await call(login.POST, 'POST', '/api/users/login', {
    body: { email: 'abena@example.com', password: 'password123' },
  });
  return { res, cookie: sessionCookie(res)! };
};

describe('cookie sessions', () => {
  it('login sets an httpOnly, SameSite=Lax session cookie and never returns the token', async () => {
    const { res, cookie } = await loginAs();
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ name: 'Abena', email: 'abena@example.com', role: 'user' });
    expect(res.data.token).toBeUndefined();
    expect(cookie.attributes).toMatchObject({ httponly: 'true', samesite: 'lax', path: '/' });
    expect(Number(cookie.attributes['max-age'])).toBe(30 * 24 * 60 * 60);
  });

  it('the cookie authenticates requests', async () => {
    const { cookie } = await loginAs();
    const res = await call(me.GET, 'GET', '/api/users/me', { session: cookie.value });
    expect(res.status).toBe(200);
    expect(res.data.email).toBe('abena@example.com');
  });

  it('logout clears the cookie', async () => {
    const res = await call(logout.POST, 'POST', '/api/users/logout');
    const cookie = sessionCookie(res);
    expect(cookie?.value).toBe('');
    expect(cookie?.attributes['max-age']).toBe('0');
  });
});

describe('cross-site request protection', () => {
  const addToCart = async (sessionValue: string, headers: Record<string, string>) => {
    const product = await Product.create({ name: 'Wig', description: 'x', price: 100, category: 'Wigs', stock: 100 });
    return call(cart.POST, 'POST', '/api/cart', {
      session: sessionValue,
      headers,
      body: { productId: product._id.toString() },
    });
  };

  it('allows writes from the site itself', async () => {
    const { token, id } = await createUser();
    expect((await addToCart(token, { origin: SITE })).status).toBe(200);
    expect((await addToCart(token, { 'sec-fetch-site': 'same-origin' })).status).toBe(200);
    expect((await Cart.findOne({ user: id }))?.items).toHaveLength(2);
  });

  it('blocks cookie-authenticated writes from other sites', async () => {
    const { token, id } = await createUser();
    expect((await addToCart(token, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await addToCart(token, { origin: 'null' })).status).toBe(403);
    expect((await addToCart(token, {})).status).toBe(403); // no Origin and no Fetch Metadata
    expect(await Cart.findOne({ user: id })).toBeNull();
  });

  it('blocks a cross-site order placed with the shopper’s cookie', async () => {
    const { token } = await createUser();
    const res = await call(orders.POST, 'POST', '/api/orders', {
      session: token,
      headers: { origin: 'https://evil.example' },
      body: {},
    });
    expect(res.status).toBe(403);
  });

  it('allows reads from anywhere (browsers keep cross-site responses unreadable)', async () => {
    const { token } = await createUser();
    const res = await call(me.GET, 'GET', '/api/users/me', { session: token, headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(200);
  });

  it('Authorization-header clients are not affected', async () => {
    const { token } = await createUser();
    expect((await addToCart('', { origin: 'https://other-app.example' })).status).toBe(401);
    const product = await Product.create({ name: 'Wig', description: 'x', price: 100, category: 'Wigs', stock: 100 });
    const res = await call(cart.POST, 'POST', '/api/cart', {
      token,
      headers: { origin: 'https://other-app.example' },
      body: { productId: product._id.toString() },
    });
    expect(res.status).toBe(200);
  });
});

describe('moving existing logins to cookies', () => {
  it('swaps a valid old login token for a session cookie', async () => {
    const { token, user } = await createUser();
    const res = await call(session.POST, 'POST', '/api/users/session', { token });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ email: user.email });
    expect(res.data.token).toBeUndefined();
    const cookie = sessionCookie(res)!;
    expect((await call(me.GET, 'GET', '/api/users/me', { session: cookie.value })).status).toBe(200);
  });

  it('refuses missing, invalid and disabled-account tokens', async () => {
    expect((await call(session.POST, 'POST', '/api/users/session')).status).toBe(401);
    expect((await call(session.POST, 'POST', '/api/users/session', { token: 'garbage' })).status).toBe(401);
    const { token } = await createUser({ isActive: false });
    const res = await call(session.POST, 'POST', '/api/users/session', { token });
    expect(res.status).toBe(401);
    expect(sessionCookie(res)).toBeNull();
  });
});
