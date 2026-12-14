import { userAgent } from 'next/server';
import { Types } from 'mongoose';
import { cleanPath, scrub } from './errorLog';
import { MAX_VISIT_PAGES, Order, Visit, type DeviceType, type IVisit } from './models';
import { VISIT_IDLE_MINUTES } from '@/src/lib/visits';

// Records storefront visits for the admin Visitors page, and sums them up.
//
// Days are Ghana days. Ghana is on GMT all year (no daylight saving), so a
// UTC calendar day is a Ghana calendar day.

const DAY_MS = 24 * 60 * 60 * 1000;

export const isVisitId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(value);

// ---------------------------------------------------------------------------
// The device

const OS_NAMES: Record<string, string> = { 'Mac OS': 'macOS', 'Chromium OS': 'ChromeOS' };
// Brands whose model numbers don't say who makes them
const MODEL_BRANDS: [RegExp, string][] = [
  [/^SM-/i, 'Samsung'],
  [/^(CPH|PH[A-Z])\d/i, 'OPPO'],
  [/^RMX\d/i, 'realme'],
  [/^V\d{4}/i, 'vivo'],
];

// A model name from the browser: letters, digits and a little punctuation only
const cleanModel = (value: unknown) => {
  if (typeof value !== 'string') return undefined;
  const model = value.replace(/[^\w\s().+/-]/g, '').trim().slice(0, 60);
  // Chrome hides the real model behind a "K" in its user agent
  return model.length > 1 ? model : undefined;
};

export type DeviceInfo = {
  isBot: boolean;
  deviceType: DeviceType;
  deviceName: string;
  os?: string;
  browser?: string;
};

// Works out the device from the request's user agent. `hintedModel` is the
// phone model the browser reported itself, which Chrome on Android leaves out
// of its user agent.
export function describeDevice(headers: Headers, hintedModel?: unknown): DeviceInfo {
  const ua = userAgent({ headers });
  const rawUa = headers.get('user-agent') || '';
  const isBot = ua.isBot || !rawUa || /bot|crawl|spider|headless|lighthouse|pagespeed|prerender|preview/i.test(rawUa);

  const deviceType: DeviceType =
    ua.device.type === 'mobile' || ua.device.type === 'tablet'
      ? ua.device.type
      : ua.device.type
        ? 'other'
        : 'desktop';
  const os = ua.os.name ? (OS_NAMES[ua.os.name] ?? ua.os.name) : undefined;
  const model = cleanModel(hintedModel) ?? cleanModel(ua.device.model);
  const vendor = ua.device.vendor ?? MODEL_BRANDS.find(([pattern]) => model && pattern.test(model))?.[1];

  let deviceName: string;
  if (model) {
    deviceName = vendor && !model.toLowerCase().startsWith(vendor.toLowerCase()) ? `${vendor} ${model}` : model;
  } else if (deviceType === 'desktop') {
    deviceName = os === 'macOS' ? 'Mac' : os === 'ChromeOS' ? 'Chromebook' : `${os ?? 'Unknown'} computer`;
  } else {
    const kind = deviceType === 'mobile' ? 'phone' : deviceType === 'tablet' ? 'tablet' : 'device';
    deviceName = `${vendor ?? os ?? 'Unknown'} ${kind}`;
  }

  return {
    isBot,
    deviceType,
    deviceName: deviceName.slice(0, 80),
    os: os ? `${os}${ua.os.version ? ` ${ua.os.version}` : ''}`.slice(0, 40) : undefined,
    browser: ua.browser.name?.slice(0, 40),
  };
}

// ---------------------------------------------------------------------------
// Where the visitor came from

const SOURCES: [RegExp, string][] = [
  [/(^|\.)instagram\.com$|^ig$|^instagram$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.me|fb\.com)$|^fb$|^facebook$/, 'Facebook'],
  [/(^|\.)tiktok\.com$|^tiktok$|^tt$/, 'TikTok'],
  [/(^|\.)whatsapp\.com$|^wa\.me$|^whatsapp$|^wa$/, 'WhatsApp'],
  [/(^|\.)snapchat\.com$|^snapchat$/, 'Snapchat'],
  [/^t\.co$|(^|\.)(twitter|x)\.com$|^twitter$|^x$/, 'X (Twitter)'],
  [/(^|\.)youtube\.com$|^youtu\.be$|^youtube$/, 'YouTube'],
  [/(^|\.)pinterest\.[a-z.]+$|^pinterest$/, 'Pinterest'],
  [/(^|\.)google\.[a-z.]+$|^google$/, 'Google'],
  [/(^|\.)bing\.com$|^bing$/, 'Bing'],
];

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return undefined;
  }
};

