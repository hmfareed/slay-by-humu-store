import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import * as register from '@/app/api/users/register/route';
import * as login from '@/app/api/users/login/route';
import * as me from '@/app/api/users/me/route';
import * as cart from '@/app/api/cart/route';
import * as changePassword from '@/app/api/users/me/password/route';
import * as passwordReset from '@/app/api/users/[id]/password-reset/route';
import { issuedBeforePasswordChange } from '@/src/server/auth';

let counter = 0;
const signUp = async () => {
  counter += 1;
  const email = `devices${counter}@example.com`;
  const res = await call(register.POST, 'POST', '/api/users/register', { body: { name: 'Kofi', email, password: 'firstpassword1' } });
  return { email, id: res.data._id as string };
};

// A session that began a minute ago, on another phone or laptop
const earlierSession = (userId: string) =>
  jwt.sign({ id: userId, iat: Math.floor(Date.now() / 1000) - 60 }, 'test-jwt-secret', { expiresIn: '30d' });

const status = async (token: string) => (await call(me.GET, 'GET', '/api/users/me', { token })).status;
const change = (token: string, currentPassword: string, newPassword: string) =>
  call(changePassword.PUT, 'PUT', '/api/users/me/password', { token, body: { currentPassword, newPassword } });

describe('changing a password', () => {
  it('signs out every other device and keeps this one signed in', async () => {
    const { id, email } = await signUp();
    const thisPhone = earlierSession(id);
    const laptop = earlierSession(id);
    expect(await status(laptop)).toBe(200);

    const res = await change(thisPhone, 'firstpassword1', 'secondpassword2');
    expect(res.status).toBe(200);

    expect(await status(laptop)).toBe(401);
    expect(await status(thisPhone)).toBe(401);
    const renewed = sessionCookie(res);
    expect(renewed?.attributes.httponly).toBe('true');
    expect(await status(renewed!.value)).toBe(200);

    // Signing in again afterwards works as normal
    const fresh = await call(login.POST, 'POST', '/api/users/login', { body: { email, password: 'secondpassword2' } });
    expect(await status(sessionCookie(fresh)!.value)).toBe(200);
  });

  it('blocks signed-out devices everywhere, not just on the profile', async () => {
    const { id } = await signUp();
    const laptop = earlierSession(id);
    await change(earlierSession(id), 'firstpassword1', 'secondpassword2');
    expect((await call(cart.GET, 'GET', '/api/cart', { token: laptop })).status).toBe(401);
  });

  it('signs no one out when the current password is wrong', async () => {
    const { id } = await signUp();
    const laptop = earlierSession(id);
    expect((await change(earlierSession(id), 'wrongpassword', 'secondpassword2')).status).toBe(400);
    expect(await status(laptop)).toBe(200);
  });

  it('leaves sessions alone on accounts whose password never changed', async () => {
    const { id } = await signUp();
    expect(await status(earlierSession(id))).toBe(200);
  });
});

describe('an admin password reset', () => {
  it('signs the customer out on every device', async () => {
    const admin = await createUser({ role: 'admin' });
    const { id } = await signUp();
    const phone = earlierSession(id);
    expect(await status(phone)).toBe(200);

    expect((await call(passwordReset.POST, 'POST', 'x', { token: admin.token, params: { id } })).status).toBe(200);
    expect(await status(phone)).toBe(401);
  });
});

describe('issuedBeforePasswordChange', () => {
  const changedAt = new Date('2026-12-06T10:00:00.500Z');
  const second = Math.floor(changedAt.getTime() / 1000);

  it('compares whole seconds, so the session handed out by the change still counts', () => {
    expect(issuedBeforePasswordChange(second - 1, changedAt)).toBe(true);
    expect(issuedBeforePasswordChange(second, changedAt)).toBe(false);
    expect(issuedBeforePasswordChange(second + 5, changedAt)).toBe(false);
  });

  it('accepts every token when the password never changed, and refuses tokens without a time once it has', () => {
    expect(issuedBeforePasswordChange(second, undefined)).toBe(false);
    expect(issuedBeforePasswordChange(undefined, changedAt)).toBe(true);
  });
});
