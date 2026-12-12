'use client';

import type { Dispatch, SetStateAction } from 'react';
import { GHANA_REGIONS } from '@/src/lib/checkout';
import { AccessibleSwitch, ResetButton, SaveButton, UnsavedBadge, inputClass, labelClass } from './shared';
import { slugify } from './utils';
import type { DeliveryFormState } from './types';

/** Delivery & Regions tab panel: delivery window, free-delivery threshold and per-region fees. */
export default function DeliveryTab({
  deliveryForm,
  setDeliveryForm,
  bulkFeeInput,
  setBulkFeeInput,
  enabledCount,
  isDirty,
  saving,
  onSave,
  onReset,
  onToggleRegion,
  onUpdateRegionFee,
  onApplyBulkFee,
  onEnableAllRegions,
}: {
  deliveryForm: DeliveryFormState;
  setDeliveryForm: Dispatch<SetStateAction<DeliveryFormState>>;
  bulkFeeInput: string;
  setBulkFeeInput: (value: string) => void;
  enabledCount: number;
  isDirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset: () => void;
  onToggleRegion: (regionName: string, enabled: boolean) => void;
  onUpdateRegionFee: (regionName: string, feeInput: string) => void;
  onApplyBulkFee: () => void;
  onEnableAllRegions: () => void;
}) {
  return (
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
        {isDirty && <UnsavedBadge />}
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
            onClick={onEnableAllRegions}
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
            onClick={onApplyBulkFee}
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
                  onChange={(checked) => onToggleRegion(row.region, checked)}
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
                  onChange={(e) => onUpdateRegionFee(row.region, e.target.value)}
                  className="w-24 px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm font-mono tabular-nums text-right text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 disabled:opacity-40"
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <SaveButton
          onClick={onSave}
          disabled={saving || !isDirty}
          saving={saving}
          label="Save Delivery Settings"
        />
        {isDirty && <ResetButton onClick={onReset} disabled={saving} />}
      </div>
    </section>
  );
}
