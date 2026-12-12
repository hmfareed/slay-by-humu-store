'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert, CheckCircle2, RotateCcw, ChevronDown, RefreshCw } from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { setCachedUser } from '@/src/lib/session';

type Source = 'server' | 'api' | 'client';

interface RecordedError {
  _id: string;
  source: Source;
  name: string;
  message: string;
  stack?: string;
  path?: string;
  method?: string;
  digest?: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  resolved: boolean;
}

const SOURCES: Record<Source, { label: string; hint: string; className: string }> = {
  server: { label: 'Page', hint: 'A page failed on the server', className: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' },
  api: { label: 'Request', hint: 'A request (e.g. checkout or payment) failed on the server', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
  client: { label: 'Browser', hint: "Something failed in a customer's browser", className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' },
};

const timeAgo = (iso: string) => {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const units: [number, string][] = [
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
  ];
  for (const [size, unit] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
    }
  }
  return 'just now';
};

export default function AdminDiagnosticsPanel() {
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [errors, setErrors] = useState<RecordedError[]>([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let current = true;

    const load = async () => {
      try {
        const res = await fetch(`${API_URL}/admin/errors?status=${status}`, { cache: 'no-store' });
        if (!current) return;

        if (res.status === 401) {
          setCachedUser(null);
          window.location.href = '/login?expired=true';
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (!current) return;
        setErrors(Array.isArray(data.errors) ? data.errors : []);
        setCounts(data.counts ?? { open: 0, resolved: 0 });
        setFailed(false);
      } catch {
        if (!current) return;
        setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    };

    void load();
    return () => {
      current = false;
    };
  }, [status, refreshKey]);

  const setResolved = async (id: string, resolved: boolean) => {
    setUpdating(id);
    try {
      const res = await fetch(`${API_URL}/admin/errors/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved }),
      });
      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }
      if (res.ok) {
        setErrors((list) => list.filter((e) => e._id !== id));
        setCounts((c) =>
          resolved
            ? { open: Math.max(0, c.open - 1), resolved: c.resolved + 1 }
            : { open: c.open + 1, resolved: Math.max(0, c.resolved - 1) },
        );
      }
    } finally {
      setUpdating(null);
    }
  };

  const tabButton = (value: 'open' | 'resolved', label: string, count: number) => (
    <button
      type="button"
      onClick={() => {
        if (status === value) return;
        setLoading(true);
        setStatus(value);
      }}
      className={`px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
        status === value
          ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-900'
          : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
      }`}
    >
      {label} <span className="ml-1 tabular-nums opacity-70">{count}</span>
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
            System Diagnostics &amp; Error Log
          </h2>
          <p className="text-xs text-zinc-500 max-w-2xl">
            Technical errors encountered on the storefront or API, grouped by cause. Mark resolved once fixed; entries are automatically cleared after 30 days.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setRefreshKey((k) => k + 1);
          }}
          disabled={loading}
          className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] transition-all disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
          Refresh
        </button>
      </div>

      <div className="flex gap-2">
        {tabButton('open', 'Open', counts.open)}
        {tabButton('resolved', 'Resolved', counts.resolved)}
      </div>

      <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl" />
            ))}
          </div>
        ) : failed ? (
          <p className="p-10 text-center text-sm text-rose-600 dark:text-rose-400">
            Couldn&apos;t load error diagnostics. Click Refresh to try again.
          </p>
        ) : errors.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-500" size={26} />
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {status === 'open' ? 'No open errors' : 'No resolved errors'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              {status === 'open'
                ? 'Nothing has gone wrong for customers recently.'
                : 'Errors you mark resolved show up here.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {errors.map((e) => {
              const source = SOURCES[e.source];
              const isOpen = expanded === e._id;
              return (
                <li key={e._id} className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    <TriangleAlert size={16} className="text-[#C5A059] mt-0.5 flex-shrink-0 hidden sm:block" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span
                          title={source.hint}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${source.className}`}
                        >
                          {source.label}
                        </span>
                        <span className="text-xs font-mono text-zinc-500 truncate">
                          {e.method ? `${e.method} ` : ''}
                          {e.path || 'unknown page'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white break-words">
                        {e.name && e.name !== 'Error' ? `${e.name}: ` : ''}
                        {e.message || 'No message'}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                        {e.count} time{e.count === 1 ? '' : 's'} · last {timeAgo(e.lastSeen)} · first{' '}
                        {new Date(e.firstSeen).toLocaleDateString()}
                      </p>
                      {(e.stack || e.digest) && (
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : e._id)}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#A8853F] dark:text-[#C5A059]"
                        >
                          <ChevronDown size={12} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          {isOpen ? 'Hide stack trace' : 'Show stack trace'}
                        </button>
                      )}
                      {isOpen && (
                        <div className="mt-2 space-y-2">
                          {e.digest && (
                            <p className="text-[11px] text-zinc-500">
                              Vercel log reference:{' '}
                              <span className="font-mono text-zinc-700 dark:text-zinc-300">{e.digest}</span>
                            </p>
                          )}
                          {e.stack && (
                            <pre className="text-[11px] leading-relaxed bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-all text-zinc-600 dark:text-zinc-400 max-h-72">
                              {e.stack}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void setResolved(e._id, !e.resolved)}
                      disabled={updating === e._id}
                      className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold uppercase tracking-wider border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 active:scale-95 transition-all"
                    >
                      {e.resolved ? (
                        <>
                          <RotateCcw size={12} /> Reopen
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={12} /> Resolve
                        </>
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
