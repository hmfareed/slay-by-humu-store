'use client';

import { useState, useMemo, useCallback, type Dispatch, type SetStateAction } from 'react';
import { API_URL } from '@/src/lib/api';
import { useNotification } from '@/src/context/NotificationContext';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import {
  DEFAULT_DELIVERY_REGIONS,
  DEFAULT_STORE_SETTINGS,
  type AdminStoreSettingsResponse,
  type SettingsChangeEntry,
} from '@/src/lib/storeSettings';
import type { DeliveryFormState } from './types';
import { buildRegionRows, serializeDelivery } from './utils';

/** Delivery tab state: regions/fees form, bulk-fee helper, dirty flag and save flow. */
export function useDeliverySettingsForm(setChangeHistory: Dispatch<SetStateAction<SettingsChangeEntry[]>>) {
  const { showNotification } = useNotification();
  const { refreshSettings: refreshPublicSettings } = useStoreSettings();

  const [saving, setSaving] = useState(false);

  // Saved snapshot (for dirty tracking and discard)
  const [savedDelivery, setSavedDelivery] = useState<DeliveryFormState>({
    estimatedDeliveryTime: DEFAULT_STORE_SETTINGS.estimatedDeliveryTime,
    freeDeliveryThresholdInput:
      DEFAULT_STORE_SETTINGS.freeDeliveryThreshold > 0
        ? String(DEFAULT_STORE_SETTINGS.freeDeliveryThreshold)
        : '',
    regions: buildRegionRows(DEFAULT_DELIVERY_REGIONS),
  });

  // Editable form
  const [deliveryForm, setDeliveryForm] = useState<DeliveryFormState>(savedDelivery);
  const [bulkFeeInput, setBulkFeeInput] = useState('');

  const applyServerDelivery = useCallback((data: AdminStoreSettingsResponse) => {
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
    setSavedDelivery(nextDelivery);
    setDeliveryForm(nextDelivery);
  }, []);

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

  const discardDeliveryChanges = () => setDeliveryForm(savedDelivery);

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
    setSaving(true);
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
      setSaving(false);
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

  return {
    deliveryForm,
    setDeliveryForm,
    bulkFeeInput,
    setBulkFeeInput,
    savingDelivery: saving,
    isDeliveryDirty,
    enabledCount,
    applyServerDelivery,
    discardDeliveryChanges,
    handleSaveDelivery,
    toggleRegion,
    updateRegionFee,
    applyBulkFee,
    enableAllRegions,
  };
}
