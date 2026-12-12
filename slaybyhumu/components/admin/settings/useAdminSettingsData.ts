'use client';

import { useState, useEffect, useCallback } from 'react';
import { API_URL } from '@/src/lib/api';
import { useNotification } from '@/src/context/NotificationContext';
import type { AdminStoreSettingsResponse, PaystackStatus, SettingsChangeEntry } from '@/src/lib/storeSettings';
import { useStoreSettingsForm } from './useStoreSettingsForm';
import { useDeliverySettingsForm } from './useDeliverySettingsForm';
import { useNotificationsSettingsForm } from './useNotificationsSettingsForm';
import { useAdminAccountForm } from './useAdminAccountForm';

/**
 * Owns every settings section's state (so edits survive tab switches) plus the
 * initial load / retry of `/admin/settings` and `/users/me`.
 */
export function useAdminSettingsData() {
  const { showNotification } = useNotification();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Read-only metadata from server
  const [paystackStatus, setPaystackStatus] = useState<PaystackStatus>({ connected: false, mode: 'unconfigured' });
  const [changeHistory, setChangeHistory] = useState<SettingsChangeEntry[]>([]);

  const store = useStoreSettingsForm(setChangeHistory);
  const delivery = useDeliverySettingsForm(setChangeHistory);
  const notifications = useNotificationsSettingsForm(setChangeHistory);
  const account = useAdminAccountForm();

  const { applyServerStore } = store;
  const { applyServerDelivery } = delivery;
  const { applyServerNotifications } = notifications;
  const { applyServerProfile } = account;

  const applyServerSettings = useCallback(
    (data: AdminStoreSettingsResponse) => {
      applyServerStore(data);
      applyServerDelivery(data);
      applyServerNotifications(data);
      setPaystackStatus(data.paystackStatus ?? { connected: false, mode: 'unconfigured' });
      setChangeHistory(Array.isArray(data.changeHistory) ? data.changeHistory : []);
    },
    [applyServerStore, applyServerDelivery, applyServerNotifications],
  );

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
        applyServerProfile(nextProfile);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to load settings';
      setLoadError(msg);
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [fetchAllData, applyServerSettings, applyServerProfile, showNotification]);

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
          applyServerProfile(nextProfile);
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
  }, [fetchAllData, applyServerSettings, applyServerProfile, showNotification]);

  return {
    loading,
    loadError,
    loadAll,
    paystackStatus,
    changeHistory,
    store,
    delivery,
    notifications,
    account,
  };
}
