import crypto from 'crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Order, Product, Visit } from '@/src/server/models';
import * as orders from '@/app/api/orders/route';
import { describeDevice, visitSource, visitStats } from '@/src/server/visits';
import * as visits from '@/app/api/visits/route';
import * as adminVisits from '@/app/api/admin/visits/route';
import * as adminVisitLog from '@/app/api/admin/visits/log/route';

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  // Chrome on Android, with the model hidden behind "K"
  android:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
};

const id = () => crypto.randomUUID();
const headers = (ua: string, extra: Record<string, string> = {}) => new Headers({ 'user-agent': ua, ...extra });

const view = (body: Record<string, unknown>, options: { ua?: string; token?: string; headers?: Record<string, string> } = {}) =>
  call(visits.POST, 'POST', '/api/visits', {
    body,
    token: options.token,
    headers: { 'user-agent': options.ua ?? UA.iphone, ...options.headers },
  });

beforeEach(async () => {
  await Visit.deleteMany({});
});

describe('working out the device', () => {
  it('names phones, tablets and computers', () => {
    expect(describeDevice(headers(UA.iphone))).toMatchObject({ deviceType: 'mobile', deviceName: 'Apple iPhone', isBot: false });
    expect(describeDevice(headers(UA.ipad))).toMatchObject({ deviceType: 'tablet', deviceName: 'Apple iPad' });
    expect(describeDevice(headers(UA.windows))).toMatchObject({ deviceType: 'desktop', deviceName: 'Windows computer', browser: 'Chrome' });
    expect(describeDevice(headers(UA.mac))).toMatchObject({ deviceType: 'desktop', deviceName: 'Apple Macintosh' });
  });

  it("uses the model the browser reports when Chrome hides it, and doesn't trust it blindly", () => {
    expect(describeDevice(headers(UA.android))).toMatchObject({ deviceType: 'mobile', deviceName: 'Android phone' });
    expect(describeDevice(headers(UA.android), 'SM-A515F')).toMatchObject({ deviceName: 'Samsung SM-A515F' });
    expect(describeDevice(headers(UA.android), 'TECNO KG5')).toMatchObject({ deviceName: 'TECNO KG5' });
    expect(describeDevice(headers(UA.android), '<script>x</script>').deviceName).not.toContain('<');
  });

  it('spots bots', () => {
    expect(describeDevice(headers(UA.googlebot)).isBot).toBe(true);
    expect(describeDevice(new Headers()).isBot).toBe(true);
  });
});

describe('where visitors come from', () => {
  it('names social sites and search engines, from links or utm tags', () => {
    expect(visitSource('https://l.instagram.com/?u=https%3A%2F%2Fshop', undefined, 'slaybyhumu.com')).toBe('Instagram');
    expect(visitSource('https://www.google.com.gh/', undefined, 'slaybyhumu.com')).toBe('Google');
    expect(visitSource('https://lm.facebook.com/', undefined, 'slaybyhumu.com')).toBe('Facebook');
    expect(visitSource('', 'ig', 'slaybyhumu.com')).toBe('Instagram');
    expect(visitSource('https://www.google.com/', 'tiktok', 'slaybyhumu.com')).toBe('TikTok');
    expect(visitSource('https://someblog.example/post', undefined, 'slaybyhumu.com')).toBe('someblog.example');
  });

  it('treats typed addresses and links within the store as direct', () => {
    expect(visitSource(undefined, undefined, 'slaybyhumu.com')).toBeUndefined();
    expect(visitSource('https://www.slaybyhumu.com/products', undefined, 'slaybyhumu.com')).toBeUndefined();
    expect(visitSource('not a url', undefined, 'slaybyhumu.com')).toBeUndefined();
  });
});

