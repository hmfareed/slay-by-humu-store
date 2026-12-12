'use client';

import { useState, useMemo, useCallback, type Dispatch, type SetStateAction } from 'react';
import { API_URL } from '@/src/lib/api';
import { useNotification } from '@/src/context/NotificationContext';
import {
  DEFAULT_STORE_SETTINGS,
  type AdminStoreSettingsResponse,
  type SettingsChangeEntry,
  type StoreNotificationsConfig,
} from '@/src/lib/storeSettings';

/** Notifications tab state: alert toggles, dirty flag and save flow. */
export function useNotificationsSettingsForm(setChangeHistory: Dispatch<SetStateAction<SettingsChangeEntry[]>>) {
  const { showNotification } = useNotification();

  const [saving, setSaving] = useState(false);

  // Saved snapshot (for dirty tracking and discard)
  const [savedNotifications, setSavedNotifications] = useState<StoreNotificationsConfig>({
    ...DEFAULT_STORE_SETTINGS.notifications,
  });

  // Editable form
  const [notificationsForm, setNotificationsForm] = useState<StoreNotificationsConfig>(savedNotifications);

  const applyServerNotifications = useCallback((data: AdminStoreSettingsResponse) => {
    const nextNotifications: StoreNotificationsConfig = {
      newOrder: data.notifications?.newOrder ?? true,
      statusUpdate: data.notifications?.statusUpdate ?? true,
    };
    setSavedNotifications(nextNotifications);
    setNotificationsForm(nextNotifications);
  }, []);

  const isNotificationsDirty = useMemo(
    () =>
      notificationsForm.newOrder !== savedNotifications.newOrder ||
      notificationsForm.statusUpdate !== savedNotifications.statusUpdate,
    [notificationsForm, savedNotifications],
  );

  const discardNotificationsChanges = () => setNotificationsForm(savedNotifications);

  const handleSaveNotifications = async () => {
    setSaving(true);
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
      setSaving(false);
    }
  };

  return {
    notificationsForm,
    setNotificationsForm,
    savingNotifications: saving,
    isNotificationsDirty,
    applyServerNotifications,
    discardNotificationsChanges,
    handleSaveNotifications,
  };
}
