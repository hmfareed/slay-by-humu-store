'use client';

import { Suspense, useState, useEffect, useMemo, useCallback, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { API_URL } from '@/src/lib/api';
import AdminDiagnosticsPanel from '@/components/admin/AdminDiagnosticsPanel';
import { useAuth } from '@/src/context/AuthContext';
import { useNotification } from '@/src/context/NotificationContext';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { GHANA_REGIONS, EMAIL_REGEX, isValidPhone } from '@/src/lib/checkout';
import {
  ANNOUNCEMENT_MAX_LINK_LENGTH,
  ANNOUNCEMENT_MAX_TEXT_LENGTH,
  DEFAULT_ANALYTICS,
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_CLOSED_MESSAGE,
  DEFAULT_DELIVERY_REGIONS,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_STORE_SETTINGS,
  isValidAnnouncementLink,
  isValidGaMeasurementId,
  isValidMetaPixelId,
  isValidSocialLink,
  isValidTikTokPixelId,
  type AdminStoreSettingsResponse,
  type DeliveryRegionRate,
  type PaystackStatus,
  type SettingsChangeEntry,
  type SettingsFieldChange,
  type StoreNotificationsConfig,
} from '@/src/lib/storeSettings';
import {
  Store,
  Truck,
  CreditCard,
  Bell,
  Save,
  Loader2,
  Shield,
  History,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  RotateCcw,
  Megaphone,
  Sparkles,
  ArrowRight,
  BarChart3,
  Share2,
} from 'lucide-react';

type SettingsTab = 'store' | 'delivery' | 'payment' | 'notifications' | 'account' | 'history' | 'diagnostics';

const VALID_TABS = new Set<SettingsTab>(['store', 'delivery', 'payment', 'notifications', 'account', 'history', 'diagnostics']);

const TABS: { id: SettingsTab; label: string; shortLabel: string; icon: typeof Store }[] = [
  { id: 'store', label: 'Storefront', shortLabel: 'Store', icon: Store },
  { id: 'delivery', label: 'Delivery & Regions', shortLabel: 'Delivery', icon: Truck },
  { id: 'payment', label: 'Payments', shortLabel: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: Bell },
  { id: 'account', label: 'Admin Account', shortLabel: 'Account', icon: Shield },
  { id: 'history', label: 'Change History', shortLabel: 'History', icon: History },
  { id: 'diagnostics', label: 'Diagnostics', shortLabel: 'Errors', icon: AlertTriangle },
];

type StoreFormState = {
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

type RegionRowState = {
  region: string;
  enabled: boolean;
  feeInput: string;
};

type DeliveryFormState = {
  estimatedDeliveryTime: string;
  freeDeliveryThresholdInput: string;
  regions: RegionRowState[];
};

type AdminProfileState = {
  name: string;
  email: string;
};

type SavingState = {
  store: boolean;
  delivery: boolean;
  notifications: boolean;
  profile: boolean;
  password: boolean;
};

function buildRegionRows(enabledRegions: DeliveryRegionRate[]): RegionRowState[] {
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

function serializeDelivery(form: DeliveryFormState): {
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

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function formatChangeSummary(change: SettingsFieldChange): string {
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

function AccessibleSwitch({
  id,
  checked,
  onChange,
  labelledBy,
  ariaLabel,
  disabled,
}: {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#121212] disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-[#C5A059]' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

function AdminSettingsContent() {
  const searchParams = useSearchParams();
  const urlTabParam = searchParams.get('tab');
  const resolvedUrlTab = urlTabParam && VALID_TABS.has(urlTabParam as SettingsTab) ? (urlTabParam as SettingsTab) : null;

  const { refreshUser } = useAuth();
  const { showNotification } = useNotification();
  const { refreshSettings: refreshPublicSettings } = useStoreSettings();

  const [activeTab, setActiveTab] = useState<SettingsTab>(resolvedUrlTab ?? 'store');
  const [prevUrlTab, setPrevUrlTab] = useState<SettingsTab | null>(resolvedUrlTab);
  const [pendingTab, setPendingTab] = useState<SettingsTab | null>(null);

  if (resolvedUrlTab !== prevUrlTab) {
    setPrevUrlTab(resolvedUrlTab);
    if (resolvedUrlTab) {
      setActiveTab(resolvedUrlTab);
    }
  }
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Independent loading state per section
  const [saving, setSaving] = useState<SavingState>({
    store: false,
    delivery: false,
    notifications: false,
    profile: false,
    password: false,
  });

  // Saved snapshots (for dirty tracking and discard)
  const [savedStore, setSavedStore] = useState<StoreFormState>({
    storeName: DEFAULT_STORE_SETTINGS.storeName,
    contactEmail: DEFAULT_STORE_SETTINGS.contactEmail,
    contactPhone: DEFAULT_STORE_SETTINGS.contactPhone,
    storeOpen: DEFAULT_STORE_SETTINGS.storeOpen,
    closedMessage: DEFAULT_STORE_SETTINGS.closedMessage,
    announcementEnabled: DEFAULT_ANNOUNCEMENT.enabled,
    announcementText: DEFAULT_ANNOUNCEMENT.text,
    announcementLink: DEFAULT_ANNOUNCEMENT.link,
    metaPixelId: DEFAULT_ANALYTICS.metaPixelId,
    tiktokPixelId: DEFAULT_ANALYTICS.tiktokPixelId,
    gaMeasurementId: DEFAULT_ANALYTICS.gaMeasurementId,
    instagramUrl: DEFAULT_SOCIAL_LINKS.instagram,
    tiktokUrl: DEFAULT_SOCIAL_LINKS.tiktok,
  });
  const [savedDelivery, setSavedDelivery] = useState<DeliveryFormState>({
    estimatedDeliveryTime: DEFAULT_STORE_SETTINGS.estimatedDeliveryTime,
    freeDeliveryThresholdInput:
      DEFAULT_STORE_SETTINGS.freeDeliveryThreshold > 0
        ? String(DEFAULT_STORE_SETTINGS.freeDeliveryThreshold)
        : '',
    regions: buildRegionRows(DEFAULT_DELIVERY_REGIONS),
  });
  const [savedNotifications, setSavedNotifications] = useState<StoreNotificationsConfig>({
    ...DEFAULT_STORE_SETTINGS.notifications,
  });
  const [savedProfile, setSavedProfile] = useState<AdminProfileState>({ name: '', email: '' });

  // Editable section forms
  const [storeForm, setStoreForm] = useState<StoreFormState>(savedStore);
  const [deliveryForm, setDeliveryForm] = useState<DeliveryFormState>(savedDelivery);
  const [bulkFeeInput, setBulkFeeInput] = useState('');
  const [notificationsForm, setNotificationsForm] = useState<StoreNotificationsConfig>(savedNotifications);

  // Admin account & password state
  const [profileForm, setProfileForm] = useState<AdminProfileState>({ name: '', email: '' });
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Read-only metadata from server
  const [paystackStatus, setPaystackStatus] = useState<PaystackStatus>({ connected: false, mode: 'unconfigured' });
  const [changeHistory, setChangeHistory] = useState<SettingsChangeEntry[]>([]);

  const applyServerSettings = useCallback((data: AdminStoreSettingsResponse) => {
    const nextStore: StoreFormState = {
      storeName: data.storeName ?? DEFAULT_STORE_SETTINGS.storeName,
      contactEmail: data.contactEmail ?? '',
      contactPhone: data.contactPhone ?? DEFAULT_STORE_SETTINGS.contactPhone,
      storeOpen: typeof data.storeOpen === 'boolean' ? data.storeOpen : true,
      closedMessage: data.closedMessage || DEFAULT_CLOSED_MESSAGE,
      announcementEnabled: Boolean(data.announcement?.enabled),
      announcementText: data.announcement?.text ?? '',
      announcementLink: data.announcement?.link ?? '',
      metaPixelId: data.analytics?.metaPixelId ?? '',
      tiktokPixelId: data.analytics?.tiktokPixelId ?? '',
      gaMeasurementId: data.analytics?.gaMeasurementId ?? '',
      instagramUrl: data.socialLinks?.instagram ?? '',
      tiktokUrl: data.socialLinks?.tiktok ?? '',
    };
    const nextDelivery: DeliveryFormState = {
      estimatedDeliveryTime: data.estimatedDeliveryTime ?? '',
      freeDeliveryThresholdInput:
        typeof data.freeDeliveryThreshold === 'number' && data.freeDeliveryThreshold > 0
          ? String(data.freeDeliveryThreshold)
          : '',
      regions: buildRegionRows(
        Array.isArray(data.deliveryRegions) && data.deliveryRegions.length > 0
          ? data.deliveryRegions
          : DEFAULT_DELIVERY_REGIONS,
      ),
    };
    const nextNotifications: StoreNotificationsConfig = {
      newOrder: data.notifications?.newOrder ?? true,
      statusUpdate: data.notifications?.statusUpdate ?? true,
    };

    setSavedStore(nextStore);
    setStoreForm(nextStore);
    setSavedDelivery(nextDelivery);
    setDeliveryForm(nextDelivery);
    setSavedNotifications(nextNotifications);
    setNotificationsForm(nextNotifications);
    setPaystackStatus(data.paystackStatus ?? { connected: false, mode: 'unconfigured' });
    setChangeHistory(Array.isArray(data.changeHistory) ? data.changeHistory : []);
  }, []);

  const fetchAllData = useCallback(async () => {
    const [settingsRes, profileRes] = await Promise.all([
      fetch(`${API_URL}/admin/settings`, { cache: 'no-store' }),
      fetch(`${API_URL}/users/me`, { cache: 'no-store' }),
    ]);

    if (!settingsRes.ok) {
      const err = await settingsRes.json().catch(() => null);
      throw new Error(err?.message || 'Failed to load store settings');
    }
    const settingsData: AdminStoreSettingsResponse = await settingsRes.json();
    const profileData = profileRes.ok ? await profileRes.json() : null;
    return { settingsData, profileData };
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { settingsData, profileData } = await fetchAllData();
      applyServerSettings(settingsData);
      if (profileData) {
        const nextProfile = {
          name: profileData.name || '',
          email: profileData.email || '',
        };
        setSavedProfile(nextProfile);
        setProfileForm(nextProfile);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to load settings';
      setLoadError(msg);
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [fetchAllData, applyServerSettings, showNotification]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { settingsData, profileData } = await fetchAllData();
        if (cancelled) return;
        applyServerSettings(settingsData);
        if (profileData) {
          const nextProfile = {
            name: profileData.name || '',
            email: profileData.email || '',
          };
          setSavedProfile(nextProfile);
          setProfileForm(nextProfile);
        }
      } catch (error) {
        if (cancelled) return;
        const msg = error instanceof Error ? error.message : 'Unable to load settings';
        setLoadError(msg);
        showNotification(msg, 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchAllData, applyServerSettings, showNotification]);

  // Dirty flags per section
  const isStoreDirty = useMemo(
    () =>
      storeForm.storeName !== savedStore.storeName ||
      storeForm.contactEmail !== savedStore.contactEmail ||
      storeForm.contactPhone !== savedStore.contactPhone ||
      storeForm.storeOpen !== savedStore.storeOpen ||
      storeForm.closedMessage !== savedStore.closedMessage ||
      storeForm.announcementEnabled !== savedStore.announcementEnabled ||
      storeForm.announcementText !== savedStore.announcementText ||
      storeForm.announcementLink !== savedStore.announcementLink ||
      storeForm.metaPixelId !== savedStore.metaPixelId ||
      storeForm.tiktokPixelId !== savedStore.tiktokPixelId ||
      storeForm.gaMeasurementId !== savedStore.gaMeasurementId ||
      storeForm.instagramUrl !== savedStore.instagramUrl ||
      storeForm.tiktokUrl !== savedStore.tiktokUrl,
    [storeForm, savedStore],
  );

  const isDeliveryDirty = useMemo(
    () =>
      deliveryForm.estimatedDeliveryTime !== savedDelivery.estimatedDeliveryTime ||
      deliveryForm.freeDeliveryThresholdInput !== savedDelivery.freeDeliveryThresholdInput ||
      deliveryForm.regions.some(
        (r, i) =>
          r.enabled !== savedDelivery.regions[i]?.enabled ||
          r.feeInput !== savedDelivery.regions[i]?.feeInput,
      ),
    [deliveryForm, savedDelivery],
  );

  const isNotificationsDirty = useMemo(
    () =>
      notificationsForm.newOrder !== savedNotifications.newOrder ||
      notificationsForm.statusUpdate !== savedNotifications.statusUpdate,
    [notificationsForm, savedNotifications],
  );

  const emailChanged =
    profileForm.email.trim().toLowerCase() !== savedProfile.email.trim().toLowerCase();

  const isAccountDirty = useMemo(
    () =>
      profileForm.name !== savedProfile.name ||
      emailChanged ||
      emailConfirmPassword.length > 0 ||
      currentPassword.length > 0 ||
      newPassword.length > 0 ||
      confirmPassword.length > 0,
    [profileForm.name, savedProfile.name, emailChanged, emailConfirmPassword, currentPassword, newPassword, confirmPassword],
  );

  const dirtyByTab: Record<SettingsTab, boolean> = useMemo(
    () => ({
      store: isStoreDirty,
      delivery: isDeliveryDirty,
      payment: false,
      notifications: isNotificationsDirty,
      account: isAccountDirty,
      history: false,
      diagnostics: false,
    }),
    [isStoreDirty, isDeliveryDirty, isNotificationsDirty, isAccountDirty],
  );

  const hasAnyUnsaved = Object.values(dirtyByTab).some(Boolean);

  // Warn before browser refresh / tab close when unsaved changes exist
  useEffect(() => {
    if (!hasAnyUnsaved) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasAnyUnsaved]);

  // Close confirm dialog on Escape
  useEffect(() => {
    if (!pendingTab) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPendingTab(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingTab]);

  const discardTabChanges = (tab: SettingsTab) => {
    if (tab === 'store') setStoreForm(savedStore);
    else if (tab === 'delivery') setDeliveryForm(savedDelivery);
    else if (tab === 'notifications') setNotificationsForm(savedNotifications);
    else if (tab === 'account') {
      setProfileForm(savedProfile);
      setEmailConfirmPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const handleSelectTab = (next: SettingsTab) => {
    if (next === activeTab) return;
    if (dirtyByTab[activeTab]) {
      setPendingTab(next);
      return;
    }
    setActiveTab(next);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
      return;
    }
    e.preventDefault();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    handleSelectTab(nextTab.id);
    document.getElementById(`settings-tab-${nextTab.id}`)?.focus();
  };

  // ── Section save handlers ───────────────────────────────────────────────

  const handleSaveStore = async () => {
    const storeName = storeForm.storeName.trim();
    const contactEmail = storeForm.contactEmail.trim().toLowerCase();
    const contactPhone = storeForm.contactPhone.trim();
    const closedMessage = storeForm.closedMessage.trim();
    const announcementText = storeForm.announcementText.trim();
    const announcementLink = storeForm.announcementLink.trim();
    const metaPixelId = storeForm.metaPixelId.trim();
    const tiktokPixelId = storeForm.tiktokPixelId.trim().toUpperCase();
    const gaMeasurementId = storeForm.gaMeasurementId.trim().toUpperCase();
    const instagramUrl = storeForm.instagramUrl.trim();
    const tiktokUrl = storeForm.tiktokUrl.trim();

    if (!storeName) {
      showNotification('Store name is required', 'error');
      return;
    }
    if (contactEmail && !EMAIL_REGEX.test(contactEmail)) {
      showNotification('Please enter a valid contact email address', 'error');
      return;
    }
    if (!contactPhone || !isValidPhone(contactPhone)) {
      showNotification('Please enter a valid WhatsApp / contact phone number', 'error');
      return;
    }
    if (storeForm.announcementEnabled && !announcementText) {
      showNotification('Enter announcement text before turning on the storefront banner', 'error');
      return;
    }
    if (announcementLink && !isValidAnnouncementLink(announcementLink)) {
      showNotification(
        'Announcement link must start with / (e.g. /products) or https://',
        'error',
      );
      return;
    }
    if (!isValidMetaPixelId(metaPixelId)) {
      showNotification('Meta Pixel ID must be 5–25 digits (e.g. 123456789012345)', 'error');
      return;
    }
    if (!isValidTikTokPixelId(tiktokPixelId)) {
      showNotification('TikTok Pixel ID must be 10–32 letters and numbers', 'error');
      return;
    }
    if (!isValidGaMeasurementId(gaMeasurementId)) {
      showNotification('Google Analytics ID must look like G-XXXXXXXXXX', 'error');
      return;
    }
    if (!isValidSocialLink('instagram', instagramUrl)) {
      showNotification('Enter a valid Instagram handle (e.g. @slaybyhumu) or instagram.com link', 'error');
      return;
    }
    if (!isValidSocialLink('tiktok', tiktokUrl)) {
      showNotification('Enter a valid TikTok handle (e.g. @slaybyhumu) or tiktok.com link', 'error');
      return;
    }

    setSaving((s) => ({ ...s, store: true }));
    try {
      const res = await fetch(`${API_URL}/admin/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName,
          contactEmail,
          contactPhone,
          storeOpen: storeForm.storeOpen,
          closedMessage: closedMessage || DEFAULT_CLOSED_MESSAGE,
          announcement: {
            enabled: storeForm.announcementEnabled,
            text: announcementText,
            link: announcementLink,
          },
          analytics: {
            metaPixelId,
            tiktokPixelId,
            gaMeasurementId,
          },
          socialLinks: {
            instagram: instagramUrl,
            tiktok: tiktokUrl,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to save storefront settings', 'error');
        return;
      }
      const nextStore: StoreFormState = {
        storeName: data.storeName,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
        storeOpen: data.storeOpen,
        closedMessage: data.closedMessage,
        announcementEnabled: Boolean(data.announcement?.enabled),
        announcementText: data.announcement?.text ?? '',
        announcementLink: data.announcement?.link ?? '',
        metaPixelId: data.analytics?.metaPixelId ?? '',
        tiktokPixelId: data.analytics?.tiktokPixelId ?? '',
        gaMeasurementId: data.analytics?.gaMeasurementId ?? '',
        instagramUrl: data.socialLinks?.instagram ?? '',
        tiktokUrl: data.socialLinks?.tiktok ?? '',
      };
      setSavedStore(nextStore);
      setStoreForm(nextStore);
      setChangeHistory(data.changeHistory ?? []);
      await refreshPublicSettings();
      showNotification('Storefront settings saved', 'success');
    } catch {
      showNotification('Network error while saving storefront settings', 'error');
    } finally {
      setSaving((s) => ({ ...s, store: false }));
    }
  };

  const handleSaveDelivery = async () => {
    const enabledRows = deliveryForm.regions.filter((r) => r.enabled);
    if (enabledRows.length === 0) {
      showNotification('Enable at least one delivery region', 'error');
      return;
    }
    for (const row of enabledRows) {
      if (row.feeInput.trim() === '') {
        showNotification(`Enter a delivery fee for ${row.region} (use 0 for free)`, 'error');
        return;
      }
      const num = Number(row.feeInput);
      if (!Number.isFinite(num) || num < 0) {
        showNotification(`Delivery fee for ${row.region} must be 0 or greater`, 'error');
        return;
      }
    }

    if (deliveryForm.freeDeliveryThresholdInput.trim() !== '') {
      const thresh = Number(deliveryForm.freeDeliveryThresholdInput);
      if (!Number.isFinite(thresh) || thresh < 0) {
        showNotification('Free delivery threshold must be 0 or greater', 'error');
        return;
      }
    }

    const payload = serializeDelivery(deliveryForm);
    setSaving((s) => ({ ...s, delivery: true }));
    try {
      const res = await fetch(`${API_URL}/admin/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to save delivery settings', 'error');
        return;
      }
      const nextDelivery: DeliveryFormState = {
        estimatedDeliveryTime: data.estimatedDeliveryTime ?? '',
        freeDeliveryThresholdInput:
          typeof data.freeDeliveryThreshold === 'number' && data.freeDeliveryThreshold > 0
            ? String(data.freeDeliveryThreshold)
            : '',
        regions: buildRegionRows(data.deliveryRegions ?? []),
      };
      setSavedDelivery(nextDelivery);
      setDeliveryForm(nextDelivery);
      setChangeHistory(data.changeHistory ?? []);
      await refreshPublicSettings();
      showNotification('Delivery regions and fees saved', 'success');
    } catch {
      showNotification('Network error while saving delivery settings', 'error');
    } finally {
      setSaving((s) => ({ ...s, delivery: false }));
    }
  };

  const handleSaveNotifications = async () => {
    setSaving((s) => ({ ...s, notifications: true }));
    try {
      const res = await fetch(`${API_URL}/admin/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: notificationsForm }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to save notification settings', 'error');
        return;
      }
      const nextNotif: StoreNotificationsConfig = {
        newOrder: data.notifications?.newOrder ?? true,
        statusUpdate: data.notifications?.statusUpdate ?? true,
      };
      setSavedNotifications(nextNotif);
      setNotificationsForm(nextNotif);
      setChangeHistory(data.changeHistory ?? []);
      showNotification('Notification preferences saved', 'success');
    } catch {
      showNotification('Network error while saving notification preferences', 'error');
    } finally {
      setSaving((s) => ({ ...s, notifications: false }));
    }
  };

  const handleSaveProfile = async () => {
    const trimmedName = profileForm.name.trim();
    const trimmedEmail = profileForm.email.trim().toLowerCase();

    if (!trimmedName) {
      showNotification('Full name is required', 'error');
      return;
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      showNotification('Please provide a valid email address', 'error');
      return;
    }
    if (emailChanged && !emailConfirmPassword) {
      showNotification('Enter your current password to confirm the email change', 'error');
      return;
    }

    setSaving((s) => ({ ...s, profile: true }));
    try {
      const res = await fetch(`${API_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          ...(emailChanged ? { currentPassword: emailConfirmPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to update admin profile', 'error');
        return;
      }
      const nextProfile = { name: data.name || trimmedName, email: data.email || trimmedEmail };
      setSavedProfile(nextProfile);
      setProfileForm(nextProfile);
      setEmailConfirmPassword('');
      await refreshUser();
      showNotification('Admin profile updated', 'success');
    } catch {
      showNotification('Network error while updating profile', 'error');
    } finally {
      setSaving((s) => ({ ...s, profile: false }));
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showNotification('Fill in your current, new, and confirmation password', 'error');
      return;
    }
    if (newPassword.length < 8) {
      showNotification('New password must be at least 8 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotification('New password and confirmation do not match', 'error');
      return;
    }
    if (newPassword === currentPassword) {
      showNotification('Choose a new password different from your current one', 'error');
      return;
    }

    setSaving((s) => ({ ...s, password: true }));
    try {
      const res = await fetch(`${API_URL}/users/me/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to update password', 'error');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showNotification('Password updated successfully', 'success');
    } catch {
      showNotification('Network error while updating password', 'error');
    } finally {
      setSaving((s) => ({ ...s, password: false }));
    }
  };

  // Delivery region helpers
  const enabledCount = deliveryForm.regions.filter((r) => r.enabled).length;

  const toggleRegion = (regionName: string, enabled: boolean) => {
    setDeliveryForm((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => (r.region === regionName ? { ...r, enabled } : r)),
    }));
  };

  const updateRegionFee = (regionName: string, feeInput: string) => {
    setDeliveryForm((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => (r.region === regionName ? { ...r, feeInput } : r)),
    }));
  };

  const applyBulkFee = () => {
    const parsed = Number(bulkFeeInput);
    if (bulkFeeInput.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
      showNotification('Enter a valid non-negative fee to apply', 'error');
      return;
    }
    const formatted = String(Math.round(parsed * 100) / 100);
    setDeliveryForm((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => (r.enabled ? { ...r, feeInput: formatted } : r)),
    }));
    showNotification(`Applied ₵${Number(formatted).toFixed(2)} to ${enabledCount} enabled regions`, 'info');
  };

  const enableAllRegions = () => {
    setDeliveryForm((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => ({ ...r, enabled: true })),
    }));
  };

  const inputClass =
    'w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white text-sm transition-all disabled:opacity-50';
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2';

  return (
    <div className="space-y-6 md:space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Store Settings
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Manage storefront details, delivery fees per region, store availability, alerts, and admin credentials.
          </p>
        </div>

        {/* Live status badge */}
        {!loading && !loadError && (
          <div
            className={`self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              savedStore.storeOpen
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${savedStore.storeOpen ? 'bg-emerald-500' : 'bg-amber-500'}`}
              aria-hidden="true"
            />
            {savedStore.storeOpen ? 'Store Open' : 'Checkout Paused'}
          </div>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 p-4 flex items-center justify-between gap-4"
        >
          <p className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
          <button
            type="button"
            onClick={loadAll}
            className="shrink-0 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold uppercase tracking-wider hover:bg-rose-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Responsive Tabs: horizontal scrollable pills on mobile, sticky sidebar on desktop */}
        <div className="lg:w-64 shrink-0">
          <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-2 shadow-sm lg:sticky lg:top-8">
            <div
              role="tablist"
              aria-label="Store settings sections"
              className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-0.5 lg:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {TABS.map((tab, index) => {
                const isSelected = activeTab === tab.id;
                const isDirty = dirtyByTab[tab.id];
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    id={`settings-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`settings-panel-${tab.id}`}
                    onClick={() => handleSelectTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`shrink-0 lg:w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] ${
                      isSelected
                        ? 'bg-zinc-900 text-white dark:bg-zinc-800 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="hidden lg:block absolute left-0 top-2 bottom-2 w-1 bg-[#C5A059] rounded-r-full"
                      />
                    )}
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <Icon
                        size={15}
                        className={isSelected ? 'text-[#C5A059]' : 'text-zinc-400'}
                        aria-hidden="true"
                      />
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </span>
                    {isDirty && (
                      <span
                        title="Unsaved changes"
                        aria-label="Unsaved changes"
                        className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-8 md:p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
                <Loader2 size={24} className="animate-spin text-[#C5A059]" />
                <p className="text-xs uppercase tracking-widest font-medium">Loading store settings…</p>
              </div>
            ) : (
              <>
                {/* Storefront Tab */}
                {activeTab === 'store' && (
                  <section
                    id="settings-panel-store"
                    role="tabpanel"
                    aria-labelledby="settings-tab-store"
                    className="p-5 sm:p-6 md:p-8 space-y-8"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                          Storefront Profile &amp; Availability
                        </h2>
                        <p className="text-xs text-zinc-500">
                          Shown in the footer, contact page, WhatsApp links, and search previews.
                        </p>
                      </div>
                      {isStoreDirty && (
                        <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Unsaved
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="md:col-span-2">
                        <label htmlFor="store-name" className={labelClass}>
                          Store Name
                        </label>
                        <input
                          id="store-name"
                          type="text"
                          maxLength={100}
                          value={storeForm.storeName}
                          onChange={(e) => setStoreForm((f) => ({ ...f, storeName: e.target.value }))}
                          className={inputClass}
                          placeholder="Slay by Humu"
                        />
                      </div>
                      <div>
                        <label htmlFor="contact-phone" className={labelClass}>
                          WhatsApp / Contact Number
                        </label>
                        <input
                          id="contact-phone"
                          type="tel"
                          maxLength={30}
                          value={storeForm.contactPhone}
                          onChange={(e) => setStoreForm((f) => ({ ...f, contactPhone: e.target.value }))}
                          className={inputClass + ' font-mono'}
                          placeholder="+233 54 488 6256"
                        />
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                          Used for WhatsApp buttons, contact form, and footer phone link.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="contact-email" className={labelClass}>
                          Contact Email <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          maxLength={254}
                          value={storeForm.contactEmail}
                          onChange={(e) => setStoreForm((f) => ({ ...f, contactEmail: e.target.value }))}
                          className={inputClass}
                          placeholder="hello@slaybyhumu.store"
                        />
                      </div>
                    </div>

                    <hr className="border-zinc-100 dark:border-zinc-800/60" />

                    {/* Store Open Switch */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
                        <div>
                          <p id="store-open-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
                            Accept New Orders (Store Open)
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Turn off to pause checkout during holidays, restocks, or maintenance. Shoppers can still browse.
                          </p>
                        </div>
                        <AccessibleSwitch
                          id="store-open-switch"
                          checked={storeForm.storeOpen}
                          onChange={(checked) => setStoreForm((f) => ({ ...f, storeOpen: checked }))}
                          labelledBy="store-open-label"
                        />
                      </div>

                      <div>
                        <label htmlFor="closed-message" className={labelClass}>
                          Paused Checkout Message
                        </label>
                        <textarea
                          id="closed-message"
                          rows={3}
                          maxLength={500}
                          value={storeForm.closedMessage}
                          onChange={(e) => setStoreForm((f) => ({ ...f, closedMessage: e.target.value }))}
                          className={inputClass + ' resize-none'}
                          placeholder={DEFAULT_CLOSED_MESSAGE}
                        />
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                          Shown in the cart and checkout page whenever the store is paused.
                        </p>
                      </div>
                    </div>

                    <hr className="border-zinc-100 dark:border-zinc-800/60" />

                    {/* Storefront Announcement Bar */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
                        <div className="flex items-start gap-3">
                          <Megaphone className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <p id="announcement-enabled-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
                              Top Announcement Bar
                            </p>
                            <p className="text-xs text-zinc-500 mt-0.5">
                              Highlight promos, free delivery offers, or restock alerts at the very top of your storefront.
                            </p>
                          </div>
                        </div>
                        <AccessibleSwitch
                          id="announcement-enabled-switch"
                          checked={storeForm.announcementEnabled}
                          onChange={(checked) => setStoreForm((f) => ({ ...f, announcementEnabled: checked }))}
                          labelledBy="announcement-enabled-label"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="md:col-span-2">
                          <div className="flex items-center justify-between mb-2">
                            <label htmlFor="announcement-text" className="block text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                              Banner Message
                            </label>
                            <span className="text-[11px] text-zinc-400">
                              {storeForm.announcementText.length}/{ANNOUNCEMENT_MAX_TEXT_LENGTH}
                            </span>
                          </div>
                          <input
                            id="announcement-text"
                            type="text"
                            maxLength={ANNOUNCEMENT_MAX_TEXT_LENGTH}
                            value={storeForm.announcementText}
                            onChange={(e) => setStoreForm((f) => ({ ...f, announcementText: e.target.value }))}
                            className={inputClass}
                            placeholder="e.g. Free delivery across Greater Accra on orders over ₵1,500 — Use code SLAY10"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label htmlFor="announcement-link" className={labelClass}>
                            Optional Link <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                          </label>
                          <input
                            id="announcement-link"
                            type="text"
                            maxLength={ANNOUNCEMENT_MAX_LINK_LENGTH}
                            value={storeForm.announcementLink}
                            onChange={(e) => setStoreForm((f) => ({ ...f, announcementLink: e.target.value }))}
                            className={inputClass}
                            placeholder="/products?category=Wigs or https://..."
                          />
                          <p className="text-[11px] text-zinc-500 mt-1.5">
                            Makes the banner clickable. Leave blank for a plain message. Updating the text re-shows it to shoppers who dismissed an older banner.
                          </p>
                        </div>
                      </div>

                      {storeForm.announcementText.trim() && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Storefront Preview
                          </p>
                          <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
                            <div className="bg-zinc-950 text-white dark:bg-[#C5A059] dark:text-zinc-950 px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 text-center">
                              <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#C5A059] dark:text-zinc-950" aria-hidden="true" />
                              <span>{storeForm.announcementText.trim()}</span>
                              {storeForm.announcementLink.trim() && (
                                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <hr className="border-zinc-100 dark:border-zinc-800/60" />

                    {/* Marketing Pixels & Analytics */}
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <BarChart3 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-white text-sm">
                            Marketing Pixels &amp; Analytics
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Connect Meta (Instagram/Facebook), TikTok, or Google Analytics 4 to automatically track page views, product views, add-to-bag, checkouts, and GHS purchases on the public storefront.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label htmlFor="meta-pixel-id" className={labelClass}>
                            Meta Pixel ID
                          </label>
                          <input
                            id="meta-pixel-id"
                            type="text"
                            maxLength={25}
                            value={storeForm.metaPixelId}
                            onChange={(e) => setStoreForm((f) => ({ ...f, metaPixelId: e.target.value }))}
                            className={inputClass + ' font-mono'}
                            placeholder="123456789012345"
                          />
                        </div>
                        <div>
                          <label htmlFor="tiktok-pixel-id" className={labelClass}>
                            TikTok Pixel ID
                          </label>
                          <input
                            id="tiktok-pixel-id"
                            type="text"
                            maxLength={32}
                            value={storeForm.tiktokPixelId}
                            onChange={(e) =>
                              setStoreForm((f) => ({ ...f, tiktokPixelId: e.target.value.toUpperCase() }))
                            }
                            className={inputClass + ' font-mono uppercase'}
                            placeholder="C9ABCD12345EFGH"
                          />
                        </div>
                        <div>
                          <label htmlFor="ga4-measurement-id" className={labelClass}>
                            Google Analytics 4
                          </label>
                          <input
                            id="ga4-measurement-id"
                            type="text"
                            maxLength={24}
                            value={storeForm.gaMeasurementId}
                            onChange={(e) =>
                              setStoreForm((f) => ({ ...f, gaMeasurementId: e.target.value.toUpperCase() }))
                            }
                            className={inputClass + ' font-mono uppercase'}
                            placeholder="G-XXXXXXXXXX"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Leave any field blank to disable that tracker. Pixels never run inside the admin dashboard.
                      </p>
                    </div>

                    <hr className="border-zinc-100 dark:border-zinc-800/60" />

                    {/* Social Media Links */}
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <Share2 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-white text-sm">
                            Social Media Links
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Shown in the storefront footer so shoppers can visit your pages. Enter a handle (like @slaybyhumu) or full profile URL. WhatsApp automatically uses your WhatsApp / Contact Phone above.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="social-instagram" className={labelClass}>
                            Instagram
                          </label>
                          <input
                            id="social-instagram"
                            type="text"
                            maxLength={300}
                            value={storeForm.instagramUrl}
                            onChange={(e) => setStoreForm((f) => ({ ...f, instagramUrl: e.target.value }))}
                            className={inputClass}
                            placeholder="@slaybyhumu or https://instagram.com/slaybyhumu"
                          />
                        </div>
                        <div>
                          <label htmlFor="social-tiktok" className={labelClass}>
                            TikTok
                          </label>
                          <input
                            id="social-tiktok"
                            type="text"
                            maxLength={300}
                            value={storeForm.tiktokUrl}
                            onChange={(e) => setStoreForm((f) => ({ ...f, tiktokUrl: e.target.value }))}
                            className={inputClass}
                            placeholder="@slaybyhumu or https://tiktok.com/@slaybyhumu"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleSaveStore}
                        disabled={saving.store || !isStoreDirty}
                        className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      >
                        {saving.store ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Saving…
                          </>
                        ) : (
                          <>
                            <Save size={15} /> Save Storefront
                          </>
                        )}
                      </button>
                      {isStoreDirty && (
                        <button
                          type="button"
                          onClick={() => discardTabChanges('store')}
                          disabled={saving.store}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        >
                          <RotateCcw size={14} /> Reset
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {/* Delivery & Regions Tab */}
                {activeTab === 'delivery' && (
                  <section
                    id="settings-panel-delivery"
                    role="tabpanel"
                    aria-labelledby="settings-tab-delivery"
                    className="p-5 sm:p-6 md:p-8 space-y-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                          Delivery Regions &amp; Fees
                        </h2>
                        <p className="text-xs text-zinc-500">
                          Choose which Ghanaian regions you deliver to and set a fee for each. Applied automatically at checkout; existing orders are untouched.
                        </p>
                      </div>
                      {isDeliveryDirty && (
                        <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Unsaved
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label htmlFor="estimated-delivery-time" className={labelClass}>
                          Estimated Delivery Window
                        </label>
                        <input
                          id="estimated-delivery-time"
                          type="text"
                          maxLength={120}
                          value={deliveryForm.estimatedDeliveryTime}
                          onChange={(e) =>
                            setDeliveryForm((f) => ({ ...f, estimatedDeliveryTime: e.target.value }))
                          }
                          placeholder="e.g. 24-48 hours (Accra), 2-4 business days"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="free-delivery-threshold" className={labelClass}>
                          Free Delivery Over (₵) <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                        </label>
                        <input
                          id="free-delivery-threshold"
                          type="number"
                          min="0"
                          step="1"
                          value={deliveryForm.freeDeliveryThresholdInput}
                          onChange={(e) =>
                            setDeliveryForm((f) => ({ ...f, freeDeliveryThresholdInput: e.target.value }))
                          }
                          placeholder="e.g. 1500 (leave blank to disable)"
                          className={inputClass + ' font-mono tabular-nums'}
                        />
                        <p className="text-[11px] text-zinc-500 mt-1.5">
                          Shows a live progress bar in Cart &amp; Checkout and automatically waives delivery fees once reached.
                        </p>
                      </div>
                    </div>

                    {/* Bulk helpers */}
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 bg-zinc-50/80 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/60 rounded-xl p-4">
                      <div>
                        <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                          {enabledCount} of {GHANA_REGIONS.length} regions enabled
                        </p>
                        <button
                          type="button"
                          onClick={enableAllRegions}
                          className="text-xs text-[#C5A059] hover:underline mt-1 font-medium"
                        >
                          Enable all regions
                        </button>
                      </div>
                      <div className="flex items-end gap-2">
                        <div>
                          <label htmlFor="bulk-delivery-fee" className="block text-[11px] font-medium text-zinc-500 mb-1">
                            Set same fee for enabled (₵)
                          </label>
                          <input
                            id="bulk-delivery-fee"
                            type="number"
                            min="0"
                            step="0.01"
                            value={bulkFeeInput}
                            onChange={(e) => setBulkFeeInput(e.target.value)}
                            placeholder="e.g. 35"
                            className="w-32 px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={applyBulkFee}
                          className="px-3.5 py-2 min-h-[38px] rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:text-[#C5A059] transition-colors"
                        >
                          Apply
                        </button>
                      </div>
                    </div>

                    {/* Region rows */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {deliveryForm.regions.map((row) => {
                        const slug = slugify(row.region);
                        const labelId = `region-label-${slug}`;
                        const feeId = `region-fee-${slug}`;
                        return (
                          <div
                            key={row.region}
                            className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 border transition-colors ${
                              row.enabled
                                ? 'bg-zinc-50/80 dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800/80'
                                : 'bg-zinc-50/30 dark:bg-zinc-950/30 border-zinc-100 dark:border-zinc-800/40 opacity-70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <AccessibleSwitch
                                checked={row.enabled}
                                onChange={(checked) => toggleRegion(row.region, checked)}
                                labelledBy={labelId}
                              />
                              <span
                                id={labelId}
                                className="text-sm font-medium text-zinc-900 dark:text-white truncate"
                              >
                                {row.region}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <label htmlFor={feeId} className="sr-only">
                                Delivery fee for {row.region} in Ghana Cedis
                              </label>
                              <span className="text-xs font-mono text-zinc-400" aria-hidden="true">
                                ₵
                              </span>
                              <input
                                id={feeId}
                                type="number"
                                min="0"
                                step="0.01"
                                disabled={!row.enabled}
                                value={row.feeInput}
                                onChange={(e) => updateRegionFee(row.region, e.target.value)}
                                className="w-24 px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm font-mono tabular-nums text-right text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 disabled:opacity-40"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleSaveDelivery}
                        disabled={saving.delivery || !isDeliveryDirty}
                        className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      >
                        {saving.delivery ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Saving…
                          </>
                        ) : (
                          <>
                            <Save size={15} /> Save Delivery Settings
                          </>
                        )}
                      </button>
                      {isDeliveryDirty && (
                        <button
                          type="button"
                          onClick={() => discardTabChanges('delivery')}
                          disabled={saving.delivery}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        >
                          <RotateCcw size={14} /> Reset
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {/* Payments Tab (Read-Only Paystack Status) */}
                {activeTab === 'payment' && (
                  <section
                    id="settings-panel-payment"
                    role="tabpanel"
                    aria-labelledby="settings-tab-payment"
                    className="p-5 sm:p-6 md:p-8 space-y-6"
                  >
                    <div>
                      <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                        Payment Gateway
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Checkout processes payments exclusively through Paystack in Ghanaian Cedis (GHS).
                      </p>
                    </div>

                    <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/60 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-[#C5A059]/10 text-[#C5A059] flex items-center justify-center">
                            <CreditCard size={20} />
                          </div>
                          <div>
                            <p className="font-semibold text-zinc-900 dark:text-white text-sm">Paystack</p>
                            <p className="text-xs text-zinc-500">Mobile Money &amp; Card payments via Paystack Checkout</p>
                          </div>
                        </div>

                        {paystackStatus.connected ? (
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                              paystackStatus.mode === 'live'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
                            }`}
                          >
                            <CheckCircle2 size={14} />
                            {paystackStatus.mode === 'live' ? 'Connected · Live Mode' : 'Connected · Test Mode'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
                            <XCircle size={14} />
                            Not Configured
                          </span>
                        )}
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70 text-xs">
                        <div>
                          <dt className="text-zinc-500 uppercase tracking-wider font-semibold text-[10px]">
                            Settlement Currency
                          </dt>
                          <dd className="mt-1 font-mono font-semibold text-zinc-900 dark:text-white">
                            GHS (₵) — Ghana Cedis
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500 uppercase tracking-wider font-semibold text-[10px]">
                            Transaction Fee Pass-Through
                          </dt>
                          <dd className="mt-1 font-medium text-zinc-900 dark:text-white">
                            1.95% added to checkout total
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-200/60 dark:border-zinc-800/60 p-4 text-xs text-zinc-600 dark:text-zinc-400">
                      <Lock size={15} className="shrink-0 mt-0.5 text-[#C5A059]" />
                      <p>
                        Paystack keys are managed securely through server environment variables (
                        <code className="font-mono text-zinc-800 dark:text-zinc-200">PAYSTACK_SECRET_KEY</code>) and are
                        never stored in the database or sent to the browser.
                      </p>
                    </div>
                  </section>
                )}

                {/* Notifications Tab */}
                {activeTab === 'notifications' && (
                  <section
                    id="settings-panel-notifications"
                    role="tabpanel"
                    aria-labelledby="settings-tab-notifications"
                    className="p-5 sm:p-6 md:p-8 space-y-8"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                          In-App Notifications
                        </h2>
                        <p className="text-xs text-zinc-500">
                          Control which automated in-app alerts are generated during order events.
                        </p>
                      </div>
                      {isNotificationsDirty && (
                        <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Unsaved
                        </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
                        <div>
                          <p id="notif-new-order-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
                            New Order Alerts (Admins)
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Send an in-app notification to active administrators whenever a customer places a new order.
                          </p>
                        </div>
                        <AccessibleSwitch
                          id="notif-new-order"
                          checked={notificationsForm.newOrder}
                          onChange={(checked) =>
                            setNotificationsForm((prev) => ({ ...prev, newOrder: checked }))
                          }
                          labelledBy="notif-new-order-label"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
                        <div>
                          <p id="notif-status-update-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
                            Order Status Updates (Customers)
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Send an in-app notification to signed-in customers when an admin changes their order status.
                          </p>
                        </div>
                        <AccessibleSwitch
                          id="notif-status-update"
                          checked={notificationsForm.statusUpdate}
                          onChange={(checked) =>
                            setNotificationsForm((prev) => ({ ...prev, statusUpdate: checked }))
                          }
                          labelledBy="notif-status-update-label"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleSaveNotifications}
                        disabled={saving.notifications || !isNotificationsDirty}
                        className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      >
                        {saving.notifications ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Saving…
                          </>
                        ) : (
                          <>
                            <Save size={15} /> Save Notifications
                          </>
                        )}
                      </button>
                      {isNotificationsDirty && (
                        <button
                          type="button"
                          onClick={() => discardTabChanges('notifications')}
                          disabled={saving.notifications}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        >
                          <RotateCcw size={14} /> Reset
                        </button>
                      )}
                    </div>
                  </section>
                )}

                {/* Admin Account Tab */}
                {activeTab === 'account' && (
                  <section
                    id="settings-panel-account"
                    role="tabpanel"
                    aria-labelledby="settings-tab-account"
                    className="p-5 sm:p-6 md:p-8 space-y-8"
                  >
                    {/* Profile subsection */}
                    <div className="space-y-5">
                      <div>
                        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                          Admin Profile
                        </h2>
                        <p className="text-xs text-zinc-500">
                          Update your name or sign-in email. Changing your email requires your current password.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div>
                          <label htmlFor="admin-name" className={labelClass}>
                            Full Name
                          </label>
                          <input
                            id="admin-name"
                            type="text"
                            autoComplete="name"
                            maxLength={100}
                            value={profileForm.name}
                            onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor="admin-email" className={labelClass}>
                            Admin Email
                          </label>
                          <input
                            id="admin-email"
                            type="email"
                            autoComplete="email"
                            maxLength={254}
                            value={profileForm.email}
                            onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                        {emailChanged && (
                          <div className="md:col-span-2">
                            <label htmlFor="email-confirm-password" className={labelClass}>
                              Current Password <span className="text-rose-500">*</span>
                            </label>
                            <input
                              id="email-confirm-password"
                              type="password"
                              autoComplete="current-password"
                              value={emailConfirmPassword}
                              onChange={(e) => setEmailConfirmPassword(e.target.value)}
                              placeholder="Enter your current password to confirm email change"
                              className={inputClass}
                            />
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveProfile}
                        disabled={saving.profile || (profileForm.name === savedProfile.name && !emailChanged)}
                        className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      >
                        {saving.profile ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Saving…
                          </>
                        ) : (
                          <>
                            <Save size={15} /> Save Profile
                          </>
                        )}
                      </button>
                    </div>

                    <hr className="border-zinc-100 dark:border-zinc-800/60" />

                    {/* Password subsection */}
                    <div className="space-y-5">
                      <div>
                        <h3 className="font-serif text-lg font-bold text-zinc-900 dark:text-white mb-1">
                          Change Password
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Must be at least 8 characters. Updating your password signs out your other devices.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div>
                          <label htmlFor="current-password" className={labelClass}>
                            Current Password
                          </label>
                          <input
                            id="current-password"
                            type="password"
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor="new-password" className={labelClass}>
                            New Password
                          </label>
                          <input
                            id="new-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Min. 8 characters"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor="confirm-password" className={labelClass}>
                            Confirm New Password
                          </label>
                          <input
                            id="confirm-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter new password"
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleChangePassword}
                        disabled={saving.password || (!currentPassword && !newPassword && !confirmPassword)}
                        className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-xl font-semibold text-xs uppercase tracking-wider hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {saving.password ? (
                          <>
                            <Loader2 size={15} className="animate-spin" /> Updating…
                          </>
                        ) : (
                          <>
                            <Shield size={15} /> Update Password
                          </>
                        )}
                      </button>
                    </div>
                  </section>
                )}

                {/* Change History Tab */}
                {activeTab === 'history' && (
                  <section
                    id="settings-panel-history"
                    role="tabpanel"
                    aria-labelledby="settings-tab-history"
                    className="p-5 sm:p-6 md:p-8 space-y-6"
                  >
                    <div>
                      <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
                        Settings Change History
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Audit log of recent storefront, delivery fee, availability, and notification changes.
                      </p>
                    </div>

                    {changeHistory.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
                        No changes recorded yet. Updates to store settings will appear here.
                      </div>
                    ) : (
                      <ol className="space-y-3">
                        {changeHistory.map((entry, idx) => (
                          <li
                            key={`${entry.changedAt}-${idx}`}
                            className="rounded-xl border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-zinc-900/50 p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-zinc-900 dark:text-white">
                                {entry.changedByName || 'Admin'}
                              </span>
                              <time
                                dateTime={entry.changedAt}
                                className="font-mono text-[11px] text-zinc-500"
                              >
                                {new Date(entry.changedAt).toLocaleString(undefined, {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </time>
                            </div>
                            <ul className="list-disc pl-5 space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                              {entry.changes.map((c, i) => (
                                <li key={`${c.field}-${i}`}>{formatChangeSummary(c)}</li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                )}

                {/* System Diagnostics / Error Log Tab */}
                {activeTab === 'diagnostics' && (
                  <section
                    id="settings-panel-diagnostics"
                    role="tabpanel"
                    aria-labelledby="settings-tab-diagnostics"
                    className="p-5 sm:p-6 md:p-8"
                  >
                    <AdminDiagnosticsPanel />
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Unsaved Changes Tab-Switch Confirmation Modal */}
      {pendingTab && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div className="bg-white dark:bg-[#161616] border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3
                  id="unsaved-dialog-title"
                  className="font-serif text-lg font-bold text-zinc-900 dark:text-white"
                >
                  Unsaved changes
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  You have unsaved changes in this section. If you switch tabs now, those changes will be discarded.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingTab(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  discardTabChanges(activeTab);
                  setActiveTab(pendingTab);
                  setPendingTab(null);
                }}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold uppercase tracking-wider transition-colors"
              >
                Discard &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={null}>
      <AdminSettingsContent />
    </Suspense>
  );
}