describe('recording visits', () => {
  it('starts a visit on the first page and adds the pages that follow', async () => {
    const sessionId = id();
    const visitorId = id();
    const first = await view(
      { sessionId, visitorId, path: '/', referrer: 'https://l.instagram.com/', model: undefined },
      { headers: { 'x-vercel-ip-country': 'gh', 'x-vercel-ip-city': 'Kumasi' } },
    );
    expect(first.status).toBe(202);
    expect(first.data.received).toBe(true);
    await view({ sessionId, visitorId, path: '/products/abc?color=black', referrer: 'https://l.instagram.com/' });

    const saved = await Visit.findOne({ sessionId });
    expect(saved).toMatchObject({
      visitorId,
      returning: false,
      pageViews: 2,
      landingPage: '/',
      source: 'Instagram',
      deviceType: 'mobile',
      deviceName: 'Apple iPhone',
      country: 'GH',
      city: 'Kumasi',
    });
    // Query strings are left out
    expect(saved?.pages.map((p) => p.path)).toEqual(['/', '/products/abc']);
  });

  it('tells returning visitors from new ones', async () => {
    const visitorId = id();
    await view({ sessionId: id(), visitorId, path: '/' });
    await view({ sessionId: id(), visitorId, path: '/cart' });
    const [first, second] = await Visit.find().sort({ startedAt: 1, _id: 1 });
    expect(first.returning).toBe(false);
    expect(second.returning).toBe(true);
  });

  it('links signed-in customers, and leaves out admins, bots and admin pages', async () => {
    const customer = await createUser();
    const admin = await createUser({ role: 'admin' });

    await view({ sessionId: id(), visitorId: id(), path: '/' }, { token: customer.token });
    expect((await view({ sessionId: id(), visitorId: id(), path: '/' }, { token: admin.token })).data.received).toBe(false);
    expect((await view({ sessionId: id(), visitorId: id(), path: '/' }, { ua: UA.googlebot })).data.received).toBe(false);
    expect((await view({ sessionId: id(), visitorId: id(), path: '/admin/orders' })).data.received).toBe(false);

    const all = await Visit.find();
    expect(all).toHaveLength(1);
    expect(String(all[0].user)).toBe(customer.id);
  });

  it('ignores reports that are missing IDs or have made-up ones', async () => {
    expect((await view({ path: '/' })).status).toBe(202);
    expect((await view({ sessionId: 'x', visitorId: id(), path: '/' })).status).toBe(202);
    expect((await view({ sessionId: id(), visitorId: { $ne: null }, path: '/' })).status).toBe(202);
    expect(await Visit.countDocuments()).toBe(0);
  });

  it('keeps a visit going while the visitor is on a page, but not one that has ended', async () => {
    const sessionId = id();
    await view({ sessionId, visitorId: id(), path: '/' });
    const started = await Visit.findOne({ sessionId });
    await Visit.updateOne({ sessionId }, { $set: { lastSeenAt: new Date(Date.now() - 5 * 60 * 1000) } });

    await view({ sessionId, ping: true });
    const pinged = await Visit.findOne({ sessionId });
    expect(pinged!.lastSeenAt.getTime()).toBeGreaterThan(Date.now() - 10_000);
    expect(pinged!.pageViews).toBe(started!.pageViews);

    // An hour idle: the visit is over
    const stale = new Date(Date.now() - 60 * 60 * 1000);
    await Visit.updateOne({ sessionId }, { $set: { lastSeenAt: stale } });
    await view({ sessionId, ping: true });
    expect((await Visit.findOne({ sessionId }))!.lastSeenAt.getTime()).toBe(stale.getTime());
  });
});

describe('admin Visitors page API', () => {
  const seed = async () => {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 30));
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    const visitor = id();
    const base = { landingPage: '/', deviceType: 'mobile', deviceName: 'Apple iPhone', lastSeenAt: today };
    await Visit.create([
      { ...base, sessionId: id(), visitorId: visitor, startedAt: today, lastSeenAt: new Date(today.getTime() + 120_000), pageViews: 3, source: 'Instagram', country: 'GH', pages: [{ path: '/', at: today }, { path: '/products', at: today }, { path: '/cart', at: today }] },
      { ...base, sessionId: id(), visitorId: visitor, startedAt: new Date(today.getTime() + 60_000), lastSeenAt: new Date(today.getTime() + 60_000), pageViews: 1, returning: true, country: 'GH', pages: [{ path: '/', at: today }] },
      { ...base, sessionId: id(), visitorId: id(), startedAt: yesterday, lastSeenAt: yesterday, pageViews: 1, deviceType: 'desktop', deviceName: 'Windows computer', pages: [{ path: '/', at: yesterday }] },
    ]);
  };

  it('counts visits and visitors per day, with devices, sources and pages', async () => {
    await seed();
    const stats = await visitStats(7);
    expect(stats.daily).toHaveLength(7);
    expect(stats.today).toMatchObject({ visits: 2, visitors: 1, pageViews: 4 });
    expect(stats.daily[5]).toMatchObject({ visits: 1, visitors: 1, pageViews: 1 });
    expect(stats.daily[0]).toMatchObject({ visits: 0, visitors: 0, pageViews: 0 });
    expect(stats.totals).toMatchObject({ visits: 3, visitors: 2, pageViews: 5, returningVisits: 1, bounces: 2, avgDurationSeconds: 40 });
    expect(stats.devices).toEqual([{ type: 'mobile', visits: 2 }, { type: 'desktop', visits: 1 }]);
    expect(stats.sources).toContainEqual({ source: 'Instagram', visits: 1 });
    expect(stats.sources).toContainEqual({ source: null, visits: 2 });
    expect(stats.pages[0]).toEqual({ path: '/', views: 3 });
  });

  it('lists the visits of a day, latest first, for admins only', async () => {
    await seed();
    const customer = await createUser({ name: 'Ama Mensah' });
    await Visit.updateOne({ pageViews: 3 }, { $set: { user: customer.user._id } });
    const admin = await createUser({ role: 'admin' });
    const today = new Date().toISOString().slice(0, 10);

    const res = await call(adminVisitLog.GET, 'GET', `/api/admin/visits/log?date=${today}`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data.total).toBe(2);
    expect(res.data.visits[0].pageViews).toBe(1);
    expect(res.data.visits[1].customer).toMatchObject({ name: 'Ama Mensah' });
    expect(res.data.visits[1].pages).toHaveLength(3);
    // The raw browser IDs aren't handed out
    expect(res.data.visits[0].sessionId).toBeUndefined();
    expect(res.data.visits[0].visitorId).toBeUndefined();
    expect(res.data.visits[0].visitor).toBe(res.data.visits[1].visitor);

    expect((await call(adminVisitLog.GET, 'GET', '/api/admin/visits/log?date=yesterday', { token: admin.token })).status).toBe(400);
    expect((await call(adminVisits.GET, 'GET', '/api/admin/visits?days=30', { token: admin.token })).data.daily).toHaveLength(30);
    // An unknown range falls back to a week
    expect((await call(adminVisits.GET, 'GET', '/api/admin/visits?days=1000', { token: admin.token })).data.days).toBe(7);

    expect((await call(adminVisits.GET, 'GET', '/api/admin/visits', { token: customer.token })).status).toBe(403);
    expect((await call(adminVisitLog.GET, 'GET', '/api/admin/visits/log')).status).toBe(401);
  });
});

