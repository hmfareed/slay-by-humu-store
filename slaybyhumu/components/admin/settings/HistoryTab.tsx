import type { SettingsChangeEntry } from '@/src/lib/storeSettings';
import { formatChangeSummary } from './utils';

/** Change History tab panel: audit log of recent settings changes. */
export default function HistoryTab({ changeHistory }: { changeHistory: SettingsChangeEntry[] }) {
  return (
    <section
      id="settings-panel-history"
      role="tabpanel"
      aria-labelledby="settings-tab-history"
      className="p-5 sm:p-6 md:p-8 space-y-6"
    >
      <div>
        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
          Settings Change History
        </h2>
        <p className="text-xs text-zinc-500">
          Audit log of recent storefront, delivery fee, availability, and notification changes.
        </p>
      </div>

      {changeHistory.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
          No changes recorded yet. Updates to store settings will appear here.
        </div>
      ) : (
        <ol className="space-y-3">
          {changeHistory.map((entry, idx) => (
            <li
              key={`${entry.changedAt}-${idx}`}
              className="rounded-xl border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-zinc-900/50 p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {entry.changedByName || 'Admin'}
                </span>
                <time
                  dateTime={entry.changedAt}
                  className="font-mono text-[11px] text-zinc-500"
                >
                  {new Date(entry.changedAt).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                {entry.changes.map((c, i) => (
                  <li key={`${c.field}-${i}`}>{formatChangeSummary(c)}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
