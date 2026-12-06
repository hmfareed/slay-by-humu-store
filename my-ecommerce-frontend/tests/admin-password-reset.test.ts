import { describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Notification } from '@/src/server/models';
import * as register from '@/app/api/users/register/route';
import * as login from '@/app/api/users/login/route';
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
    expect(notices[0].message).toContain('Settings');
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
