import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { ErrorEvent, Notification } from '@/src/server/models';
import { ERROR_ALERT_TITLE, cleanPath, recordError, scrub } from '@/src/server/errorLog';
import { HttpError, handler, json } from '@/src/server/http';
import * as reports from '@/app/api/errors/route';
import * as adminErrors from '@/app/api/admin/errors/route';
import * as adminErrorById from '@/app/api/admin/errors/[id]/route';
import { onRequestError } from '@/instrumentation';

beforeEach(async () => {
  await ErrorEvent.deleteMany({});
  await Notification.deleteMany({});
});

afterEach(() => {
  delete process.env.NEXT_RUNTIME;
});

const alerts = () => Notification.countDocuments({ title: ERROR_ALERT_TITLE });

describe('recording errors', () => {
  it('groups repeats of the same problem, even with different IDs', async () => {
    await recordError({ source: 'api', error: new Error('Order 64b0000000000000000000a1 not found'), path: '/api/orders/64b0000000000000000000a1' });
    await recordError({ source: 'api', error: new Error('Order 64b0000000000000000000b2 not found'), path: '/api/orders/64b0000000000000000000b2' });
    const groups = await ErrorEvent.find();
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ source: 'api', name: 'Error', count: 2, resolved: false });
    expect(groups[0].message).toBe('Order 64b0000000000000000000b2 not found');
  });

  it('keeps customer details out: emails, phone numbers, tokens and query strings', async () => {
    expect(scrub('No account for ama@example.com or +233 24 123 4567')).toBe('No account for [email] or [number]');
    expect(cleanPath(`/track-order/${'a'.repeat(64)}?email=ama@example.com`)).toBe('/track-order/[token]');

    await recordError({ source: 'client', message: 'Failed for ama@example.com', path: '/checkout?phone=0241234567', stack: 'at pay (ama@example.com)' });
    const saved = await ErrorEvent.findOne();
    expect(saved).toMatchObject({ message: 'Failed for [email]', path: '/checkout', stack: 'at pay ([email])' });
  });

  it('tells admins about a new error, at most once every 15 minutes', async () => {
    await createUser({ role: 'admin' });
    await recordError({ source: 'api', error: new Error('Paystack is down'), path: '/api/payments/initialize' });
    expect(await alerts()).toBe(1);
    const alert = await Notification.findOne({ title: ERROR_ALERT_TITLE });
    expect(alert?.message).toContain('Paystack is down');
    expect(alert?.message).toContain('/api/payments/initialize');

    // Repeats and other new errors within 15 minutes don't notify again
    await recordError({ source: 'api', error: new Error('Paystack is down'), path: '/api/payments/initialize' });
    await recordError({ source: 'server', error: new Error('Something else'), path: '/products' });
    expect(await alerts()).toBe(1);
  });

  it('reopens a resolved error when it happens again, and says so', async () => {
    await createUser({ role: 'admin' });
    await recordError({ source: 'server', error: new Error('Render failed'), path: '/cart' });
    await ErrorEvent.updateMany({}, { resolved: true });
    await Notification.deleteMany({});

    await recordError({ source: 'server', error: new Error('Render failed'), path: '/cart' });
    expect(await ErrorEvent.findOne()).toMatchObject({ resolved: false, count: 2 });
    expect((await Notification.findOne({ title: ERROR_ALERT_TITLE }))?.message).toContain('resolved error again');
  });

  it('never throws, whatever it is given', async () => {
    await expect(recordError({ source: 'api', error: 'a plain string' })).resolves.toBeUndefined();
    await expect(recordError({ source: 'api', error: { weird: true } })).resolves.toBeUndefined();
    await expect(recordError({ source: 'api' })).resolves.toBeUndefined();
  });
});

describe('where errors are caught', () => {
  it('records unexpected API failures, but not ordinary 4xx answers', async () => {
    const failing = handler(async () => {
      throw new Error('Database exploded');
    });
    const refusing = handler(async () => {
      throw new HttpError(404, 'Not found');
    });
    const fine = handler(async () => json({ ok: true }));

    expect((await call(failing, 'POST', '/api/things/1?secret=x')).status).toBe(500);
    expect((await call(refusing, 'GET', '/api/things/2')).status).toBe(404);
    expect((await call(fine, 'GET', '/api/things/3')).status).toBe(200);

    const groups = await ErrorEvent.find();
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ source: 'api', message: 'Database exploded', path: '/api/things/1', method: 'POST' });
  });

  it("records errors reported from customers' browsers", async () => {
    const res = await call(reports.POST, 'POST', '/api/errors', {
      body: { name: 'TypeError', message: "Cannot read properties of undefined (reading 'price')", path: '/cart', stack: 'TypeError: ...' },
    });
    expect(res.status).toBe(202);
    expect(await ErrorEvent.findOne()).toMatchObject({ source: 'client', name: 'TypeError', path: '/cart' });

    // Reports without a message are ignored
    expect((await call(reports.POST, 'POST', '/api/errors', { body: { path: '/x' } })).status).toBe(202);
    expect(await ErrorEvent.countDocuments()).toBe(1);
  });

  it('records pages that fail on the server, through Next.js', async () => {
    process.env.NEXT_RUNTIME = 'nodejs';
    const error = Object.assign(new Error('Product page crashed'), { digest: '2938471' });
    const context = { routerKind: 'App Router', routePath: '/products/[id]', routeType: 'render', renderSource: 'server-rendering', revalidateReason: undefined, renderType: 'dynamic' } as const;
    await onRequestError(error, { path: '/products/abc?ref=ig', method: 'GET', headers: {} }, context);
    expect(await ErrorEvent.findOne()).toMatchObject({ source: 'server', message: 'Product page crashed', digest: '2938471', path: '/products/abc' });

    // Not in the Edge runtime, where the database can't be reached
    process.env.NEXT_RUNTIME = 'edge';
    await onRequestError(new Error('edge'), { path: '/', method: 'GET', headers: {} }, context);
    expect(await ErrorEvent.countDocuments()).toBe(1);
  });
});

describe('admin Errors page API', () => {
  it('lists open and resolved errors for admins only, and resolves or reopens them', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    await recordError({ source: 'api', error: new Error('First'), path: '/a' });
    await recordError({ source: 'api', error: new Error('Second'), path: '/b' });

    expect((await call(adminErrors.GET, 'GET', '/api/admin/errors', { token: customer.token })).status).toBe(403);

    const open = await call(adminErrors.GET, 'GET', '/api/admin/errors', { token: admin.token });
    expect(open.data.counts).toEqual({ open: 2, resolved: 0 });
    expect(open.data.errors.map((e: { message: string }) => e.message)).toEqual(['Second', 'First']);
    expect(open.data.errors[0].fingerprint).toBeUndefined();

    const id = open.data.errors[0]._id;
    const patch = (body: unknown, token = admin.token, target = id) =>
      call(adminErrorById.PATCH, 'PATCH', 'x', { token, body, params: { id: target } });
    expect((await patch({ resolved: true }, customer.token)).status).toBe(403);
    expect((await patch({ resolved: 'yes' })).status).toBe(400);
    expect((await patch({ resolved: true }, admin.token, '64b000000000000000000099')).status).toBe(404);
    expect((await patch({ resolved: true })).data.resolved).toBe(true);

    const resolved = await call(adminErrors.GET, 'GET', '/api/admin/errors?status=resolved', { token: admin.token });
    expect(resolved.data.counts).toEqual({ open: 1, resolved: 1 });
    expect(resolved.data.errors[0].message).toBe('Second');
    expect((await patch({ resolved: false })).data.resolved).toBe(false);
  });
});
