'use client';

import { Share2 } from 'lucide-react';
import { inputClass, labelClass } from './shared';
import type { StoreFormSetter, StoreFormState } from './types';

/** Storefront tab: Instagram / TikTok profile links shown in the footer. */
export default function StoreSocialLinksCard({
  storeForm,
  setStoreForm,
}: {
  storeForm: StoreFormState;
  setStoreForm: StoreFormSetter;
}) {
  return (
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
  );
}
