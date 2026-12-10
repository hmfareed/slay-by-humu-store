'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CHECKOUT_LIMITS, GHANA_REGIONS, matchRegion, type CheckoutErrors, type CheckoutField } from '@/src/lib/checkout';
import { findRegionRate, type DeliveryRegionRate } from '@/src/lib/storeSettings';

export type CheckoutFormValues = Record<CheckoutField, string>;

export type SavedAddressOption = { _id: string; label: string };

type Props = {
  values: CheckoutFormValues;
  errors: CheckoutErrors;
  onChange: (field: CheckoutField, value: string) => void;
  /** Several fields at once, e.g. from an address suggestion */
  onPatch: (patch: Partial<CheckoutFormValues>) => void;
  isLoggedIn: boolean;
  loadingProfile: boolean;
  contactPrefilled: boolean;
  deliveryPrefilled: boolean;
  savedAddresses: SavedAddressOption[];
  selectedAddressId: string;
  onSelectAddress: (id: string) => void;
  saveToProfile: boolean;
  onSaveToProfileChange: (value: boolean) => void;
  allowedRegions?: DeliveryRegionRate[];
};

type Suggestion = {
  display_name: string;
  address?: { city?: string; town?: string; village?: string; state_district?: string; state?: string };
};

const inputBase =
  'w-full px-4 py-3.5 bg-transparent border rounded-xl text-base font-light transition-colors focus:outline-none focus:border-brand-accent disabled:opacity-60';

const inputClass = (error?: string) => `${inputBase} ${error ? 'border-rose-500' : 'border-brand-text/15'}`;

function Field({
  id,
  label,
  required,
  optional,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 relative">
      <label htmlFor={id} className="text-sm font-medium text-brand-text">
        {label}
        {required && <span className="text-brand-accent"> *</span>}
        {optional && <span className="text-brand-muted font-normal"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-brand-muted">{hint}</p>
      ) : null}
    </div>
  );
}

function PrefilledBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-accent/10 text-brand-accent px-2.5 py-1 text-[11px] font-medium tracking-wide">
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
      </svg>
      {children}
    </span>
  );
}

function SectionHeading({ id, step, title, badge }: { id: string; step: number; title: string; badge?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
      <h2 id={id} className="text-xl md:text-2xl font-bold tracking-tight">
        <span className="text-brand-accent">{step}.</span> {title}
      </h2>
      {badge}
    </div>
  );
}

