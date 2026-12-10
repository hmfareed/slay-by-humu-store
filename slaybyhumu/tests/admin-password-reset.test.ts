import { describe, expect, it } from 'vitest';
import { call, createUser, sessionCookie } from './helpers';
import { Notification } from '@/src/server/models';
import * as register from '@/app/api/users/register/route';
import * as login from '@/app/api/users/login/route';
import * as me from '@/app/api/users/me/route';
import * as changePassword from '@/app/api/users/me/password/route';
import * as passwordReset from '@/app/api/users/[id]/password-reset/route';
import { generateTemporaryPassword } from '@/src/server/users';

const TEMP_PASSWORD = /^[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}-[2-9a-hjkmnp-z]{4}$/;

let counter = 0;
const signUp = async () => {
  counter += 1;
  const email = `locked${counter}@example.com`;
  const res = await call(register.POST, 'POST', '/api/users/register', { body: { name: 'Akos Mensah', email, password: 'forgotten123' } });
  return { email, id: res.data._id as string };
};

const reset = (token: string, id: string) => call(passwordReset.POST, 'POST', 'x', { token, params: { id } });
const loginWith = (email: string, password: string) =>
  call(login.POST, 'POST', '/api/users/login', { body: { email, password } });

describe('temporary passwords', () => {
  it('are easy to read and different every time', () => {
    const passwords = new Set(Array.from({ length: 50 }, generateTemporaryPassword));
    expect(passwords.size).toBe(50);
    for (const p of passwords) expect(p).toMatch(TEMP_PASSWORD);
  });
});

describe('admin password reset', () => {
  it('gives the customer a working temporary password and tells them', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await signUp();

    const res = await reset(admin.token, customer.id);
    expect(res.status).toBe(200);
    expect(res.data.temporaryPassword).toMatch(TEMP_PASSWORD);
    expect(res.headers.get('cache-control')).toBe('no-store');

    expect((await loginWith(customer.email, res.data.temporaryPassword)).status).toBe(200);
    expect((await loginWith(customer.email, 'forgotten123')).status).toBe(400);

    const notices = await Notification.find({ user: customer.id, type: 'account' });
    expect(notices).toHaveLength(1);
    expect(notices[0].message).toContain('choose a new one when you next sign in');
  });

  it('replaces the previous temporary password', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await signUp();
    const first = (await reset(admin.token, customer.id)).data.temporaryPassword;
    const second = (await reset(admin.token, customer.id)).data.temporaryPassword;
    expect(second).not.toBe(first);
    expect((await loginWith(customer.email, first)).status).toBe(400);
    expect((await loginWith(customer.email, second)).status).toBe(200);
  });

  it('is admin only', async () => {
    const customer = await signUp();
    const other = await createUser();
    expect((await call(passwordReset.POST, 'POST', 'x', { params: { id: customer.id } })).status).toBe(401);
    expect((await reset(other.token, customer.id)).status).toBe(403);
    expect((await loginWith(customer.email, 'forgotten123')).status).toBe(200);
  });

  it('refuses admin accounts, including your own, and unknown users', async () => {
    const admin = await createUser({ role: 'admin' });
    const otherAdmin = await createUser({ role: 'admin' });

    const own = await reset(admin.token, admin.id);
    expect(own.status).toBe(400);
    expect(own.data.message).toContain('Settings');
    expect((await reset(admin.token, otherAdmin.id)).status).toBe(400);
    expect((await reset(admin.token, '64b000000000000000000099')).status).toBe(404);
    expect((await reset(admin.token, 'not-an-id')).status).toBe(400);
  });
});

describe('forced password change after a reset', () => {
  it('flags the account until the customer chooses their own password', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await signUp();
    expect((await loginWith(customer.email, 'forgotten123')).data.mustChangePassword).toBe(false);

    const temporary = (await reset(admin.token, customer.id)).data.temporaryPassword;

    const signedIn = await loginWith(customer.email, temporary);
    expect(signedIn.status).toBe(200);
    expect(signedIn.data.mustChangePassword).toBe(true);
    const token = sessionCookie(signedIn)!.value;
    expect((await call(me.GET, 'GET', '/api/users/me', { token })).data.mustChangePassword).toBe(true);

    // Keeping the temporary password isn't allowed
    const same = await call(changePassword.PUT, 'PUT', '/api/users/me/password', {
      token,
      body: { currentPassword: temporary, newPassword: temporary },
    });
    expect(same.status).toBe(400);
    expect(same.data.message).toContain('different');

    const changed = await call(changePassword.PUT, 'PUT', '/api/users/me/password', {
      token,
      body: { currentPassword: temporary, newPassword: 'mynewpassword1' },
    });
    expect(changed.status).toBe(200);
    expect(changed.data.user).toMatchObject({ email: customer.email, mustChangePassword: false });
    expect(changed.data.user.password).toBeUndefined();

    // The change hands this device a fresh session
    const renewed = sessionCookie(changed)!.value;
    expect((await call(me.GET, 'GET', '/api/users/me', { token: renewed })).data.mustChangePassword).toBe(false);
    const again = await loginWith(customer.email, 'mynewpassword1');
    expect(again.data.mustChangePassword).toBe(false);
  });
});
