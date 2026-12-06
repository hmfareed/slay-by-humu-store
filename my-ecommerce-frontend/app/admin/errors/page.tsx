'use client';

import { useEffect, useState } from 'react';
import { TriangleAlert, CheckCircle2, RotateCcw, ChevronDown } from 'lucide-react';
import { API_URL } from '@/src/lib/api';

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
  const units: [number, string][] = [[86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [size, unit] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
    }
  }
  return 'just now';
};

export default function AdminErrorsPage() {
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [errors, setErrors] = useState<RecordedError[]>([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  // Loads the chosen tab. State is only set in the promise callbacks, and a
  // response for a tab that's no longer shown is ignored.
  useEffect(() => {
    let current = true;
    fetch(`${API_URL}/admin/errors?status=${status}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (!current) return;
        setErrors(data.errors);
        setCounts(data.counts);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [status]);

  const setResolved = async (id: string, resolved: boolean) => {
    setUpdating(id);
    try {
      const res = await fetch(`${API_URL}/admin/errors/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved }),
      });
      if (res.ok) {
        setErrors((list) => list.filter((e) => e._id !== id));
        setCounts((c) => (resolved ? { open: c.open - 1, resolved: c.resolved + 1 } : { open: c.open + 1, resolved: c.resolved - 1 }));
      }
    } finally {
      setUpdating(null);
    }
  };

  const tab = (value: 'open' | 'resolved', label: string, count: number) => (
    <button
      type="button"
      onClick={() => {
        setLoading(true);
        setStatus(value);
      }}
      className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
        status === value
          ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-900'
          : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
      }`}
    >
      {label} <span className="ml-1 tabular-nums opacity-70">{count}</span>
    </button>
  );

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-serif text-2xl font-bold text-zinc-900 dark:text-white">Errors</h1>
        <p className="text-xs text-zinc-500 mt-1 max-w-2xl">
          Problems customers ran into on the site, grouped so repeats show as one entry. Mark one resolved once it&apos;s fixed;
          it reopens by itself if it happens again. Entries are deleted 30 days after they last happened.
        </p>
      </div>

      <div className="flex gap-2">
        {tab('open', 'Open', counts.open)}
        {tab('resolved', 'Resolved', counts.resolved)}
      </div>

      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => <div key={i} className="h-14 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl" />)}
          </div>
        ) : failed ? (
          <p className="p-10 text-center text-sm text-rose-600 dark:text-rose-400">Couldn&apos;t load errors. Please refresh the page.</p>
        ) : errors.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-500" size={28} />
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {status === 'open' ? 'No open errors' : 'No resolved errors'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              {status === 'open' ? 'Nothing has gone wrong for customers recently.' : 'Errors you mark resolved show up here.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {errors.map((e) => {
              const source = SOURCES[e.source];
              const isOpen = expanded === e._id;
              return (
                <li key={e._id} className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    <TriangleAlert size={16} className="text-[#C5A059] mt-0.5 flex-shrink-0 hidden sm:block" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span title={source.hint} className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${source.className}`}>
                          {source.label}
                        </span>
                        <span className="text-xs font-mono text-zinc-500 truncate">
                          {e.method ? `${e.method} ` : ''}{e.path || 'unknown page'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white break-words">
                        {e.name && e.name !== 'Error' ? `${e.name}: ` : ''}{e.message || 'No message'}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                        {e.count} time{e.count === 1 ? '' : 's'} · last {timeAgo(e.lastSeen)} · first {new Date(e.firstSeen).toLocaleDateString()}
                      </p>
                      {(e.stack || e.digest) && (
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : e._id)}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#A8853F] dark:text-[#C5A059]"
                        >
                          <ChevronDown size={12} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          {isOpen ? 'Hide details' : 'Details'}
                        </button>
                      )}
                      {isOpen && (
                        <div className="mt-2 space-y-2">
                          {e.digest && (
                            <p className="text-[11px] text-zinc-500">
                              Vercel log reference: <span className="font-mono text-zinc-700 dark:text-zinc-300">{e.digest}</span>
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
                      onClick={() => setResolved(e._id, !e.resolved)}
                      disabled={updating === e._id}
                      className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold uppercase tracking-wider border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 active:scale-95 transition-all"
                    >
                      {e.resolved ? <><RotateCcw size={12} /> Reopen</> : <><CheckCircle2 size={12} /> Resolve</>}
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