describe('naming visitors who have ordered', () => {
  const delivery = { address: '12 Oxford St, Osu', city: 'Accra', region: 'Greater Accra' };
  let productId: string;

  beforeEach(async () => {
    await Order.deleteMany({});
    productId ??= (await Product.create({ name: 'Bob wig', description: 'x', price: 300, category: 'Wigs', stock: 1000 }))._id.toString();
  });

  const order = (body: Record<string, unknown>, token?: string) =>
    call(orders.POST, 'POST', '/api/orders', {
      token,
      body: { items: [{ product: productId, quantity: 1 }], shippingAddress: delivery, ...body },
    });
  const today = () => new Date().toISOString().slice(0, 10);

  it("remembers which browser an order came from, without sending it back", async () => {
    const visitorId = id();
    const placed = await order({ contact: { name: 'Efua Asante', phone: '0244111222' }, visitorId });
    expect(placed.status).toBe(201);
    expect(placed.data.order.visitorId).toBeUndefined();
    expect((await Order.findById(placed.data.order._id).select('+visitorId'))?.visitorId).toBe(visitorId);

    // Made-up IDs are ignored
    const odd = await order({ contact: { name: 'Kojo', phone: '0244333444' }, visitorId: { $gt: '' } });
    expect((await Order.findById(odd.data.order._id).select('+visitorId'))?.visitorId).toBeUndefined();
  });

  it("names a guest buyer's visits from that browser, including the ones before they ordered", async () => {
    const admin = await createUser({ role: 'admin' });
    const guestBrowser = id();
    const otherBrowser = id();
    await view({ sessionId: id(), visitorId: guestBrowser, path: '/products' });
    await view({ sessionId: id(), visitorId: otherBrowser, path: '/' });
    await order({ contact: { name: 'Efua Asante', email: 'efua@example.com', phone: '0244111222' }, visitorId: guestBrowser });
    await view({ sessionId: id(), visitorId: guestBrowser, path: '/track-order' });

    const res = await call(adminVisitLog.GET, 'GET', `/api/admin/visits/log?date=${today()}`, { token: admin.token });
    const named = res.data.visits.filter((v: { guest: { name: string } | null }) => v.guest?.name === 'Efua Asante');
    expect(named).toHaveLength(2);
    expect(named[0]).toMatchObject({ customer: null, signedIn: false, guest: { search: 'efua@example.com' } });
    const anonymous = res.data.visits.find((v: { landingPage: string }) => v.landingPage === '/');
    expect(anonymous).toMatchObject({ customer: null, guest: null });

    const stats = await call(adminVisits.GET, 'GET', '/api/admin/visits', { token: admin.token });
    expect(stats.data.people).toEqual({ customers: 0, guests: 2, anonymous: 1 });
  });

  it('recognises a customer browsing signed out, from an order they placed on that browser', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser({ name: 'Akua Boateng' });
    const browser = id();
    await order({ contact: { name: 'Akua Boateng', phone: '0244555666' }, visitorId: browser }, customer.token);
    await view({ sessionId: id(), visitorId: browser, path: '/wishlist' });

    const res = await call(adminVisitLog.GET, 'GET', `/api/admin/visits/log?date=${today()}`, { token: admin.token });
    expect(res.data.visits[0]).toMatchObject({ customer: { _id: customer.id, name: 'Akua Boateng' }, signedIn: false, guest: null });

    const stats = await call(adminVisits.GET, 'GET', '/api/admin/visits', { token: admin.token });
    expect(stats.data.people).toEqual({ customers: 1, guests: 0, anonymous: 0 });
  });
});
