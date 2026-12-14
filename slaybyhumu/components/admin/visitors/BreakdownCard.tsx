import type { ReactNode } from 'react';
import { percent } from './types';

export type BreakdownRow = { key: string; label: ReactNode; value: number };

// A short ranked list with each row's share of the total, e.g. visits by device
export default function BreakdownCard({
  title,
  rows,
  total,
  unit = 'visits',
  empty = 'No visits yet',
}: {
  title: string;
  rows: BreakdownRow[];
  total: number;
  unit?: string;
  empty?: string;
}) {
  return (
    <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 shadow-sm">
      <h3 className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 mb-4">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-zinc-400 py-4">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const share = percent(row.value, total);
            return (
              <li key={row.key} title={`${row.value} ${unit} (${share}%)`}>
                <div className="flex items-center justify-between gap-3 text-xs mb-1">
                  <span className="truncate text-zinc-700 dark:text-zinc-300 min-w-0">{row.label}</span>
                  <span className="tabular-nums text-zinc-500 shrink-0">
                    <span className="font-semibold text-zinc-900 dark:text-white">{row.value}</span> · {share}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800/70 overflow-hidden">
                  <div className="h-full rounded-full bg-[#A8853F] dark:bg-[#C5A059]" style={{ width: `${Math.max(share, 2)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
