'use client';

import { AlertTriangle } from 'lucide-react';

/** Confirmation modal shown when switching tabs with unsaved changes. */
export default function UnsavedChangesDialog({
  onStay,
  onDiscard,
}: {
  onStay: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="bg-white dark:bg-[#161616] border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3
              id="unsaved-dialog-title"
              className="font-serif text-lg font-bold text-zinc-900 dark:text-white"
            >
              Unsaved changes
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              You have unsaved changes in this section. If you switch tabs now, those changes will be discarded.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onStay}
            className="px-4 py-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Stay Here
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold uppercase tracking-wider transition-colors"
          >
            Discard &amp; Switch
          </button>
        </div>
      </div>
    </div>
  );
}
