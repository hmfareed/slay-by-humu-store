import { Schema, model, models, type Model, type Types } from 'mongoose';

export interface IStoreSettings {
  _id: Types.ObjectId;
  storeName: string;
  logo: string;
  currency: string;
  currencySymbol: string;
  contactEmail: string;
  contactPhone: string;
  deliveryFee: number;
  deliveryRegions: string[];
  estimatedDeliveryTime: string;
  paymentMethods: { name: string; enabled: boolean; apiKey: string }[];
  notifications: { newOrder: boolean; statusUpdate: boolean };
  createdAt?: Date;
  updatedAt?: Date;
}

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    // Store Info
    storeName: { type: String, default: 'Slay By Humu' },
    logo: { type: String, default: '' },
    currency: { type: String, default: 'GHS' },
    currencySymbol: { type: String, default: '₵' },
    contactEmail: { type: String, default: '' },
    contactPhone: { type: String, default: '' },

    // Delivery
    deliveryFee: { type: Number, default: 0 },
    deliveryRegions: [{ type: String }],
    estimatedDeliveryTime: { type: String, default: '3-5 business days' },

    // Payment Methods
    paymentMethods: [
      {
        name: { type: String, required: true },
        enabled: { type: Boolean, default: true },
        apiKey: { type: String, default: '' },
      },
    ],

    // Notifications
    notifications: {
      newOrder: { type: Boolean, default: true },
      statusUpdate: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const StoreSettings: Model<IStoreSettings> =
  (models.StoreSettings as Model<IStoreSettings>) ||
  model<IStoreSettings>('StoreSettings', storeSettingsSchema);
