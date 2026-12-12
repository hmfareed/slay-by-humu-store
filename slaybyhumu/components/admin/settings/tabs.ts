import { Store, Truck, CreditCard, Bell, Shield, History, AlertTriangle } from 'lucide-react';
import type { SettingsTab } from './types';

export const VALID_TABS = new Set<SettingsTab>(['store', 'delivery', 'payment', 'notifications', 'account', 'history', 'diagnostics']);

export const TABS: { id: SettingsTab; label: string; shortLabel: string; icon: typeof Store }[] = [
  { id: 'store', label: 'Storefront', shortLabel: 'Store', icon: Store },
  { id: 'delivery', label: 'Delivery & Regions', shortLabel: 'Delivery', icon: Truck },
  { id: 'payment', label: 'Payments', shortLabel: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: Bell },
  { id: 'account', label: 'Admin Account', shortLabel: 'Account', icon: Shield },
  { id: 'history', label: 'Change History', shortLabel: 'History', icon: History },
  { id: 'diagnostics', label: 'Diagnostics', shortLabel: 'Errors', icon: AlertTriangle },
];
