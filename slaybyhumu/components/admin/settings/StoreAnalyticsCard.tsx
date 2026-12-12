'use client';

import { BarChart3 } from 'lucide-react';
import { inputClass, labelClass } from './shared';
import type { StoreFormSetter, StoreFormState } from './types';

/** Storefront tab: Meta / TikTok pixel and Google Analytics 4 IDs. */
export default function StoreAnalyticsCard({
  storeForm,
  setStoreForm,
}: {
  storeForm: StoreFormState;
  setStoreForm: StoreFormSetter;
}) {
  return (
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
  );
}
