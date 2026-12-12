'use client';

import { Loader2, Save, RotateCcw } from 'lucide-react';

export const inputClass =
  'w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white text-sm transition-all disabled:opacity-50';
export const labelClass =
  'block text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2';

export function AccessibleSwitch({
  id,
  checked,
  onChange,
  labelledBy,
  ariaLabel,
  disabled,
}: {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#121212] disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-[#C5A059]' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

/** Amber "Unsaved" pill shown in a section header while its form is dirty. */
export function UnsavedBadge() {
  return (
    <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
      Unsaved
    </span>
  );
}

/** Gold primary save button used by each editable section. */
export function SaveButton({
  onClick,
  disabled,
  saving,
  label,
}: {
  onClick: () => void;
  disabled: boolean;
  saving: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
    >
      {saving ? (
        <>
          <Loader2 size={15} className="animate-spin" /> Saving…
        </>
      ) : (
        <>
          <Save size={15} /> {label}
        </>
      )}
    </button>
  );
}

/** Discards unsaved edits in a section, restoring the last saved snapshot. */
export function ResetButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
    >
      <RotateCcw size={14} /> Reset
    </button>
  );
}
