'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Clock } from 'lucide-react';

interface StaleCleanupDialogProps {
  showStaleCleanup: boolean;
  setShowStaleCleanup: (open: boolean) => void;
  staleHours: 24 | 48 | 72;
  setStaleHours: (hours: 24 | 48 | 72) => void;
  staleSelectedCount: number;
  isCleaningStale: boolean;
  handleConfirmStaleCleanup: () => Promise<void>;
}

/** Dialog for cancelling abandoned unpaid pending orders. */
export default function StaleCleanupDialog({
  showStaleCleanup,
  setShowStaleCleanup,
  staleHours,
  setStaleHours,
  staleSelectedCount,
  isCleaningStale,
  handleConfirmStaleCleanup,
}: StaleCleanupDialogProps) {
  return (
    <AnimatePresence>
      {showStaleCleanup && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isCleaningStale && setShowStaleCleanup(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stale-cleanup-title"
            className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-4 mx-auto text-amber-600">
              <Clock size={22} />
            </div>
            <div className="text-center mb-5">
              <h3 id="stale-cleanup-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                Cancel Abandoned Unpaid Orders?
              </h3>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                Only <span className="font-semibold text-zinc-800 dark:text-zinc-200">unpaid pending</span> orders older than your selected window will be marked cancelled. Paid orders are never touched.
              </p>
            </div>

            <div className="mb-5 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-center">
                Cancel unpaid orders older than:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {([24, 48, 72] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setStaleHours(h)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                      staleHours === h
                        ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-950 border-transparent'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-[#C5A059]/50'
                    }`}
                  >
                    {h} hours
                  </button>
                ))}
              </div>
              <p className="text-center text-xs text-zinc-600 dark:text-zinc-400 pt-1">
                Matches <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">{staleSelectedCount}</span> unpaid order{staleSelectedCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void handleConfirmStaleCleanup()}
                disabled={isCleaningStale || staleSelectedCount === 0}
                className="w-full py-3 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                {isCleaningStale ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    Cancelling...
                  </>
                ) : (
                  `Cancel ${staleSelectedCount} Unpaid Order${staleSelectedCount === 1 ? '' : 's'}`
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowStaleCleanup(false)}
                disabled={isCleaningStale}
                className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