// A friendly name for where a visit came from: the link's utm_source if it has
// one, otherwise the site the visitor followed a link on. Undefined for direct
// visits and for links within the store itself.
export function visitSource(referrer: unknown, utmSource: unknown, ownHost: string | null): string | undefined {
  const tag = typeof utmSource === 'string' ? utmSource.trim().toLowerCase().slice(0, 40) : '';
  if (tag) return SOURCES.find(([pattern]) => pattern.test(tag))?.[1] ?? scrub(tag);

  if (typeof referrer !== 'string' || !referrer) return undefined;
  const host = hostOf(referrer.slice(0, 500));
  if (!host) return undefined;
  if (ownHost && host === ownHost.toLowerCase().split(':')[0].replace(/^www\./, '')) return undefined;
  return SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? host.slice(0, 60);
}

// The city and country Vercel works out from the visitor's IP address. The
// address itself is never stored.
const location = (headers: Headers) => {
  const country = headers.get('x-vercel-ip-country')?.trim().toUpperCase();
  let city = headers.get('x-vercel-ip-city')?.trim();
  try {
    city = city ? decodeURIComponent(city) : undefined;
  } catch {
    city = undefined;
  }
  return {
    country: country && /^[A-Z]{2}$/.test(country) ? country : undefined,
    city: city ? city.slice(0, 80) : undefined,
  };
};

// ---------------------------------------------------------------------------
// Recording

export type PageViewInput = {
  sessionId: string;
  visitorId: string;
  path: unknown;
  referrer?: unknown;
  utmSource?: unknown;
  model?: unknown;
  userId?: string;
};

// Counts a page view, starting the visit if it's the first. Returns whether it
// was recorded: admin and API pages, and bots, aren't.
export async function recordPageView(headers: Headers, input: PageViewInput): Promise<boolean> {
  const path = cleanPath(input.path);
  if (!path || !path.startsWith('/') || /^\/(admin|api)(\/|$)/.test(path)) return false;

  const device = describeDevice(headers, input.model);
  if (device.isBot) return false;

  const now = new Date();
  const update = {
    $inc: { pageViews: 1 },
    $set: { lastSeenAt: now, ...(input.userId ? { user: new Types.ObjectId(input.userId) } : {}) },
    $push: { pages: { $each: [{ path, at: now }], $slice: -MAX_VISIT_PAGES } },
  };

  // A page in a visit that has already started
  if (await Visit.findOneAndUpdate({ sessionId: input.sessionId }, update)) return true;

  // The first page of a new visit
  const ownHost = headers.get('x-forwarded-host') || headers.get('host');
  const source = visitSource(input.referrer, input.utmSource, ownHost);
  const { country, city } = location(headers);
  const returning = !!(await Visit.exists({ visitorId: input.visitorId }));
  const start: Partial<IVisit> = {
    sessionId: input.sessionId,
    visitorId: input.visitorId,
    returning,
    startedAt: now,
    landingPage: path,
    deviceType: device.deviceType,
    deviceName: device.deviceName,
    ...(source ? { source } : {}),
    ...(device.os ? { os: device.os } : {}),
    ...(device.browser ? { browser: device.browser } : {}),
    ...(country ? { country } : {}),
    ...(city ? { city } : {}),
  };

  try {
    await Visit.updateOne({ sessionId: input.sessionId }, { ...update, $setOnInsert: start }, { upsert: true });
  } catch (error) {
    // Two first pages at once: the other request started the visit, so add to it
    if ((error as { code?: number }).code !== 11000) throw error;
    await Visit.updateOne({ sessionId: input.sessionId }, update);
  }
  return true;
}

// The visitor is still on the site (e.g. reading a page before leaving it), so
// the visit lasted until now. A visit idle past the limit has ended and stays
// as it was.
export async function recordActivity(sessionId: string) {
  const now = new Date();
  await Visit.updateOne(
    { sessionId, lastSeenAt: { $gte: new Date(now.getTime() - VISIT_IDLE_MINUTES * 60 * 1000) } },
    { $set: { lastSeenAt: now } },
  );
}

