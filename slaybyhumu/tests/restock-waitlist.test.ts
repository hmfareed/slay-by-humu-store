import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Product, RestockAlert } from '@/src/server/models';
import * as notifyRoute from '@/app/api/products/[id]/notify/route';
import * as adminWaitlist from '@/app/api/admin/waitlist/route';
import * as productById from '@/app/api/products/[id]/route';
import * as toggleSoldOut from '@/app/api/products/[id]/toggle-sold-out/route';

const ORIGINAL_RESEND_KEY = process.env.RESEND_API_KEY;

beforeEach(async () => {
  await RestockAlert.deleteMany({});
  await Product.deleteMany({});
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_RESEND_KEY === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = ORIGINAL_RESEND_KEY;
});

describe('back-in-stock waitlist API and automatic restock emails', () => {
  it('validates signups, rejects available products, and deduplicates repeat signups', async () => {
    const inStock = await Product.create({
      name: 'In Stock Straight Wig',
      description: 'Silky unit',
      price: 600,
      category: 'Straight',
      stock: 4,
      isSoldOut: false,
    });
    const soldOut = await Product.create({
      name: 'Burmese Curly Wig',
      description: 'Bouncy curls',
      price: 900,
      category: 'Curly',
      stock: 0,
      isSoldOut: false,
    });

    // Rejects invalid product ID, invalid email, and already-in-stock product
    expect(
      (
        await call(notifyRoute.POST, 'POST', '/api/products/bad-id/notify', {
          params: { id: 'bad-id' },
          body: { email: 'ama@example.com' },
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await call(notifyRoute.POST, 'POST', `/api/products/${soldOut._id}/notify`, {
          params: { id: soldOut._id.toString() },
          body: { email: 'not-an-email' },
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await call(notifyRoute.POST, 'POST', `/api/products/${inStock._id}/notify`, {
          params: { id: inStock._id.toString() },
          body: { email: 'ama@example.com' },
        })
      ).status,
    ).toBe(400);

    // Subscribes shopper cleanly (case-insensitive email normalized)
    const first = await call(notifyRoute.POST, 'POST', `/api/products/${soldOut._id}/notify`, {
      params: { id: soldOut._id.toString() },
      body: { email: ' Ama@Example.com ' },
    });
    expect(first.status).toBe(201);
    expect(first.data).toMatchObject({ subscribed: true, alreadySubscribed: false });

    // Repeat signup is graceful and does not create a duplicate record
    const dup = await call(notifyRoute.POST, 'POST', `/api/products/${soldOut._id}/notify`, {
      params: { id: soldOut._id.toString() },
      body: { email: 'ama@example.com' },
    });
    expect(dup.status).toBe(200);
    expect(dup.data).toMatchObject({ subscribed: true, alreadySubscribed: true });
    expect(await RestockAlert.countDocuments({ product: soldOut._id, notifiedAt: null })).toBe(1);
  });

  it('reports waitlist counts to admins and automatically emails waiters when restocked (without double-emailing)', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    const wig = await Product.create({
      name: 'Raw Deep Wave 24"',
      description: 'Full lace wave',
      price: 1200,
      salePrice: 1050,
      category: 'Wavy',
      stock: 0,
      isSoldOut: false,
      images: ['https://res.cloudinary.com/test/image/upload/v1/products/wave.jpg'],
    });
    const wigId = wig._id.toString();

    await call(notifyRoute.POST, 'POST', `/api/products/${wigId}/notify`, {
      params: { id: wigId },
      body: { email: 'buyer1@example.com' },
    });
    await call(notifyRoute.POST, 'POST', `/api/products/${wigId}/notify`, {
      token: customer.token,
      params: { id: wigId },
      body: { email: 'buyer2@example.com' },
    });

    // Admin waitlist endpoint enforces admin auth
    expect((await call(adminWaitlist.GET, 'GET', '/api/admin/waitlist')).status).toBe(401);
    expect((await call(adminWaitlist.GET, 'GET', '/api/admin/waitlist', { token: customer.token })).status).toBe(403);

    const summaryBefore = await call(adminWaitlist.GET, 'GET', '/api/admin/waitlist', { token: admin.token });
    expect(summaryBefore.status).toBe(200);
    expect(summaryBefore.data).toEqual({
      countsByProduct: { [wigId]: 2 },
      totalWaiting: 2,
    });

    // Stub Resend API and restock via PATCH stock: 0 -> 5
    process.env.RESEND_API_KEY = 're_test_key';
    const sentEmails: { to: string; subject: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body || '{}'));
        sentEmails.push({ to: parsed.to?.[0], subject: parsed.subject });
        return Response.json({ id: `email_${sentEmails.length}` }, { status: 200 });
      }),
    );

    const restocked = await call(productById.PATCH, 'PATCH', `/api/products/${wigId}`, {
      token: admin.token,
      params: { id: wigId },
      body: { stock: 5 },
    });
    expect(restocked.status).toBe(200);
    expect(restocked.data.stock).toBe(5);
    expect(sentEmails.map((e) => e.to).sort()).toEqual(['buyer1@example.com', 'buyer2@example.com']);
    expect(sentEmails[0].subject).toContain('Back in stock: Raw Deep Wave 24"');

    // Waitlist count resets to 0 and subsequent stock edits do NOT re-email
    const summaryAfter = await call(adminWaitlist.GET, 'GET', '/api/admin/waitlist', { token: admin.token });
    expect(summaryAfter.data).toEqual({ countsByProduct: {}, totalWaiting: 0 });

    await call(productById.PATCH, 'PATCH', `/api/products/${wigId}`, {
      token: admin.token,
      params: { id: wigId },
      body: { stock: 8 },
    });
    expect(sentEmails).toHaveLength(2);
  });

  it('triggers restock emails when toggling isSoldOut back to false', async () => {
    const admin = await createUser({ role: 'admin' });
    const wig = await Product.create({
      name: 'Short Pixie Curl',
      description: 'Chic pixie',
      price: 450,
      category: 'Short',
      stock: 3,
      isSoldOut: true,
    });
    const wigId = wig._id.toString();

    await call(notifyRoute.POST, 'POST', `/api/products/${wigId}/notify`, {
      params: { id: wigId },
      body: { email: 'pixie-fan@example.com' },
    });

    process.env.RESEND_API_KEY = 're_test_key';
    const fetchMock = vi.fn(async () => Response.json({ id: 'email_pixie' }, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const toggled = await call(toggleSoldOut.PATCH, 'PATCH', `/api/products/${wigId}/toggle-sold-out`, {
      token: admin.token,
      params: { id: wigId },
    });
    expect(toggled.status).toBe(200);
    expect(toggled.data.isSoldOut).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await RestockAlert.countDocuments({ product: wigId, notifiedAt: null })).toBe(0);
  });
});
