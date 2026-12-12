import { GHANA_REGIONS } from './checkout';
import { SITE_NAME } from './site';
import { STORE_WHATSAPP } from './contact';

export type DeliveryRegionRate = {
  region: string;
  fee: number;
};

export type StoreNotificationsConfig = {
  newOrder: boolean;
  statusUpdate: boolean;
};

export type StoreAnnouncementConfig = {
  enabled: boolean;
  text: string;
  link: string;
};

export type StoreAnalyticsConfig = {
  metaPixelId: string;
  tiktokPixelId: string;
  gaMeasurementId: string;
};

export type StoreSocialLinksConfig = {
  instagram: string;
  tiktok: string;
};

export type PublicStoreSettings = {
  storeName: string;
  contactEmail: string;
  contactPhone: string;
  deliveryRegions: DeliveryRegionRate[];
  estimatedDeliveryTime: string;
  freeDeliveryThreshold: number;
  storeOpen: boolean;
  closedMessage: string;
  announcement: StoreAnnouncementConfig;
  analytics: StoreAnalyticsConfig;
  socialLinks: StoreSocialLinksConfig;
};

export type SettingsFieldChange = {
  field: string;
  from: unknown;
  to: unknown;
};

export type SettingsChangeEntry = {
  changedBy: string;
  changedByName: string;
  changedAt: string;
  changes: SettingsFieldChange[];
};

export type PaystackStatus = {
  connected: boolean;
  mode: 'live' | 'test' | 'unconfigured';
};

export type StoreSettingsData = PublicStoreSettings & {
  notifications: StoreNotificationsConfig;
  changeHistory: SettingsChangeEntry[];
  updatedAt?: string;
};

export type AdminStoreSettingsResponse = StoreSettingsData & {
  paystackStatus: PaystackStatus;
};

export const DEFAULT_CLOSED_MESSAGE =
  'We are temporarily closed for a short break and not accepting new orders right now. Please check back soon!';

export const DEFAULT_ANNOUNCEMENT: StoreAnnouncementConfig = {
  enabled: false,
  text: '',
  link: '',
};

export const DEFAULT_ANALYTICS: StoreAnalyticsConfig = {
  metaPixelId: '',
  tiktokPixelId: '',
  gaMeasurementId: '',
};

export const DEFAULT_SOCIAL_LINKS: StoreSocialLinksConfig = {
  instagram: '',
  tiktok: '',
};

export type SocialPlatform = 'instagram' | 'tiktok';

const SOCIAL_HANDLE_REGEX = /^@?[a-zA-Z0-9._]{1,64}$/;
const SOCIAL_URL_MAX_LENGTH = 300;
const ALLOWED_SOCIAL_HOSTS: Record<SocialPlatform, readonly string[]> = {
  instagram: ['instagram.com', 'www.instagram.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'],
};

/**
 * Normalizes an Instagram or TikTok handle (e.g. "@slaybyhumu") or full URL into a safe https URL.
 * Returns "" when blank, or null when invalid / unsafe.
 */
export function normalizeSocialUrl(platform: SocialPlatform, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > SOCIAL_URL_MAX_LENGTH || /\s/.test(trimmed)) return null;

  if (SOCIAL_HANDLE_REGEX.test(trimmed)) {
    const cleanHandle = trimmed.replace(/^@+/, '');
    if (!cleanHandle) return null;
    return platform === 'instagram'
      ? `https://instagram.com/${cleanHandle}`
      : `https://www.tiktok.com/@${cleanHandle}`;
  }

  try {
    const withProtocol = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_SOCIAL_HOSTS[platform].includes(host)) return null;
    if (!parsed.pathname || parsed.pathname === '/') return null;
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidSocialLink(platform: SocialPlatform, value: string): boolean {
  return normalizeSocialUrl(platform, value) !== null;
}

export const META_PIXEL_ID_REGEX = /^\d{5,25}$/;
export const TIKTOK_PIXEL_ID_REGEX = /^[A-Z0-9]{10,32}$/;
export const GA4_MEASUREMENT_ID_REGEX = /^G-[A-Z0-9]{6,20}$/;

export function isValidMetaPixelId(value: string): boolean {
  const v = value.trim();
  return !v || META_PIXEL_ID_REGEX.test(v);
}

