import { Schema, model, models, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CLOSED_MESSAGE,
  DEFAULT_DELIVERY_REGIONS,
  type DeliveryRegionRate,
  type StoreAnalyticsConfig,
  type StoreAnnouncementConfig,
  type StoreSocialLinksConfig,
} from '@/src/lib/storeSettings';
import { SITE_NAME } from '@/src/lib/site';
import { STORE_WHATSAPP } from '@/src/lib/contact';

export interface ISettingsFieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface ISettingsChangeEntry {
  changedBy: Types.ObjectId;
  changedByName: string;
  changedAt: Date;
  changes: ISettingsFieldChange[];
}

export interface IStoreSettings {
  _id: Types.ObjectId;
  storeName: string;
  contactEmail: string;
  contactPhone: string;
  // Stored as { region, fee }[]; may contain legacy string[] on older documents
  // before they are updated, which getStoreSettings() normalizes safely.
  deliveryRegions: DeliveryRegionRate[];
  estimatedDeliveryTime: string;
  freeDeliveryThreshold: number;
  storeOpen: boolean;
  closedMessage: string;
  announcement: StoreAnnouncementConfig;
  analytics: StoreAnalyticsConfig;
  socialLinks: StoreSocialLinksConfig;
  notifications: { newOrder: boolean; statusUpdate: boolean };
  changeHistory: ISettingsChangeEntry[];
  createdAt?: Date;
  updatedAt?: Date;
}

const deliveryRegionSchema = new Schema<DeliveryRegionRate>(
  {
    region: { type: String, required: true, trim: true },
    fee: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const settingsChangeEntrySchema = new Schema<ISettingsChangeEntry>(
  {
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByName: { type: String, required: true, trim: true },
    changedAt: { type: Date, required: true, default: Date.now },
    changes: [
      {
        field: { type: String, required: true },
        from: { type: Schema.Types.Mixed },
        to: { type: Schema.Types.Mixed },
        _id: false,
      },
    ],
  },
  { _id: false },
);

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    // Store profile
    storeName: { type: String, default: SITE_NAME, trim: true },
    contactEmail: { type: String, default: '', trim: true, lowercase: true },
    contactPhone: { type: String, default: STORE_WHATSAPP, trim: true },

    // Delivery regions & per-region fees
    deliveryRegions: {
      type: [deliveryRegionSchema],
      default: () => DEFAULT_DELIVERY_REGIONS.map((r) => ({ ...r })),
    },
    estimatedDeliveryTime: { type: String, default: '3-5 business days', trim: true },
    freeDeliveryThreshold: { type: Number, default: 0, min: 0 },

    // Store open/closed switch
    storeOpen: { type: Boolean, default: true },
    closedMessage: { type: String, default: DEFAULT_CLOSED_MESSAGE, trim: true },

    // Storefront top announcement banner
    announcement: {
      enabled: { type: Boolean, default: false },
      text: { type: String, default: '', trim: true },
      link: { type: String, default: '', trim: true },
    },

    // Marketing pixels & analytics IDs (validated strictly before saving or rendering)
    analytics: {
      metaPixelId: { type: String, default: '', trim: true },
      tiktokPixelId: { type: String, default: '', trim: true },
      gaMeasurementId: { type: String, default: '', trim: true },
    },

    // Storefront social media links (Instagram, TikTok)
    socialLinks: {
      instagram: { type: String, default: '', trim: true },
      tiktok: { type: String, default: '', trim: true },
    },

    // In-app notification toggles
    notifications: {
      newOrder: { type: Boolean, default: true },
      statusUpdate: { type: Boolean, default: true },
    },

    // Audit trail of settings changes (most recent capped in storeSettings.ts)
    changeHistory: {
      type: [settingsChangeEntrySchema],
      default: [],
    },
  },
  { timestamps: true },
);

export const StoreSettings: Model<IStoreSettings> =
  (models.StoreSettings as Model<IStoreSettings>) ||
  model<IStoreSettings>('StoreSettings', storeSettingsSchema);
