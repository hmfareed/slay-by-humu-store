'use client';

import { DEFAULT_CLOSED_MESSAGE } from '@/src/lib/storeSettings';
import { AccessibleSwitch, ResetButton, SaveButton, UnsavedBadge, inputClass, labelClass } from './shared';
import StoreAnnouncementCard from './StoreAnnouncementCard';
import StoreAnalyticsCard from './StoreAnalyticsCard';
import StoreSocialLinksCard from './StoreSocialLinksCard';
import type { StoreFormSetter, StoreFormState } from './types';

/** Storefront tab panel: profile, availability, announcement, pixels and social links. */
export default function StoreTab({
  storeForm,
  setStoreForm,
  isDirty,
  saving,
  onSave,
  onReset,
}: {
  storeForm: StoreFormState;
  setStoreForm: StoreFormSetter;
  isDirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  return (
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
        {isDirty && <UnsavedBadge />}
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
      <StoreAnnouncementCard storeForm={storeForm} setStoreForm={setStoreForm} />

      <hr className="border-zinc-100 dark:border-zinc-800/60" />

      {/* Marketing Pixels & Analytics */}
      <StoreAnalyticsCard storeForm={storeForm} setStoreForm={setStoreForm} />

      <hr className="border-zinc-100 dark:border-zinc-800/60" />

      {/* Social Media Links */}
      <StoreSocialLinksCard storeForm={storeForm} setStoreForm={setStoreForm} />

      <div className="flex flex-wrap items-center gap-3">
        <SaveButton
          onClick={onSave}
          disabled={saving || !isDirty}
          saving={saving}
          label="Save Storefront"
        />
        {isDirty && <ResetButton onClick={onReset} disabled={saving} />}
      </div>
    </section>
  );
}
