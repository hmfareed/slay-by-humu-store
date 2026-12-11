'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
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

type SelectOption = {
  value: string;
  label: string;
  detail?: string;
};

function ThemedSelect({
  id,
  value,
  options,
  placeholder,
  error,
  disabled,
  ariaDescribedBy,
  onChange,
}: {
  id: string;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  ariaDescribedBy?: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const typeahead = useRef({ query: '', timer: null as ReturnType<typeof setTimeout> | null });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  useEffect(() => {
    const state = typeahead.current;
    return () => {
      if (state.timer) clearTimeout(state.timer);
    };
  }, []);

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 260 && spaceAbove > spaceBelow);
    }
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const selectOption = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        return;
      case 'Tab':
        setOpen(false);
        return;
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) => (prev < options.length - 1 ? prev + 1 : 0));
        return;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : options.length - 1));
        return;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        return;
      case 'End':
        e.preventDefault();
        setActiveIndex(options.length - 1);
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (activeIndex >= 0 && options[activeIndex]) {
          selectOption(options[activeIndex].value);
        }
        return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (typeahead.current.timer) clearTimeout(typeahead.current.timer);
          typeahead.current.query = (typeahead.current.query + e.key).toLowerCase();
          typeahead.current.timer = setTimeout(() => {
            typeahead.current.query = '';
          }, 500);
          const matchIdx = options.findIndex((o) =>
            o.label.toLowerCase().startsWith(typeahead.current.query),
          );
          if (matchIdx >= 0) setActiveIndex(matchIdx);
        }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`${inputClass(error)} flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed ${
          open ? 'border-brand-accent' : ''
        } ${selected ? 'text-brand-text' : 'text-brand-muted'}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder || 'Select an option'}</span>
        <svg
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-brand-accent' : 'text-brand-muted'
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: openUpward ? 6 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: openUpward ? 6 : -6 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className={`absolute left-0 right-0 z-40 rounded-xl border border-brand-text/15 bg-brand-panel dark:bg-[#191919] shadow-xl shadow-black/10 dark:shadow-2xl dark:shadow-black/70 py-1.5 max-h-64 overflow-y-auto overscroll-contain ${
              openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li key={opt.value || '__empty__'} role="presentation">
                  <button
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    id={`${id}-option-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectOption(opt.value)}
                    className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-brand-accent/15 text-brand-accent font-medium'
                        : isActive
                          ? 'bg-brand-text/10 text-brand-text'
                          : 'text-brand-text/90 hover:bg-brand-text/5'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      {opt.detail ? (
                        <span className="text-xs text-brand-muted tabular-nums">{opt.detail}</span>
                      ) : null}
                      {isSelected ? (
                        <svg className="w-4 h-4 text-brand-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M5 13l4 4L19 7" />
                        </svg>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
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
              <ThemedSelect
                id="checkout-saved-address"
                value={selectedAddressId}
                options={[
                  ...savedAddresses.map((a) => ({ value: a._id, label: a.label })),
                  { value: '', label: 'A new address' },
                ]}
                onChange={onSelectAddress}
                disabled={disabled}
              />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field id="checkout-region" label="Region" required error={errors.region}>
            <ThemedSelect
              id="checkout-region"
              value={findRegionRate(regionOptions, values.region)?.region ?? ''}
              options={regionOptions.map((r) => ({
                value: r.region,
                label: r.region,
                detail: r.fee > 0 ? `₵${r.fee.toFixed(2)}` : undefined,
              }))}
              placeholder="Select region"
              error={errors.region}
              disabled={disabled}
              ariaDescribedBy={errors.region ? 'checkout-region-error' : undefined}
              onChange={(region) => onChange('region', region)}
            />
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