// ---------------------------------------------------------------------------
// Summaries for the admin Visitors page

export const VISIT_RANGES = [7, 14, 30, 90] as const;

const startOfDay = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const dayKey = (date: Date) => date.toISOString().slice(0, 10);

type Count = { _id: string | null; visits: number };

export async function visitStats(days: number, now = new Date()) {
  const today = startOfDay(now);
  const from = new Date(today.getTime() - (days - 1) * DAY_MS);

  const [[result], peopleRows] = await Promise.all([
    Visit.aggregate([
      { $match: { startedAt: { $gte: from } } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: '$visitorId',
                visits: { $sum: 1 },
                pageViews: { $sum: '$pageViews' },
                returningVisits: { $sum: { $cond: ['$returning', 1, 0] } },
                bounces: { $sum: { $cond: [{ $lte: ['$pageViews', 1] }, 1, 0] } },
                duration: { $sum: { $subtract: ['$lastSeenAt', '$startedAt'] } },
              },
            },
            {
              $group: {
                _id: null,
                visitors: { $sum: 1 },
                visits: { $sum: '$visits' },
                pageViews: { $sum: '$pageViews' },
                returningVisits: { $sum: '$returningVisits' },
                bounces: { $sum: '$bounces' },
                duration: { $sum: '$duration' },
              },
            },
          ],
          daily: [
            {
              $group: {
                _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } }, visitor: '$visitorId' },
                visits: { $sum: 1 },
                pageViews: { $sum: '$pageViews' },
              },
            },
            { $group: { _id: '$_id.day', visitors: { $sum: 1 }, visits: { $sum: '$visits' }, pageViews: { $sum: '$pageViews' } } },
          ],
          devices: [{ $group: { _id: '$deviceType', visits: { $sum: 1 } } }, { $sort: { visits: -1 } }],
          deviceNames: [{ $group: { _id: '$deviceName', visits: { $sum: 1 } } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 8 }],
          sources: [{ $group: { _id: '$source', visits: { $sum: 1 } } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 8 }],
          countries: [{ $group: { _id: '$country', visits: { $sum: 1 } } }, { $sort: { visits: -1, _id: 1 } }, { $limit: 8 }],
          pages: [
            { $unwind: '$pages' },
            { $match: { 'pages.at': { $gte: from } } },
            { $group: { _id: '$pages.path', visits: { $sum: 1 } } },
            { $sort: { visits: -1, _id: 1 } },
            { $limit: 8 },
          ],
        },
      },
    ]),

    // Who the visits were from: signed in, or from a browser a customer or a
    // guest has ordered from (see whoVisited), or not known
    Visit.aggregate([
      { $match: { startedAt: { $gte: from } } },
      {
        $lookup: {
          from: Order.collection.name,
          localField: 'visitorId',
          foreignField: 'visitorId',
          pipeline: [{ $project: { user: 1 } }],
          as: 'orders',
        },
      },
      {
        $group: {
          _id: {
            $switch: {
              branches: [
                { case: { $gt: ['$user', null] }, then: 'customer' },
                { case: { $gt: [{ $size: { $filter: { input: '$orders', cond: { $gt: ['$$this.user', null] } } } }, 0] }, then: 'customer' },
                { case: { $gt: [{ $size: '$orders' }, 0] }, then: 'guest' },
              ],
              default: 'anonymous',
            },
          },
          visits: { $sum: 1 },
        },
      },
    ]),
  ]);

  const people = { customers: 0, guests: 0, anonymous: 0 };
  for (const row of peopleRows as Count[]) {
    if (row._id === 'customer') people.customers = row.visits;
    else if (row._id === 'guest') people.guests = row.visits;
    else people.anonymous += row.visits;
  }

  const totals = result.totals[0] ?? { visitors: 0, visits: 0, pageViews: 0, returningVisits: 0, bounces: 0, duration: 0 };
  const byDay = new Map<string, { visits: number; visitors: number; pageViews: number }>(
    result.daily.map((d: { _id: string; visits: number; visitors: number; pageViews: number }) => [
      d._id,
      { visits: d.visits, visitors: d.visitors, pageViews: d.pageViews },
    ]),
  );
  // Every day in the range, including days nobody visited
  const daily = Array.from({ length: days }, (_, i) => {
    const date = dayKey(new Date(from.getTime() + i * DAY_MS));
    return { date, ...(byDay.get(date) ?? { visits: 0, visitors: 0, pageViews: 0 }) };
  });

  const list = (rows: Count[], key: string) => rows.map((row) => ({ [key]: row._id ?? null, visits: row.visits }));

  return {
    days,
    from: dayKey(from),
    to: dayKey(today),
    totals: {
      visits: totals.visits,
      visitors: totals.visitors,
      pageViews: totals.pageViews,
      returningVisits: totals.returningVisits,
      bounces: totals.bounces,
      avgDurationSeconds: totals.visits ? Math.round(totals.duration / totals.visits / 1000) : 0,
    },
    today: daily[daily.length - 1],
    daily,
    devices: list(result.devices, 'type'),
    deviceNames: list(result.deviceNames, 'name'),
    sources: list(result.sources, 'source'),
    countries: list(result.countries, 'country'),
    people,
    pages: result.pages.map((row: Count) => ({ path: row._id, views: row.visits })),
  };
}

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export const VISIT_LOG_PAGE_SIZE = 50;

