import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Subscriber } from '@/src/server/models';
import * as newsletter from '@/app/api/newsletter/route';
import * as adminSubscribers from '@/app/api/admin/subscribers/route';
import * as adminSubscriberById from '@/app/api/admin/subscribers/[id]/route';

const ORIGINAL_RESEND_KEY = process.env.RESEND_API_KEY;

beforeEach(async () => {
  await Subscriber.deleteMany({});
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_RESEND_KEY === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = ORIGINAL_RESEND_KEY;
});

describe('VIP newsletter subscription and admin management', () => {
  it('validates email, deduplicates signups, sends branded welcome email, and supports admin list/delete', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser({ name: 'Ama VIP' });

    // Rejects invalid / blank email
    expect(
      (await call(newsletter.POST, 'POST', '/api/newsletter', { body: { email: 'bad-email' } })).status,
    ).toBe(400);

    // Stub Resend API
    process.env.RESEND_API_KEY = 're_test_key';
    const fetchMock = vi.fn(async () => Response.json({ id: 'email_welcome_1' }, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    // First subscription creates record and sends welcome email
    const first = await call(newsletter.POST, 'POST', '/api/newsletter', {
      token: customer.token,
      body: { email: ' VIP@Example.com ', source: 'footer' },
    });
    expect(first.status).toBe(201);
    expect(first.data).toMatchObject({ subscribed: true, alreadySubscribed: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Duplicate subscription is graceful and does not re-send email
    const dup = await call(newsletter.POST, 'POST', '/api/newsletter', {
      body: { email: 'vip@example.com' },
    });
    expect(dup.status).toBe(200);
    expect(dup.data).toMatchObject({ subscribed: true, alreadySubscribed: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Admin routes enforce admin auth
    expect((await call(adminSubscribers.GET, 'GET', '/api/admin/subscribers')).status).toBe(401);
    expect(
      (await call(adminSubscribers.GET, 'GET', '/api/admin/subscribers', { token: customer.token })).status,
    ).toBe(403);

    const listed = await call(adminSubscribers.GET, 'GET', '/api/admin/subscribers', { token: admin.token });
    expect(listed.status).toBe(200);
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).toMatchObject({
      email: 'vip@example.com',
      source: 'footer',
      user: { name: 'Ama VIP' },
    });

    const subId = listed.data[0]._id;
    const del = await call(adminSubscriberById.DELETE, 'DELETE', `/api/admin/subscribers/${subId}`, {
      token: admin.token,
      params: { id: subId },
    });
    expect(del.status).toBe(200);
    expect(await Subscriber.countDocuments()).toBe(0);
  });
});
