import { GHANA_REGIONS } from '@/src/lib/checkout';
import type { DeliveryRegionRate, SettingsFieldChange } from '@/src/lib/storeSettings';
import type { DeliveryFormState, RegionRowState } from './types';

export function buildRegionRows(enabledRegions: DeliveryRegionRate[]): RegionRowState[] {
  const byName = new Map(enabledRegions.map((r) => [r.region, r.fee]));
  return GHANA_REGIONS.map((region) => {
    const fee = byName.get(region);
    return {
      region,
      enabled: fee !== undefined,
      feeInput: fee !== undefined ? String(fee) : '0',
    };
  });
}

export function serializeDelivery(form: DeliveryFormState): {
  estimatedDeliveryTime: string;
  freeDeliveryThreshold: number;
  deliveryRegions: DeliveryRegionRate[];
} {
  const parsedThreshold = Number(form.freeDeliveryThresholdInput);
  return {
    estimatedDeliveryTime: form.estimatedDeliveryTime.trim(),
    freeDeliveryThreshold:
      form.freeDeliveryThresholdInput.trim() !== '' && Number.isFinite(parsedThreshold) && parsedThreshold > 0
        ? Math.round(parsedThreshold * 100) / 100
        : 0,
    deliveryRegions: form.regions
      .filter((r) => r.enabled)
      .map((r) => {
        const parsed = Number(r.feeInput);
        return {
          region: r.region,
          fee: Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 0,
        };
      }),
  };
}

export function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export function formatChangeSummary(change: SettingsFieldChange): string {
  switch (change.field) {
    case 'storeOpen':
      return change.to ? 'Opened store (checkout resumed)' : 'Paused store (checkout closed)';
    case 'closedMessage':
      return `Updated closed message`;
    case 'announcement.enabled':
      return change.to ? 'Enabled storefront announcement bar' : 'Hid storefront announcement bar';
    case 'announcement.text':
      return `Announcement text: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'announcement.link':
      return `Announcement link: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'analytics.metaPixelId':
      return `Meta Pixel ID: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'analytics.tiktokPixelId':
      return `TikTok Pixel ID: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'analytics.gaMeasurementId':
      return `Google Analytics 4 ID: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'socialLinks.instagram':
      return `Instagram link: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'socialLinks.tiktok':
      return `TikTok link: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'storeName':
      return `Store name: "${String(change.from ?? '')}" → "${String(change.to ?? '')}"`;
    case 'contactEmail':
      return `Contact email: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'contactPhone':
      return `WhatsApp / phone: "${String(change.from ?? '')}" → "${String(change.to ?? '')}"`;
    case 'estimatedDeliveryTime':
      return `Estimated delivery: "${String(change.from || 'none')}" → "${String(change.to || 'none')}"`;
    case 'freeDeliveryThreshold': {
      const fromVal = Number(change.from) > 0 ? `₵${Number(change.from).toFixed(2)}` : 'Disabled';
      const toVal = Number(change.to) > 0 ? `₵${Number(change.to).toFixed(2)}` : 'Disabled';
      return `Free delivery threshold: ${fromVal} → ${toVal}`;
    }
    case 'notifications.newOrder':
      return `Admin new-order alerts: ${change.to ? 'Enabled' : 'Disabled'}`;
    case 'notifications.statusUpdate':
      return `Customer status-update alerts: ${change.to ? 'Enabled' : 'Disabled'}`;
    case 'deliveryRegions': {
      const prev = Array.isArray(change.from) ? (change.from as DeliveryRegionRate[]) : [];
      const next = Array.isArray(change.to) ? (change.to as DeliveryRegionRate[]) : [];
      const prevMap = new Map(prev.map((r) => [r.region, r.fee]));
      const nextMap = new Map(next.map((r) => [r.region, r.fee]));
      const notes: string[] = [];
      for (const [region, fee] of nextMap) {
        if (!prevMap.has(region)) {
          notes.push(`Added ${region} (₵${Number(fee).toFixed(2)})`);
        } else if (prevMap.get(region) !== fee) {
          notes.push(`${region}: ₵${Number(prevMap.get(region)).toFixed(2)} → ₵${Number(fee).toFixed(2)}`);
        }
      }
      for (const region of prevMap.keys()) {
        if (!nextMap.has(region)) notes.push(`Removed ${region}`);
      }
      return notes.length > 0 ? `Delivery fees/regions: ${notes.join('; ')}` : 'Updated delivery regions';
    }
    default:
      return `Updated ${change.field}`;
  }
}
