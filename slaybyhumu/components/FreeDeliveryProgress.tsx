'use client';

import { Truck, CheckCircle2 } from 'lucide-react';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { getFreeDeliveryProgress } from '@/src/lib/storeSettings';

export default function FreeDeliveryProgress({
  subtotal,
  className = '',
}: {
  subtotal: number;
  className?: string;
}) {
  const { settings } = useStoreSettings();
  const hasAnyPaidRegion = settings.deliveryRegions.some((r) => Number(r.fee) > 0);
  const progress = getFreeDeliveryProgress(subtotal, settings.freeDeliveryThreshold);

  // Only show when a free delivery threshold is configured and delivery isn't already free everywhere
  if (!progress.enabled || !hasAnyPaidRegion) return null;

  return (
    <div
      className={`rounded-2xl px-4 py-3 border font-sans text-xs transition-colors ${
        progress.unlocked
          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
          : 'bg-brand-bg border-brand-text/10 text-brand-text'
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-2 font-medium leading-snug">
          {progress.unlocked ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <Truck className="w-4 h-4 text-brand-accent shrink-0" aria-hidden="true" />
          )}
          {progress.unlocked ? (
            <span>You&apos;ve unlocked Free Delivery!</span>
          ) : (
            <span>
              Add <strong className="font-mono text-brand-accent">₵{progress.remaining.toFixed(2)}</strong> more for{' '}
              <strong>Free Delivery</strong>
            </span>
          )}
        </span>
        <span className="font-mono text-[11px] opacity-75 shrink-0 tabular-nums">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Free delivery progress"
        className="w-full h-1.5 rounded-full bg-brand-text/10 overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            progress.unlocked ? 'bg-emerald-500' : 'bg-brand-accent'
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}
