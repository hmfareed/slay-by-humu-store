'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Smartphone,
  Tablet,
  Cpu,
  MapPin,
  UserRound,
  Repeat,
  ShoppingBag,
} from 'lucide-react';
import {
  countryName,
  fetchAdmin,
  formatDay,
  formatDuration,
  formatTime,
  shiftDay,
  todayKey,
  type DeviceType,
  type LoggedVisit,
  type VisitLogPage,
} from './types';

export const DEVICE_ICONS: Record<DeviceType, typeof Smartphone> = {
  mobile: Smartphone,
  tablet: Tablet,
  desktop: Monitor,
  other: Cpu,
};

const RETENTION_DAYS = 90;

function VisitRow({ visit }: { visit: LoggedVisit }) {
  const [open, setOpen] = useState(false);
  const Icon = DEVICE_ICONS[visit.deviceType] ?? Cpu;
  const seconds = (new Date(visit.lastSeenAt).getTime() - new Date(visit.startedAt).getTime()) / 1000;
  const place = [visit.city, countryName(visit.country)].filter(Boolean).join(', ');

  return (
    <li className="px-4 sm:px-5 py-4">
      <div className="grid grid-cols-[auto_1fr] md:grid-cols-[4.5rem_1.3fr_1.4fr_1fr_0.9fr_auto] gap-x-4 gap-y-1.5 items-start">
        <p className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-white md:pt-0.5" title="Ghana time">
          {formatTime(visit.startedAt)}
        </p>

        <div className="min-w-0">
          {visit.customer ? (
            <Link
              href={`/admin/customers/${visit.customer._id}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white hover:text-[#A8853F] dark:hover:text-[#C5A059]"
            >
              <UserRound size={13} className="text-[#A8853F] dark:text-[#C5A059]" />
              <span className="truncate">{visit.customer.name}</span>
            </Link>
          ) : visit.guest ? (
            <Link
              href={visit.guest.search ? `/admin/orders?search=${encodeURIComponent(visit.guest.search)}` : '/admin/customers'}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white hover:text-[#A8853F] dark:hover:text-[#C5A059]"
            >
              <ShoppingBag size={13} className="text-[#A8853F] dark:text-[#C5A059]" />
              <span className="truncate">{visit.guest.name}</span>
            </Link>
          ) : (
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              Visitor <span className="font-mono text-[11px] text-zinc-400">#{visit.visitor}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10px] font-semibold uppercase tracking-wider">
            <span
              className="text-zinc-400"
              title={
                visit.customer && !visit.signedIn
                  ? 'Not signed in during this visit; known from an order placed on this browser'
                  : visit.guest
                    ? 'Checked out as a guest on this browser'
                    : visit.customer
                      ? undefined
                      : 'Hasn’t signed in or ordered on this browser'
              }
            >
              {visit.customer
                ? visit.signedIn
                  ? 'Customer'
                  : 'Customer · signed out'
                : visit.guest
                  ? 'Guest buyer'
                  : 'Not identified'}
            </span>
            {visit.returning && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <Repeat size={10} /> Returning
              </span>
            )}
          </div>
        </div>

        <div className="col-start-2 md:col-start-auto min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-zinc-800 dark:text-zinc-200">
            <Icon size={14} className="text-zinc-400 shrink-0" aria-label={visit.deviceType} />
            <span className="truncate">{visit.deviceName}</span>
          </p>
          <p className="text-[11px] text-zinc-500 truncate">{[visit.os, visit.browser].filter(Boolean).join(' · ') || '—'}</p>
        </div>

        <div className="col-start-2 md:col-start-auto min-w-0 text-xs text-zinc-600 dark:text-zinc-400">
          <p className="flex items-center gap-1.5 truncate">
            <MapPin size={12} className="text-zinc-400 shrink-0" />
            {place || 'Unknown location'}
          </p>
          <p className="text-[11px] text-zinc-500 truncate mt-0.5">From {visit.source || 'direct / typed in'}</p>
        </div>

        <div className="col-start-2 md:col-start-auto text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
          <p>
            <span className="font-semibold text-zinc-900 dark:text-white">{visit.pageViews}</span> page{visit.pageViews === 1 ? '' : 's'}
          </p>
          <p className="text-[11px] text-zinc-500">{formatDuration(seconds)} on site</p>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="col-start-2 md:col-start-auto justify-self-start md:justify-self-end inline-flex items-center gap-1 text-[11px] font-semibold text-[#A8853F] dark:text-[#C5A059]"
        >
          <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          {open ? 'Hide pages' : 'Pages'}
        </button>
      </div>

      {open && (
        <ol className="mt-3 md:ml-[5.5rem] border-l border-zinc-200 dark:border-zinc-800 pl-4 space-y-1.5">
          {visit.pages.map((page, i) => (
            <li key={`${page.at}-${i}`} className="flex gap-3 text-xs">
              <span className="tabular-nums text-zinc-400 w-11 shrink-0">{formatTime(page.at)}</span>
              <Link
                href={page.path}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-zinc-700 dark:text-zinc-300 hover:text-[#A8853F] dark:hover:text-[#C5A059] break-all"
              >
                {page.path}
              </Link>
            </li>
          ))}
          {visit.pageViews > visit.pages.length && (
            <li className="text-[11px] text-zinc-400">Showing the last {visit.pages.length} of {visit.pageViews} pages</li>
          )}
        </ol>
      )}
    </li>
  );
}

export default function VisitLog({
  date,
  onDateChange,
  refreshKey = 0,
}: {
  date: string;
  onDateChange: (day: string) => void;
  refreshKey?: number;
}) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<VisitLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [prevDate, setPrevDate] = useState(date);
  const [prevRefresh, setPrevRefresh] = useState(refreshKey);

  const today = todayKey();
  const earliest = shiftDay(today, -(RETENTION_DAYS - 1));

  // A new day starts from its first page of visits
  if (date !== prevDate) {
    setPrevDate(date);
    setPage(1);
    setLoading(true);
  }
  if (refreshKey !== prevRefresh) {
    setPrevRefresh(refreshKey);
    setLoading(true);
  }

  useEffect(() => {
    let current = true;
    fetchAdmin<VisitLogPage>(`/admin/visits/log?date=${date}&page=${page}`)
      .then((result) => {
        if (!current) return;
        setData(result);
        setFailed(false);
      })
      .catch(() => current && setFailed(true))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [date, page, refreshKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const goToPage = (next: number) => {
    setLoading(true);
    setPage(next);
  };

  return (
    <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
      <div className="p-5 border-b border-zinc-100 dark:border-zinc-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">
            Visits on {formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {data && !loading ? `${data.total} visit${data.total === 1 ? '' : 's'} · ` : ''}times in Ghana time, latest first
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDateChange(shiftDay(date, -1))}
            disabled={date <= earliest}
            aria-label="Previous day"
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] disabled:opacity-40 disabled:hover:border-zinc-200 transition-colors"
          >
            <ChevronLeft size={15} />
          </button>
          <input
            type="date"
            value={date}
            min={earliest}
            max={today}
            onChange={(e) => e.target.value && onDateChange(e.target.value)}
            aria-label="Day"
            className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-sm text-zinc-800 dark:text-zinc-200 dark:[color-scheme:dark]"
          />
          <button
            type="button"
            onClick={() => onDateChange(shiftDay(date, 1))}
            disabled={date >= today}
            aria-label="Next day"
            className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] disabled:opacity-40 disabled:hover:border-zinc-200 transition-colors"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="hidden md:grid grid-cols-[4.5rem_1.3fr_1.4fr_1fr_0.9fr_auto] gap-x-4 px-5 py-2.5 bg-zinc-50 dark:bg-zinc-900/40 text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
        <span>Time</span>
        <span>Visitor</span>
        <span>Device</span>
        <span>Location &amp; source</span>
        <span>Activity</span>
        <span className="w-14" />
      </div>

      {loading ? (
        <div className="p-5 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl" />
          ))}
        </div>
      ) : failed ? (
        <p className="p-10 text-center text-sm text-rose-600 dark:text-rose-400">Couldn&apos;t load the visits. Try refreshing.</p>
      ) : !data || data.visits.length === 0 ? (
        <p className="p-10 text-center text-sm text-zinc-500">No visits on this day.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {data.visits.map((visit) => (
            <VisitRow key={visit._id} visit={visit} />
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-between px-5 py-3 border-t border-zinc-100 dark:border-zinc-800/60 text-xs text-zinc-500">
          <span className="tabular-nums">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1 || loading}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 font-semibold disabled:opacity-40"
            >
              Newer
            </button>
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              disabled={page >= pages || loading}
              className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 font-semibold disabled:opacity-40"
            >
              Older
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
