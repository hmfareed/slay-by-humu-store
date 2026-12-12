import mongoose, { Types } from 'mongoose';
import { connectDB } from './db';
import { HttpError } from './http';
import { StoreSettings, type ISettingsChangeEntry, type ISettingsFieldChange } from './models';
import { getPaystackSecret } from './paystack';
import { getRedis } from './redis';
import { EMAIL_REGEX, GHANA_REGIONS, isValidPhone, matchRegion } from '@/src/lib/checkout';
import { SITE_NAME } from '@/src/lib/site';
import { STORE_WHATSAPP } from '@/src/lib/contact';
import {
  ANNOUNCEMENT_MAX_LINK_LENGTH,
  ANNOUNCEMENT_MAX_TEXT_LENGTH,
  DEFAULT_ANALYTICS,
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_CLOSED_MESSAGE,
  DEFAULT_DELIVERY_REGIONS,
  DEFAULT_PUBLIC_STORE_SETTINGS,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_STORE_SETTINGS,
  isValidAnnouncementLink,
  isValidGaMeasurementId,
  isValidMetaPixelId,
  isValidTikTokPixelId,
  normalizeSocialUrl,
  type AdminStoreSettingsResponse,
  type DeliveryRegionRate,
  type PaystackStatus,
  type PublicStoreSettings,
  type SettingsChangeEntry,
  type StoreAnalyticsConfig,
  type StoreAnnouncementConfig,
  type StoreNotificationsConfig,
  type StoreSettingsData,
  type StoreSocialLinksConfig,
} from '@/src/lib/storeSettings';

export const STORE_SETTINGS_CACHE_KEY = 'sbh:store-settings:v1';
const REDIS_TTL_SECONDS = 300;
const MEMORY_TTL_MS = 30_000;
const MAX_HISTORY_ENTRIES = 50;
const MAX_DELIVERY_FEE = 100_000;

const ALLOWED_FIELDS = new Set([
  'storeName',
  'contactEmail',
  'contactPhone',
  'deliveryRegions',
  'estimatedDeliveryTime',
  'freeDeliveryThreshold',
  'storeOpen',
  'closedMessage',
  'announcement',
  'analytics',
  'socialLinks',
  'notifications',
]);

const ALLOWED_NOTIFICATION_FIELDS = new Set(['newOrder', 'statusUpdate']);
const ALLOWED_ANNOUNCEMENT_FIELDS = new Set(['enabled', 'text', 'link']);
const ALLOWED_ANALYTICS_FIELDS = new Set(['metaPixelId', 'tiktokPixelId', 'gaMeasurementId']);
const ALLOWED_SOCIAL_LINKS_FIELDS = new Set(['instagram', 'tiktok']);
const ALLOWED_REGION_FIELDS = new Set(['region', 'fee']);

type MemoryCacheEntry = {
  dbName: string;
  value: StoreSettingsData;
  expiresAt: number;
};

let memoryCache: MemoryCacheEntry | null = null;

const currentDbName = () => mongoose.connection.name || 'default';

const cloneSettings = (data: StoreSettingsData): StoreSettingsData => ({
  ...data,
  deliveryRegions: data.deliveryRegions.map((r) => ({ ...r })),
  announcement: { ...data.announcement },
  analytics: { ...data.analytics },
  socialLinks: { ...data.socialLinks },
  notifications: { ...data.notifications },
  changeHistory: data.changeHistory.map((entry) => ({
    ...entry,
    changes: entry.changes.map((c) => ({ ...c })),
  })),
});

export function toPublicStoreSettings(settings: StoreSettingsData): PublicStoreSettings {
  return {
    storeName: settings.storeName,
    contactEmail: settings.contactEmail,
    contactPhone: settings.contactPhone,
    deliveryRegions: settings.deliveryRegions.map((r) => ({ region: r.region, fee: r.fee })),
    estimatedDeliveryTime: settings.estimatedDeliveryTime,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
    storeOpen: settings.storeOpen,
    closedMessage: settings.closedMessage,
    announcement: { ...settings.announcement },
    analytics: { ...settings.analytics },
    socialLinks: { ...settings.socialLinks },
  };
}

export function getPaystackStatus(): PaystackStatus {
  const secret = getPaystackSecret();
  if (!secret) return { connected: false, mode: 'unconfigured' };
  if (secret.startsWith('sk_test_')) return { connected: true, mode: 'test' };
  return { connected: true, mode: 'live' };
}

