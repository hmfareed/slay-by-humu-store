'use client';

import { Megaphone, Sparkles, ArrowRight } from 'lucide-react';
import { ANNOUNCEMENT_MAX_LINK_LENGTH, ANNOUNCEMENT_MAX_TEXT_LENGTH } from '@/src/lib/storeSettings';
import { AccessibleSwitch, inputClass, labelClass } from './shared';
import type { StoreFormSetter, StoreFormState } from './types';

/** Storefront tab: top announcement bar toggle, message, link and live preview. */
export default function StoreAnnouncementCard({
  storeForm,
  setStoreForm,
}: {
  storeForm: StoreFormState;
  setStoreForm: StoreFormSetter;
}) {
  return (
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
  );
}