type Customer = { _id: string; name: string };
// A guest buyer: the name they checked out with, and what to search orders for
type GuestBuyer = { name: string; search: string };

const asCustomer = (user: unknown): Customer | null =>
  user && typeof user === 'object' && 'name' in user && '_id' in user
    ? { _id: String(user._id), name: String(user.name) }
    : null;

// Who each browser belongs to, from the orders placed on it: a customer
// account if any order was theirs (e.g. a guest order they later claimed),
// otherwise the latest guest buyer's checkout details. Every visit from that
// browser gets their name, including the ones before they ordered.
export async function whoVisited(visitorIds: string[]) {
  const people = new Map<string, { customer: Customer | null; guest: GuestBuyer | null }>();
  if (visitorIds.length === 0) return people;

  const orders = await Order.find({ visitorId: { $in: visitorIds } })
    .select('visitorId user contact guest orderNumber createdAt')
    .sort({ createdAt: -1 })
    .populate('user', 'name')
    .lean();

  for (const order of orders) {
    if (!order.visitorId) continue;
    const entry = people.get(order.visitorId) ?? { customer: null, guest: null };
    const customer = asCustomer(order.user);
    if (customer) entry.customer ??= customer;
    else if (!entry.guest) {
      const details = { ...order.guest, ...order.contact };
      entry.guest = {
        name: (details.name || '').trim() || 'Guest buyer',
        search: (details.email || details.phone || order.orderNumber || '').trim(),
      };
    }
    people.set(order.visitorId, entry);
  }
  return people;
}

// The visits that started on one day, latest first
export async function visitLog(day: string, page = 1) {
  const from = new Date(`${day}T00:00:00Z`);
  const filter = { startedAt: { $gte: from, $lt: new Date(from.getTime() + DAY_MS) } };
  const [total, visits] = await Promise.all([
    Visit.countDocuments(filter),
    Visit.find(filter, '-sessionId -__v')
      .sort({ startedAt: -1 })
      .skip((page - 1) * VISIT_LOG_PAGE_SIZE)
      .limit(VISIT_LOG_PAGE_SIZE)
      .populate('user', 'name')
      .lean(),
  ]);

  // Visits made while signed out may still be from someone who has ordered
  const unnamed = [...new Set(visits.filter((visit) => !asCustomer(visit.user)).map((visit) => visit.visitorId))];
  const people = await whoVisited(unnamed);

  return {
    date: day,
    page,
    pageSize: VISIT_LOG_PAGE_SIZE,
    total,
    visits: visits.map(({ visitorId, user, ...visit }) => {
      const known = people.get(visitorId);
      const customer = asCustomer(user) ?? known?.customer ?? null;
      return {
        ...visit,
        // A short label, so an admin can spot the same browser coming back
        visitor: visitorId.replace(/-/g, '').slice(0, 6).toUpperCase(),
        customer,
        // Whether the customer was signed in, or is known from an order placed on this browser
        signedIn: !!asCustomer(user),
        guest: customer ? null : (known?.guest ?? null),
      };
    }),
  };
}