// Normalizes either a current or legacy StoreSettings document into clean, secret-free StoreSettingsData.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeRawSettings(raw: Record<string, any> | null | undefined): StoreSettingsData {
  if (!raw || typeof raw !== 'object') return cloneSettings(DEFAULT_STORE_SETTINGS);

  const legacyFee =
    typeof raw.deliveryFee === 'number' && Number.isFinite(raw.deliveryFee) && raw.deliveryFee >= 0
      ? Math.round(raw.deliveryFee * 100) / 100
      : 0;

  let deliveryRegions: DeliveryRegionRate[] = [];
  if (Array.isArray(raw.deliveryRegions)) {
    const seen = new Set<string>();
    for (const item of raw.deliveryRegions) {
      if (typeof item === 'string') {
        const canonical = matchRegion(item);
        if (canonical && !seen.has(canonical)) {
          seen.add(canonical);
          deliveryRegions.push({ region: canonical, fee: legacyFee });
        }
      } else if (item && typeof item === 'object' && typeof item.region === 'string') {
        const canonical = matchRegion(item.region);
        const fee =
          typeof item.fee === 'number' && Number.isFinite(item.fee) && item.fee >= 0
            ? Math.round(item.fee * 100) / 100
            : 0;
        if (canonical && !seen.has(canonical)) {
          seen.add(canonical);
          deliveryRegions.push({ region: canonical, fee });
        }
      }
    }
  }
  if (deliveryRegions.length === 0) {
    deliveryRegions = DEFAULT_DELIVERY_REGIONS.map((r) => ({ ...r }));
  }

  const rawHistory = Array.isArray(raw.changeHistory) ? raw.changeHistory : [];
  const changeHistory: SettingsChangeEntry[] = rawHistory
    .filter((entry) => entry && typeof entry === 'object' && Array.isArray(entry.changes))
    .slice(0, MAX_HISTORY_ENTRIES)
    .map((entry) => ({
      changedBy: String(entry.changedBy ?? ''),
      changedByName: typeof entry.changedByName === 'string' ? entry.changedByName : 'Admin',
      changedAt:
        entry.changedAt instanceof Date
          ? entry.changedAt.toISOString()
          : typeof entry.changedAt === 'string'
            ? entry.changedAt
            : new Date(0).toISOString(),
      changes: entry.changes.map((c: ISettingsFieldChange) => ({
        field: String(c.field ?? ''),
        from: c.from,
        to: c.to,
      })),
    }));

  const storeName = typeof raw.storeName === 'string' && raw.storeName.trim() ? raw.storeName.trim() : SITE_NAME;
  const contactEmail = typeof raw.contactEmail === 'string' ? raw.contactEmail.trim().toLowerCase() : '';
  const contactPhone =
    typeof raw.contactPhone === 'string' && raw.contactPhone.trim() ? raw.contactPhone.trim() : STORE_WHATSAPP;
  const estimatedDeliveryTime =
    typeof raw.estimatedDeliveryTime === 'string' && raw.estimatedDeliveryTime.trim()
      ? raw.estimatedDeliveryTime.trim()
      : '3-5 business days';
  const freeDeliveryThreshold =
    typeof raw.freeDeliveryThreshold === 'number' &&
    Number.isFinite(raw.freeDeliveryThreshold) &&
    raw.freeDeliveryThreshold > 0
      ? Math.round(raw.freeDeliveryThreshold * 100) / 100
      : 0;
  const storeOpen = typeof raw.storeOpen === 'boolean' ? raw.storeOpen : true;
  const closedMessage =
    typeof raw.closedMessage === 'string' && raw.closedMessage.trim()
      ? raw.closedMessage.trim()
      : DEFAULT_CLOSED_MESSAGE;

  const rawAnnouncement =
    raw.announcement && typeof raw.announcement === 'object' ? raw.announcement : DEFAULT_ANNOUNCEMENT;
  const rawAnnouncementLink =
    typeof rawAnnouncement.link === 'string' ? rawAnnouncement.link.trim() : '';
  const announcement: StoreAnnouncementConfig = {
    enabled: typeof rawAnnouncement.enabled === 'boolean' ? rawAnnouncement.enabled : false,
    text: typeof rawAnnouncement.text === 'string' ? rawAnnouncement.text.trim() : '',
    link: isValidAnnouncementLink(rawAnnouncementLink) ? rawAnnouncementLink : '',
  };

  const rawAnalytics =
    raw.analytics && typeof raw.analytics === 'object' ? raw.analytics : DEFAULT_ANALYTICS;
  const rawMeta = typeof rawAnalytics.metaPixelId === 'string' ? rawAnalytics.metaPixelId.trim() : '';
  const rawTikTok = typeof rawAnalytics.tiktokPixelId === 'string' ? rawAnalytics.tiktokPixelId.trim().toUpperCase() : '';
  const rawGa = typeof rawAnalytics.gaMeasurementId === 'string' ? rawAnalytics.gaMeasurementId.trim().toUpperCase() : '';
  const analytics: StoreAnalyticsConfig = {
    metaPixelId: isValidMetaPixelId(rawMeta) ? rawMeta : '',
    tiktokPixelId: isValidTikTokPixelId(rawTikTok) ? rawTikTok : '',
    gaMeasurementId: isValidGaMeasurementId(rawGa) ? rawGa : '',
  };

  const rawSocialLinks =
    raw.socialLinks && typeof raw.socialLinks === 'object' ? raw.socialLinks : DEFAULT_SOCIAL_LINKS;
  const rawInstagram = typeof rawSocialLinks.instagram === 'string' ? rawSocialLinks.instagram : '';
  const rawTikTokLink = typeof rawSocialLinks.tiktok === 'string' ? rawSocialLinks.tiktok : '';
  const socialLinks: StoreSocialLinksConfig = {
    instagram: normalizeSocialUrl('instagram', rawInstagram) ?? '',
    tiktok: normalizeSocialUrl('tiktok', rawTikTokLink) ?? '',
  };

  const notifications: StoreNotificationsConfig = {
    newOrder: typeof raw.notifications?.newOrder === 'boolean' ? raw.notifications.newOrder : true,
    statusUpdate: typeof raw.notifications?.statusUpdate === 'boolean' ? raw.notifications.statusUpdate : true,
  };

  const updatedAt =
    raw.updatedAt instanceof Date
      ? raw.updatedAt.toISOString()
      : typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : undefined;

  return {
    storeName,
    contactEmail,
    contactPhone,
    deliveryRegions,
    estimatedDeliveryTime,
    freeDeliveryThreshold,
    storeOpen,
    closedMessage,
    announcement,
    analytics,
    socialLinks,
    notifications,
    changeHistory,
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export async function invalidateStoreSettingsCache(): Promise<void> {
  memoryCache = null;
  const redis = getRedis();
  if (redis) {
    try {
      await redis.del(STORE_SETTINGS_CACHE_KEY);
    } catch (error) {
      console.error('Failed to invalidate store settings Redis cache:', error);
    }
  }
}

// Single server source of truth for store settings.
// Cached in Redis (when configured) and in-process memory. Falls back safely to defaults on error.
export async function getStoreSettings(): Promise<StoreSettingsData> {
  const dbName = currentDbName();
  if (memoryCache && memoryCache.dbName === dbName && memoryCache.expiresAt > Date.now()) {
    return cloneSettings(memoryCache.value);
  }

  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<StoreSettingsData>(STORE_SETTINGS_CACHE_KEY);
      if (cached && typeof cached === 'object') {
        const normalized = normalizeRawSettings(cached);
        memoryCache = { dbName, value: normalized, expiresAt: Date.now() + MEMORY_TTL_MS };
        return cloneSettings(normalized);
      }
    } catch (error) {
      console.error('Store settings Redis read failed; falling back to database:', error);
    }
  }

  try {
    await connectDB();
    // Use the raw collection or lean query so legacy string[] deliveryRegions never fail schema casting on read
    const raw = await StoreSettings.collection.findOne({});
    const normalized = normalizeRawSettings(raw as Record<string, unknown> | null);

    memoryCache = { dbName: currentDbName(), value: normalized, expiresAt: Date.now() + MEMORY_TTL_MS };
    if (redis) {
      try {
        await redis.set(STORE_SETTINGS_CACHE_KEY, normalized, { ex: REDIS_TTL_SECONDS });
      } catch (error) {
        console.error('Store settings Redis write failed:', error);
      }
    }
    return cloneSettings(normalized);
  } catch (error) {
    console.error('Failed to load store settings from database; using safe defaults:', error);
    return cloneSettings(DEFAULT_STORE_SETTINGS);
  }
}