export function isValidTikTokPixelId(value: string): boolean {
  const v = value.trim().toUpperCase();
  return !v || TIKTOK_PIXEL_ID_REGEX.test(v);
}

export function isValidGaMeasurementId(value: string): boolean {
  const v = value.trim().toUpperCase();
  return !v || GA4_MEASUREMENT_ID_REGEX.test(v);
}

export const ANNOUNCEMENT_MAX_TEXT_LENGTH = 160;
export const ANNOUNCEMENT_MAX_LINK_LENGTH = 300;

export function isValidAnnouncementLink(link: string): boolean {
  const trimmed = link.trim();
  if (!trimmed) return true;
  if (trimmed.length > ANNOUNCEMENT_MAX_LINK_LENGTH) return false;
  if (trimmed.startsWith('/')) {
    // Allow internal storefront routes (e.g. /products?category=wigs), block protocol-relative //evil.com
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DEFAULT_DELIVERY_REGIONS: DeliveryRegionRate[] = GHANA_REGIONS.map((region) => ({
  region,
  fee: 0,
}));

export const DEFAULT_PUBLIC_STORE_SETTINGS: PublicStoreSettings = {
  storeName: SITE_NAME,
  contactEmail: '',
  contactPhone: STORE_WHATSAPP,
  deliveryRegions: DEFAULT_DELIVERY_REGIONS,
  estimatedDeliveryTime: '3-5 business days',
  freeDeliveryThreshold: 0,
  storeOpen: true,
  closedMessage: DEFAULT_CLOSED_MESSAGE,
  announcement: { ...DEFAULT_ANNOUNCEMENT },
  analytics: { ...DEFAULT_ANALYTICS },
  socialLinks: { ...DEFAULT_SOCIAL_LINKS },
};

export const DEFAULT_STORE_SETTINGS: StoreSettingsData = {
  ...DEFAULT_PUBLIC_STORE_SETTINGS,
  notifications: {
    newOrder: true,
    statusUpdate: true,
  },
  changeHistory: [],
};

// Finds an enabled delivery region entry (case-insensitive match)
export function findRegionRate(
  deliveryRegions: readonly DeliveryRegionRate[],
  region: string | undefined | null,
): DeliveryRegionRate | null {
  if (!region) return null;
  const target = region.trim().toLowerCase();
  if (!target) return null;
  return deliveryRegions.find((entry) => entry.region.toLowerCase() === target) ?? null;
}

// Summarizes configured delivery fees for cart / info UIs
export function formatDeliveryFeeSummary(deliveryRegions: readonly DeliveryRegionRate[]): string {
  if (!deliveryRegions || deliveryRegions.length === 0) return 'Calculated at checkout';
  const fees = deliveryRegions.map((r) => Number(r.fee) || 0);
  const min = Math.min(...fees);
  const max = Math.max(...fees);
  if (max === 0) return 'Free';
  if (min === max) return `₵${min.toFixed(2)}`;
  if (min === 0) return `Free – ₵${max.toFixed(2)}`;
  return `₵${min.toFixed(2)} – ₵${max.toFixed(2)}`;
}

// Computes the effective delivery fee for a region, waiving it when subtotal meets freeDeliveryThreshold.
export function computeDeliveryFee(
  regionFee: number | undefined | null,
  subtotal: number,
  freeDeliveryThreshold?: number | null,
): number {
  const threshold = Number(freeDeliveryThreshold) || 0;
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (threshold > 0 && safeSubtotal >= threshold) return 0;
  const safeFee = Math.max(0, Number(regionFee) || 0);
  return Math.round(safeFee * 100) / 100;
}

export function getFreeDeliveryProgress(subtotal: number, freeDeliveryThreshold?: number | null) {
  const threshold = Math.max(0, Number(freeDeliveryThreshold) || 0);
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (threshold <= 0) {
    return { enabled: false, threshold: 0, remaining: 0, percent: 0, unlocked: false };
  }
  const remaining = Math.max(0, Math.round((threshold - safeSubtotal) * 100) / 100);
  const unlocked = remaining === 0;
  const percent = unlocked ? 100 : Math.min(99, Math.max(0, Math.round((safeSubtotal / threshold) * 100)));
  return { enabled: true, threshold, remaining, percent, unlocked };
}
