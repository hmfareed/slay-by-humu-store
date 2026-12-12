import type { Dispatch, SetStateAction } from 'react';

export type SettingsTab = 'store' | 'delivery' | 'payment' | 'notifications' | 'account' | 'history' | 'diagnostics';

export type StoreFormState = {
  storeName: string;
  contactEmail: string;
  contactPhone: string;
  storeOpen: boolean;
  closedMessage: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  metaPixelId: string;
  tiktokPixelId: string;
  gaMeasurementId: string;
  instagramUrl: string;
  tiktokUrl: string;
};

export type StoreFormSetter = Dispatch<SetStateAction<StoreFormState>>;

export type RegionRowState = {
  region: string;
  enabled: boolean;
  feeInput: string;
};

export type DeliveryFormState = {
  estimatedDeliveryTime: string;
  freeDeliveryThresholdInput: string;
  regions: RegionRowState[];
};

export type AdminProfileState = {
  name: string;
  email: string;
};