export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  try {
    return toPublicStoreSettings(await getStoreSettings());
  } catch {
    return {
      ...DEFAULT_PUBLIC_STORE_SETTINGS,
      deliveryRegions: DEFAULT_PUBLIC_STORE_SETTINGS.deliveryRegions.map((r) => ({ ...r })),
      announcement: { ...DEFAULT_ANNOUNCEMENT },
      analytics: { ...DEFAULT_ANALYTICS },
      socialLinks: { ...DEFAULT_SOCIAL_LINKS },
    };
  }
}

export async function getAdminStoreSettings(): Promise<AdminStoreSettingsResponse> {
  const settings = await getStoreSettings();
  return {
    ...settings,
    paystackStatus: getPaystackStatus(),
  };
}

export type StoreSettingsPatch = {
  storeName?: string;
  contactEmail?: string;
  contactPhone?: string;
  deliveryRegions?: DeliveryRegionRate[];
  estimatedDeliveryTime?: string;
  freeDeliveryThreshold?: number;
  storeOpen?: boolean;
  closedMessage?: string;
  announcement?: Partial<StoreAnnouncementConfig>;
  analytics?: Partial<StoreAnalyticsConfig>;
  socialLinks?: Partial<StoreSocialLinksConfig>;
  notifications?: Partial<StoreNotificationsConfig>;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

// Strictly validates a PUT /api/admin/settings body. Rejects unknown fields and invalid types/ranges.
export function validateStoreSettingsPatch(body: unknown): StoreSettingsPatch {
  if (!isPlainObject(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }

  const keys = Object.keys(body);
  if (keys.length === 0) {
    throw new HttpError(400, 'No settings fields provided');
  }

  const unknown = keys.filter((key) => !ALLOWED_FIELDS.has(key));
  if (unknown.length > 0) {
    throw new HttpError(400, `Unknown setting field(s): ${unknown.join(', ')}`);
  }

  const patch: StoreSettingsPatch = {};

  if ('storeName' in body) {
    if (typeof body.storeName !== 'string') throw new HttpError(400, 'Store name must be a string');
    const trimmed = body.storeName.trim();
    if (!trimmed) throw new HttpError(400, 'Store name is required');
    if (trimmed.length > 100) throw new HttpError(400, 'Store name must be 100 characters or fewer');
    patch.storeName = trimmed;
  }

  if ('contactEmail' in body) {
    if (typeof body.contactEmail !== 'string') throw new HttpError(400, 'Contact email must be a string');
    const trimmed = body.contactEmail.trim().toLowerCase();
    if (trimmed.length > 254) throw new HttpError(400, 'Contact email is too long');
    if (trimmed && !EMAIL_REGEX.test(trimmed)) {
      throw new HttpError(400, 'Please enter a valid contact email address');
    }
    patch.contactEmail = trimmed;
  }

  if ('contactPhone' in body) {
    if (typeof body.contactPhone !== 'string') throw new HttpError(400, 'WhatsApp / contact phone must be a string');
    const trimmed = body.contactPhone.trim();
    if (!trimmed) throw new HttpError(400, 'WhatsApp / contact phone is required');
    if (trimmed.length > 30 || !isValidPhone(trimmed)) {
      throw new HttpError(400, 'Please enter a valid phone number');
    }
    patch.contactPhone = trimmed;
  }

  if ('deliveryRegions' in body) {
    if (!Array.isArray(body.deliveryRegions)) {
      throw new HttpError(400, 'Delivery regions must be a list');
    }
    if (body.deliveryRegions.length === 0) {
      throw new HttpError(400, 'Select at least one delivery region');
    }

    const seen = new Set<string>();
    const validated: DeliveryRegionRate[] = [];
    for (const item of body.deliveryRegions) {
      if (!isPlainObject(item)) {
        throw new HttpError(400, 'Each delivery region must include a region name and fee');
      }
      const extraKeys = Object.keys(item).filter((k) => !ALLOWED_REGION_FIELDS.has(k));
      if (extraKeys.length > 0) {
        throw new HttpError(400, `Unknown delivery region field(s): ${extraKeys.join(', ')}`);
      }
      if (typeof item.region !== 'string' || !item.region.trim()) {
        throw new HttpError(400, 'Region name must be a non-empty string');
      }
      const trimmedName = item.region.trim();
      const canonical = GHANA_REGIONS.find((r) => r.toLowerCase() === trimmedName.toLowerCase());
      if (!canonical) {
        throw new HttpError(400, `Unsupported delivery region: ${trimmedName}`);
      }
      if (seen.has(canonical)) {
        throw new HttpError(400, `Duplicate delivery region: ${canonical}`);
      }
      seen.add(canonical);

      if (typeof item.fee !== 'number' || !Number.isFinite(item.fee)) {
        throw new HttpError(400, `Delivery fee for ${canonical} must be a valid number`);
      }
      if (item.fee < 0) {
        throw new HttpError(400, `Delivery fee for ${canonical} cannot be negative`);
      }
      if (item.fee > MAX_DELIVERY_FEE) {
        throw new HttpError(400, `Delivery fee for ${canonical} exceeds the maximum allowed amount`);
      }

      validated.push({
        region: canonical,
        fee: Math.round(item.fee * 100) / 100,
      });
    }
    // Keep a consistent alphabetical order matching GHANA_REGIONS
    const order = new Map<string, number>(GHANA_REGIONS.map((r, i) => [r, i]));
    validated.sort((a, b) => (order.get(a.region) ?? 0) - (order.get(b.region) ?? 0));
    patch.deliveryRegions = validated;
  }

  if ('estimatedDeliveryTime' in body) {
    if (typeof body.estimatedDeliveryTime !== 'string') {
      throw new HttpError(400, 'Estimated delivery time must be a string');
    }
    const trimmed = body.estimatedDeliveryTime.trim();
    if (trimmed.length > 120) {
      throw new HttpError(400, 'Estimated delivery time must be 120 characters or fewer');
    }
    patch.estimatedDeliveryTime = trimmed;
  }

  if ('freeDeliveryThreshold' in body) {
    if (typeof body.freeDeliveryThreshold !== 'number' || !Number.isFinite(body.freeDeliveryThreshold)) {
      throw new HttpError(400, 'Free delivery threshold must be a valid number');
    }
    if (body.freeDeliveryThreshold < 0) {
      throw new HttpError(400, 'Free delivery threshold cannot be negative');
    }
    if (body.freeDeliveryThreshold > 1_000_000) {
      throw new HttpError(400, 'Free delivery threshold exceeds the maximum allowed amount');
    }
    patch.freeDeliveryThreshold = Math.round(body.freeDeliveryThreshold * 100) / 100;
  }

  if ('storeOpen' in body) {
    if (typeof body.storeOpen !== 'boolean') {
      throw new HttpError(400, 'Store open setting must be true or false');
    }
    patch.storeOpen = body.storeOpen;
  }

  if ('closedMessage' in body) {
    if (typeof body.closedMessage !== 'string') {
      throw new HttpError(400, 'Closed message must be a string');
    }
    const trimmed = body.closedMessage.trim();
    if (trimmed.length > 500) {
      throw new HttpError(400, 'Closed message must be 500 characters or fewer');
    }
    patch.closedMessage = trimmed || DEFAULT_CLOSED_MESSAGE;
  }

  if ('announcement' in body) {
    if (!isPlainObject(body.announcement)) {
      throw new HttpError(400, 'Announcement settings must be an object');
    }
    const annKeys = Object.keys(body.announcement);
    if (annKeys.length === 0) {
      throw new HttpError(400, 'Provide at least one announcement setting');
    }
    const unknownAnn = annKeys.filter((k) => !ALLOWED_ANNOUNCEMENT_FIELDS.has(k));
    if (unknownAnn.length > 0) {
      throw new HttpError(400, `Unknown announcement setting(s): ${unknownAnn.join(', ')}`);
    }
    const annPatch: Partial<StoreAnnouncementConfig> = {};
    if ('enabled' in body.announcement) {
      if (typeof body.announcement.enabled !== 'boolean') {
        throw new HttpError(400, 'announcement.enabled must be true or false');
      }
      annPatch.enabled = body.announcement.enabled;
    }
    if ('text' in body.announcement) {
      if (typeof body.announcement.text !== 'string') {
        throw new HttpError(400, 'Announcement text must be a string');
      }
      const trimmed = body.announcement.text.trim();
      if (trimmed.length > ANNOUNCEMENT_MAX_TEXT_LENGTH) {
        throw new HttpError(
          400,
          `Announcement text must be ${ANNOUNCEMENT_MAX_TEXT_LENGTH} characters or fewer`,
        );
      }
      annPatch.text = trimmed;
    }
    if ('link' in body.announcement) {
      if (typeof body.announcement.link !== 'string') {
        throw new HttpError(400, 'Announcement link must be a string');
      }
      const trimmed = body.announcement.link.trim();
      if (trimmed.length > ANNOUNCEMENT_MAX_LINK_LENGTH) {
        throw new HttpError(
          400,
          `Announcement link must be ${ANNOUNCEMENT_MAX_LINK_LENGTH} characters or fewer`,
        );
      }
      if (!isValidAnnouncementLink(trimmed)) {
        throw new HttpError(
          400,
          'Announcement link must be a relative storefront path (e.g. /products) or an https:// URL',
        );
      }
      annPatch.link = trimmed;
    }
    patch.announcement = annPatch;
  }

  if ('analytics' in body) {
    if (!isPlainObject(body.analytics)) {
      throw new HttpError(400, 'Analytics settings must be an object');
    }
    const keys = Object.keys(body.analytics);
    if (keys.length === 0) {
      throw new HttpError(400, 'Provide at least one analytics setting');
    }
    const unknownKeys = keys.filter((k) => !ALLOWED_ANALYTICS_FIELDS.has(k));
    if (unknownKeys.length > 0) {
      throw new HttpError(400, `Unknown analytics setting(s): ${unknownKeys.join(', ')}`);
    }
    const analyticsPatch: Partial<StoreAnalyticsConfig> = {};
    if ('metaPixelId' in body.analytics) {
      if (typeof body.analytics.metaPixelId !== 'string') {
        throw new HttpError(400, 'Meta Pixel ID must be a string');
      }
      const trimmed = body.analytics.metaPixelId.trim();
      if (!isValidMetaPixelId(trimmed)) {
        throw new HttpError(400, 'Meta Pixel ID must be 5–25 digits (e.g. 123456789012345)');
      }
      analyticsPatch.metaPixelId = trimmed;
    }
    if ('tiktokPixelId' in body.analytics) {
      if (typeof body.analytics.tiktokPixelId !== 'string') {
        throw new HttpError(400, 'TikTok Pixel ID must be a string');
      }
      const trimmed = body.analytics.tiktokPixelId.trim().toUpperCase();
      if (!isValidTikTokPixelId(trimmed)) {
        throw new HttpError(400, 'TikTok Pixel ID must be 10–32 letters and numbers');
      }
      analyticsPatch.tiktokPixelId = trimmed;
    }
    if ('gaMeasurementId' in body.analytics) {
      if (typeof body.analytics.gaMeasurementId !== 'string') {
        throw new HttpError(400, 'Google Analytics Measurement ID must be a string');
      }
      const trimmed = body.analytics.gaMeasurementId.trim().toUpperCase();
      if (!isValidGaMeasurementId(trimmed)) {
        throw new HttpError(400, 'Google Analytics ID must look like G-XXXXXXXXXX');
      }
      analyticsPatch.gaMeasurementId = trimmed;
    }
    patch.analytics = analyticsPatch;
  }

  if ('socialLinks' in body) {
    if (!isPlainObject(body.socialLinks)) {
      throw new HttpError(400, 'Social links must be an object');
    }
    const keys = Object.keys(body.socialLinks);
    if (keys.length === 0) {
      throw new HttpError(400, 'Provide at least one social link');
    }
    const unknownKeys = keys.filter((k) => !ALLOWED_SOCIAL_LINKS_FIELDS.has(k));
    if (unknownKeys.length > 0) {
      throw new HttpError(400, `Unknown social link(s): ${unknownKeys.join(', ')}`);
    }
    const socialPatch: Partial<StoreSocialLinksConfig> = {};
    if ('instagram' in body.socialLinks) {
      if (typeof body.socialLinks.instagram !== 'string') {
        throw new HttpError(400, 'Instagram link must be a string');
      }
      const normalized = normalizeSocialUrl('instagram', body.socialLinks.instagram);
      if (normalized === null) {
        throw new HttpError(400, 'Enter a valid Instagram handle (e.g. @slaybyhumu) or instagram.com URL');
      }
      socialPatch.instagram = normalized;
    }
    if ('tiktok' in body.socialLinks) {
      if (typeof body.socialLinks.tiktok !== 'string') {
        throw new HttpError(400, 'TikTok link must be a string');
      }
      const normalized = normalizeSocialUrl('tiktok', body.socialLinks.tiktok);
      if (normalized === null) {
        throw new HttpError(400, 'Enter a valid TikTok handle (e.g. @slaybyhumu) or tiktok.com URL');
      }
      socialPatch.tiktok = normalized;
    }
    patch.socialLinks = socialPatch;
  }

  if ('notifications' in body) {
    if (!isPlainObject(body.notifications)) {
      throw new HttpError(400, 'Notifications must be an object');
    }
    const notifKeys = Object.keys(body.notifications);
    if (notifKeys.length === 0) {
      throw new HttpError(400, 'Provide at least one notification setting');
    }
    const unknownNotif = notifKeys.filter((k) => !ALLOWED_NOTIFICATION_FIELDS.has(k));
    if (unknownNotif.length > 0) {
      throw new HttpError(400, `Unknown notification setting(s): ${unknownNotif.join(', ')}`);
    }
    const notifPatch: Partial<StoreNotificationsConfig> = {};
    if ('newOrder' in body.notifications) {
      if (typeof body.notifications.newOrder !== 'boolean') {
        throw new HttpError(400, 'notifications.newOrder must be true or false');
      }
      notifPatch.newOrder = body.notifications.newOrder;
    }
    if ('statusUpdate' in body.notifications) {
      if (typeof body.notifications.statusUpdate !== 'boolean') {
        throw new HttpError(400, 'notifications.statusUpdate must be true or false');
      }
      notifPatch.statusUpdate = body.notifications.statusUpdate;
    }
    patch.notifications = notifPatch;
  }

  return patch;
}

function diffSettings(before: StoreSettingsData, patch: StoreSettingsPatch): ISettingsFieldChange[] {
  const changes: ISettingsFieldChange[] = [];

  if (patch.storeName !== undefined && patch.storeName !== before.storeName) {
    changes.push({ field: 'storeName', from: before.storeName, to: patch.storeName });
  }
  if (patch.contactEmail !== undefined && patch.contactEmail !== before.contactEmail) {
    changes.push({ field: 'contactEmail', from: before.contactEmail, to: patch.contactEmail });
  }
  if (patch.contactPhone !== undefined && patch.contactPhone !== before.contactPhone) {
    changes.push({ field: 'contactPhone', from: before.contactPhone, to: patch.contactPhone });
  }
  if (patch.estimatedDeliveryTime !== undefined && patch.estimatedDeliveryTime !== before.estimatedDeliveryTime) {
    changes.push({
      field: 'estimatedDeliveryTime',
      from: before.estimatedDeliveryTime,
      to: patch.estimatedDeliveryTime,
    });
  }
  if (patch.freeDeliveryThreshold !== undefined && patch.freeDeliveryThreshold !== before.freeDeliveryThreshold) {
    changes.push({
      field: 'freeDeliveryThreshold',
      from: before.freeDeliveryThreshold,
      to: patch.freeDeliveryThreshold,
    });
  }
  if (patch.storeOpen !== undefined && patch.storeOpen !== before.storeOpen) {
    changes.push({ field: 'storeOpen', from: before.storeOpen, to: patch.storeOpen });
  }
  if (patch.closedMessage !== undefined && patch.closedMessage !== before.closedMessage) {
    changes.push({ field: 'closedMessage', from: before.closedMessage, to: patch.closedMessage });
  }
  if (patch.deliveryRegions !== undefined) {
    const beforeKey = JSON.stringify(before.deliveryRegions);
    const afterKey = JSON.stringify(patch.deliveryRegions);
    if (beforeKey !== afterKey) {
      changes.push({
        field: 'deliveryRegions',
        from: before.deliveryRegions,
        to: patch.deliveryRegions,
      });
    }
  }
  if (patch.announcement) {
    if (
      patch.announcement.enabled !== undefined &&
      patch.announcement.enabled !== before.announcement.enabled
    ) {
      changes.push({
        field: 'announcement.enabled',
        from: before.announcement.enabled,
        to: patch.announcement.enabled,
      });
    }
    if (
      patch.announcement.text !== undefined &&
      patch.announcement.text !== before.announcement.text
    ) {
      changes.push({
        field: 'announcement.text',
        from: before.announcement.text,
        to: patch.announcement.text,
      });
    }
    if (
      patch.announcement.link !== undefined &&
      patch.announcement.link !== before.announcement.link
    ) {
      changes.push({
        field: 'announcement.link',
        from: before.announcement.link,
        to: patch.announcement.link,
      });
    }
  }
  if (patch.analytics) {
    if (patch.analytics.metaPixelId !== undefined && patch.analytics.metaPixelId !== before.analytics.metaPixelId) {
      changes.push({
        field: 'analytics.metaPixelId',
        from: before.analytics.metaPixelId,
        to: patch.analytics.metaPixelId,
      });
    }
    if (patch.analytics.tiktokPixelId !== undefined && patch.analytics.tiktokPixelId !== before.analytics.tiktokPixelId) {
      changes.push({
        field: 'analytics.tiktokPixelId',
        from: before.analytics.tiktokPixelId,
        to: patch.analytics.tiktokPixelId,
      });
    }
    if (patch.analytics.gaMeasurementId !== undefined && patch.analytics.gaMeasurementId !== before.analytics.gaMeasurementId) {
      changes.push({
        field: 'analytics.gaMeasurementId',
        from: before.analytics.gaMeasurementId,
        to: patch.analytics.gaMeasurementId,
      });
    }
  }
  if (patch.socialLinks) {
    if (patch.socialLinks.instagram !== undefined && patch.socialLinks.instagram !== before.socialLinks.instagram) {
      changes.push({
        field: 'socialLinks.instagram',
        from: before.socialLinks.instagram,
        to: patch.socialLinks.instagram,
      });
    }
    if (patch.socialLinks.tiktok !== undefined && patch.socialLinks.tiktok !== before.socialLinks.tiktok) {
      changes.push({
        field: 'socialLinks.tiktok',
        from: before.socialLinks.tiktok,
        to: patch.socialLinks.tiktok,
      });
    }
  }
  if (patch.notifications) {
    if (
      patch.notifications.newOrder !== undefined &&
      patch.notifications.newOrder !== before.notifications.newOrder
    ) {
      changes.push({
        field: 'notifications.newOrder',
        from: before.notifications.newOrder,
        to: patch.notifications.newOrder,
      });
    }
    if (
      patch.notifications.statusUpdate !== undefined &&
      patch.notifications.statusUpdate !== before.notifications.statusUpdate
    ) {
      changes.push({
        field: 'notifications.statusUpdate',
        from: before.notifications.statusUpdate,
        to: patch.notifications.statusUpdate,
      });
    }
  }

  return changes;
}

export async function updateStoreSettings(
  body: unknown,
  actor: { id: string; name: string },
): Promise<AdminStoreSettingsResponse> {
  const patch = validateStoreSettingsPatch(body);
  await connectDB();

  const existingRaw = await StoreSettings.collection.findOne({});
  const before = normalizeRawSettings(existingRaw as Record<string, unknown> | null);
  const changes = diffSettings(before, patch);

  const nextAnnouncement: StoreAnnouncementConfig = {
    enabled: patch.announcement?.enabled ?? before.announcement.enabled,
    text: patch.announcement?.text ?? before.announcement.text,
    link: patch.announcement?.link ?? before.announcement.link,
  };

  if (nextAnnouncement.enabled && !nextAnnouncement.text) {
    throw new HttpError(400, 'Enter announcement text before enabling the storefront banner');
  }

  const nextAnalytics: StoreAnalyticsConfig = {
    metaPixelId: patch.analytics?.metaPixelId ?? before.analytics.metaPixelId,
    tiktokPixelId: patch.analytics?.tiktokPixelId ?? before.analytics.tiktokPixelId,
    gaMeasurementId: patch.analytics?.gaMeasurementId ?? before.analytics.gaMeasurementId,
  };

  const nextSocialLinks: StoreSocialLinksConfig = {
    instagram: patch.socialLinks?.instagram ?? before.socialLinks.instagram,
    tiktok: patch.socialLinks?.tiktok ?? before.socialLinks.tiktok,
  };

  const nextNotifications: StoreNotificationsConfig = {
    newOrder: patch.notifications?.newOrder ?? before.notifications.newOrder,
    statusUpdate: patch.notifications?.statusUpdate ?? before.notifications.statusUpdate,
  };

  const nextHistory: ISettingsChangeEntry[] = before.changeHistory.map((entry) => ({
    changedBy: Types.ObjectId.isValid(entry.changedBy) ? new Types.ObjectId(entry.changedBy) : new Types.ObjectId(actor.id),
    changedByName: entry.changedByName,
    changedAt: new Date(entry.changedAt),
    changes: entry.changes,
  }));

  if (changes.length > 0) {
    nextHistory.unshift({
      changedBy: new Types.ObjectId(actor.id),
      changedByName: actor.name,
      changedAt: new Date(),
      changes,
    });
  }

  const nextFields = {
    storeName: patch.storeName ?? before.storeName,
    contactEmail: patch.contactEmail ?? before.contactEmail,
    contactPhone: patch.contactPhone ?? before.contactPhone,
    deliveryRegions: patch.deliveryRegions ?? before.deliveryRegions,
    estimatedDeliveryTime: patch.estimatedDeliveryTime ?? before.estimatedDeliveryTime,
    freeDeliveryThreshold: patch.freeDeliveryThreshold ?? before.freeDeliveryThreshold,
    storeOpen: patch.storeOpen ?? before.storeOpen,
    closedMessage: patch.closedMessage ?? before.closedMessage,
    announcement: nextAnnouncement,
    analytics: nextAnalytics,
    socialLinks: nextSocialLinks,
    notifications: nextNotifications,
    changeHistory: nextHistory.slice(0, MAX_HISTORY_ENTRIES),
    updatedAt: new Date(),
  };

  if (existingRaw && existingRaw._id) {
    // Scrub any legacy fields (especially paymentMethods with apiKey) when saving
    await StoreSettings.collection.updateOne(
      { _id: existingRaw._id },
      {
        $set: nextFields,
        $unset: {
          paymentMethods: '',
          deliveryFee: '',
          currency: '',
          currencySymbol: '',
          logo: '',
        },
      },
    );
  } else {
    await StoreSettings.create(nextFields);
  }

  await invalidateStoreSettingsCache();
  return getAdminStoreSettings();
}
