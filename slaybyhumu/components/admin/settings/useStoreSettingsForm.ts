'use client';

import { useState, useMemo, useCallback, type Dispatch, type SetStateAction } from 'react';
import { API_URL } from '@/src/lib/api';
import { useNotification } from '@/src/context/NotificationContext';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { EMAIL_REGEX, isValidPhone } from '@/src/lib/checkout';
import {
  DEFAULT_ANALYTICS,
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_CLOSED_MESSAGE,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_STORE_SETTINGS,
  isValidAnnouncementLink,
  isValidGaMeasurementId,
  isValidMetaPixelId,
  isValidSocialLink,
  isValidTikTokPixelId,
  type AdminStoreSettingsResponse,
  type SettingsChangeEntry,
} from '@/src/lib/storeSettings';
import type { StoreFormState } from './types';

/** Storefront tab state: saved snapshot, editable form, dirty flag and save flow. */
export function useStoreSettingsForm(setChangeHistory: Dispatch<SetStateAction<SettingsChangeEntry[]>>) {
  const { showNotification } = useNotification();
  const { refreshSettings: refreshPublicSettings } = useStoreSettings();

  const [saving, setSaving] = useState(false);

  // Saved snapshot (for dirty tracking and discard)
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

  // Editable form
  const [storeForm, setStoreForm] = useState<StoreFormState>(savedStore);

  const applyServerStore = useCallback((data: AdminStoreSettingsResponse) => {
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
    setSavedStore(nextStore);
    setStoreForm(nextStore);
  }, []);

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

  const discardStoreChanges = () => setStoreForm(savedStore);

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

    setSaving(true);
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
      setSaving(false);
    }
  };

  return {
    savedStore,
    storeForm,
    setStoreForm,
    savingStore: saving,
    isStoreDirty,
    applyServerStore,
    discardStoreChanges,
    handleSaveStore,
  };
}