export default function CheckoutDetailsForm({
  values,
  errors,
  onChange,
  onPatch,
  isLoggedIn,
  loadingProfile,
  contactPrefilled,
  deliveryPrefilled,
  savedAddresses,
  selectedAddressId,
  onSelectAddress,
  saveToProfile,
  onSaveToProfileChange,
  allowedRegions,
}: Props) {
  const regionOptions: DeliveryRegionRate[] =
    allowedRegions && allowedRegions.length > 0
      ? allowedRegions
      : GHANA_REGIONS.map((region) => ({ region, fee: 0 }));
  // Address suggestions (OpenStreetMap, Ghana only), debounced while typing
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const searchAddress = (query: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (query.trim().length <= 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&countrycodes=gh&limit=5`,
        );
        const data: Suggestion[] = await res.json();
        setSuggestions(Array.isArray(data) ? data : []);
        setShowSuggestions(true);
      } catch (error) {
        console.error('Failed to fetch address suggestions:', error);
      }
    }, 500);
  };

  const selectSuggestion = (s: Suggestion) => {
    const city = s.address?.city || s.address?.town || s.address?.village || s.address?.state_district || '';
    const matched = matchRegion(s.address?.state);
    const region = matched && findRegionRate(regionOptions, matched) ? matched : '';
    onPatch({ address: s.display_name, ...(city ? { city } : {}), ...(region ? { region } : {}) });
    setShowSuggestions(false);
    setSuggestions([]);
  };

  const fieldProps = (field: CheckoutField) => ({
    id: `checkout-${field}`,
    name: field,
    value: values[field],
    'aria-invalid': !!errors[field] || undefined,
    'aria-describedby': errors[field] ? `checkout-${field}-error` : undefined,
  });

  const disabled = loadingProfile;
  const noSavedAddress = isLoggedIn && !loadingProfile && savedAddresses.length === 0;

  return (
    <div className="space-y-10 font-sans">
      {/* 1. Contact information */}
      <section aria-labelledby="contact-heading">
        <SectionHeading
          id="contact-heading"
          step={1}
          title="Contact information"
          badge={contactPrefilled ? <PrefilledBadge>Filled from your account</PrefilledBadge> : null}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <Field id="checkout-name" label="Full name" required error={errors.name}>
              <input
                {...fieldProps('name')}
                type="text"
                autoComplete="name"
                maxLength={CHECKOUT_LIMITS.name}
                placeholder="e.g. Ama Mensah"
                className={inputClass(errors.name)}
                onChange={(e) => onChange('name', e.target.value)}
                disabled={disabled}
              />
            </Field>
          </div>
          <Field id="checkout-phone" label="Phone number" required error={errors.phone} hint="We'll call this number to deliver.">
            <input
              {...fieldProps('phone')}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={CHECKOUT_LIMITS.phone}
              placeholder="024 123 4567"
              className={inputClass(errors.phone)}
              onChange={(e) => onChange('phone', e.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field
            id="checkout-email"
            label="Email address"
            optional
            error={errors.email}
            hint="For your receipt and order updates."
          >
            <input
              {...fieldProps('email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={CHECKOUT_LIMITS.email}
              placeholder="you@example.com"
              className={inputClass(errors.email)}
              onChange={(e) => onChange('email', e.target.value)}
              disabled={disabled}
            />
          </Field>
        </div>
      </section>

      {/* 2. Delivery address */}
      <section aria-labelledby="delivery-heading">
        <SectionHeading
          id="delivery-heading"
          step={2}
          title="Delivery address"
          badge={deliveryPrefilled && selectedAddressId ? <PrefilledBadge>Saved address</PrefilledBadge> : null}
        />

        {noSavedAddress && (
          <p className="mb-5 rounded-xl bg-brand-text/5 border border-brand-text/10 px-4 py-3 text-sm text-brand-muted">
            You don&apos;t have a saved delivery address yet. Add one below. Tick &ldquo;Save to my profile&rdquo; and
            we&apos;ll remember it for next time.
          </p>
        )}

        {savedAddresses.length > 1 && (
          <div className="mb-5">
            <Field id="checkout-saved-address" label="Deliver to">
              <select
                id="checkout-saved-address"
                value={selectedAddressId}
                onChange={(e) => onSelectAddress(e.target.value)}
                className={`${inputClass()} bg-brand-bg appearance-none`}
                disabled={disabled}
              >
                {savedAddresses.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.label}
                  </option>
                ))}
                <option value="">A new address</option>
              </select>
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field id="checkout-region" label="Region" required error={errors.region}>
            <div className="relative">
              <select
                {...fieldProps('region')}
                value={findRegionRate(regionOptions, values.region)?.region ?? ''}
                autoComplete="address-level1"
                className={`${inputClass(errors.region)} bg-brand-bg appearance-none pr-10 ${findRegionRate(regionOptions, values.region) ? '' : 'text-brand-muted'}`}
                onChange={(e) => onChange('region', e.target.value)}
                disabled={disabled}
              >
                <option value="">Select region</option>
                {regionOptions.map((r) => (
                  <option key={r.region} value={r.region}>
                    {r.region} — {r.fee > 0 ? `₵${r.fee.toFixed(2)}` : 'Free'}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-brand-muted text-xs" aria-hidden="true">
                ▼
              </span>
            </div>
          </Field>
          <Field id="checkout-city" label="City / Town" required error={errors.city}>
            <input
              {...fieldProps('city')}
              type="text"
              autoComplete="address-level2"
              maxLength={CHECKOUT_LIMITS.city}
              placeholder="e.g. Accra"
              className={inputClass(errors.city)}
              onChange={(e) => onChange('city', e.target.value)}
              disabled={disabled}
            />
          </Field>

          <div className="sm:col-span-2">
            <Field
              id="checkout-address"
              label="Delivery address"
              required
              error={errors.address}
              hint="House number, street, area or a nearby landmark."
            >
              <input
                {...fieldProps('address')}
                type="text"
                autoComplete="street-address"
                maxLength={CHECKOUT_LIMITS.address}
                placeholder="e.g. 12 Oxford St, Osu, near the Total station"
                className={inputClass(errors.address)}
                onChange={(e) => {
                  onChange('address', e.target.value);
                  searchAddress(e.target.value);
                }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                disabled={disabled}
              />
              <AnimatePresence>
                {showSuggestions && suggestions.length > 0 && (
                  <motion.ul
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="absolute top-full left-0 right-0 z-50 bg-brand-panel border border-brand-text/10 shadow-soft rounded-xl mt-1 overflow-hidden max-h-60 overflow-y-auto"
                  >
                    {suggestions.map((s, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectSuggestion(s)}
                          className="w-full text-left px-4 py-3 hover:bg-brand-text/5 border-b border-brand-text/5 last:border-0 text-sm"
                        >
                          {s.display_name}
                        </button>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field id="checkout-instructions" label="Additional delivery instructions" optional error={errors.instructions}>
              <textarea
                {...fieldProps('instructions')}
                rows={2}
                maxLength={CHECKOUT_LIMITS.instructions}
                placeholder="e.g. Call when you arrive at the gate"
                className={`${inputClass(errors.instructions)} resize-none`}
                onChange={(e) => onChange('instructions', e.target.value)}
                disabled={disabled}
              />
            </Field>
          </div>
        </div>
      </section>

      {isLoggedIn && (
        <label className="flex items-start gap-3 rounded-xl border border-brand-text/10 px-4 py-3.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={saveToProfile}
            onChange={(e) => onSaveToProfileChange(e.target.checked)}
            className="mt-0.5 h-5 w-5 accent-brand-accent flex-shrink-0"
            disabled={disabled}
          />
          <span>
            <span className="block text-sm font-medium text-brand-text">Save changes to my profile</span>
            <span className="block text-xs text-brand-muted mt-0.5">
              Use these details next time. Past orders keep the details they were placed with.
            </span>
          </span>
        </label>
      )}
    </div>
  );
}
