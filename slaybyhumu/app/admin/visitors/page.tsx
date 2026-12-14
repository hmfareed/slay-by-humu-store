'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import BreakdownCard from '@/components/admin/visitors/BreakdownCard';
import VisitLog, { DEVICE_ICONS } from '@/components/admin/visitors/VisitLog';
import {
  RANGES,
  countryName,
  fetchAdmin,
  formatDuration,
  percent,
  todayKey,
  type DeviceType,
  type VisitStats,
} from '@/components/admin/visitors/types';

const VisitsChart = dynamic(() => import('@/components/admin/visitors/VisitsChart'), {
  ssr: false,
  loading: () => <div className="h-full w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/40 animate-pulse" />,
});

const DEVICE_LABELS: Record<DeviceType, string> = {
  mobile: 'Phones',
  tablet: 'Tablets',
  desktop: 'Computers',
  other: 'Other devices',
};

function StatTile({ label, value, note }: { label: string; value: string | number; note: string }) {
  return (
    <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm hover:border-[#C5A059]/40 transition-colors">
      <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
        {value}
      </p>
      <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">{note}</p>
    </div>
  );
}

export default function AdminVisitorsPage() {
  const [days, setDays] = useState<number>(7);
  const [stats, setStats] = useState<VisitStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedDay, setSelectedDay] = useState(todayKey);

  useEffect(() => {
    let current = true;
    fetchAdmin<VisitStats>(`/admin/visits?days=${days}`)
      .then((result) => {
        if (!current) return;
        setStats(result);
        setFailed(false);
      })
      .catch(() => current && setFailed(true))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [days, refreshKey]);

  const refresh = () => {
    setLoading(true);
    setRefreshKey((k) => k + 1);
  };

  const totals = stats?.totals;
  const today = stats?.today;
  const rangeLabel = `last ${days} days`;

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">Visitors</h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Who&apos;s visiting the store: visits per day, when people came, and the devices they used.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl p-1" role="group" aria-label="Period">
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => {
                  if (range === days) return;
                  setLoading(true);
                  setDays(range);
                }}
                aria-pressed={days === range}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                  days === range
                    ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-900'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {range}d
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={refresh}
            aria-label="Refresh"
            className="p-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
          </button>
        </div>
      </div>

      {failed && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="flex-shrink-0" />
            <p className="text-sm font-medium">Couldn&apos;t load visitor numbers.</p>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold active:scale-95 transition-all"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Headline numbers */}
      <div className={`grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 ${loading && !stats ? 'animate-pulse' : ''}`}>
        <StatTile
          label="Visits today"
          value={today?.visits ?? '—'}
          note={today ? `${today.visitors} visitor${today.visitors === 1 ? '' : 's'} · ${today.pageViews} page views` : 'Ghana time'}
        />
        <StatTile
          label={`Visits, ${rangeLabel}`}
          value={totals?.visits ?? '—'}
          note={totals ? `${totals.visitors} different visitor${totals.visitors === 1 ? '' : 's'}` : ''}
        />
        <StatTile
          label="Pages per visit"
          value={totals?.visits ? (totals.pageViews / totals.visits).toFixed(1) : '—'}
          note={totals ? `${percent(totals.bounces, totals.visits)}% left after one page` : ''}
        />
        <StatTile
          label="Time on site"
          value={totals?.visits ? formatDuration(totals.avgDurationSeconds) : '—'}
          note={totals ? `Average · ${percent(totals.returningVisits, totals.visits)}% returning visitors` : ''}
        />
      </div>

      {/* Visits per day */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 md:p-6 shadow-sm">
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h2 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Visits per day</h2>
          <p className="text-[11px] text-zinc-500">Click a day to see its visits</p>
        </div>
        <div className="h-64">
          {stats && <VisitsChart data={stats.daily} selected={selectedDay} onSelect={setSelectedDay} />}
        </div>
      </div>

      {/* Breakdowns */}
      {stats && totals && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6">
          <BreakdownCard
            title="Device type"
            total={totals.visits}
            rows={stats.devices.map((d) => {
              const Icon = DEVICE_ICONS[d.type] ?? DEVICE_ICONS.other;
              return {
                key: d.type,
                value: d.visits,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Icon size={13} className="text-zinc-400" /> {DEVICE_LABELS[d.type] ?? d.type}
                  </span>
                ),
              };
            })}
          />
          <BreakdownCard
            title="Devices"
            total={totals.visits}
            rows={stats.deviceNames.map((d) => ({ key: d.name, label: d.name, value: d.visits }))}
          />
          <BreakdownCard
            title="Where visitors came from"
            total={totals.visits}
            rows={stats.sources.map((s) => ({ key: s.source ?? '-', label: s.source ?? 'Direct / typed in', value: s.visits }))}
          />
          <BreakdownCard
            title="Most viewed pages"
            total={totals.pageViews}
            unit="views"
            rows={stats.pages.map((p) => ({ key: p.path, label: <span className="font-mono">{p.path}</span>, value: p.views }))}
          />
          <BreakdownCard
            title="Countries"
            total={totals.visits}
            rows={stats.countries.map((c) => ({ key: c.country ?? '-', label: countryName(c.country) ?? 'Unknown', value: c.visits }))}
          />
          <BreakdownCard
            title="Who visited"
            total={totals.visits}
            rows={
              totals.visits
                ? [
                    { key: 'customers', label: 'Customers with an account', value: stats.people.customers },
                    { key: 'guests', label: 'Guest buyers', value: stats.people.guests },
                    { key: 'anonymous', label: 'Not identified yet', value: stats.people.anonymous },
                  ].filter((row) => row.value > 0)
                : []
            }
          />
        </div>
      )}

      {/* Each visit on the chosen day */}
      <VisitLog date={selectedDay} onDateChange={setSelectedDay} refreshKey={refreshKey} />

      <p className="flex items-start gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 max-w-3xl">
        <ShieldCheck size={13} className="shrink-0 mt-0.5" />
        Visits are kept for 90 days. IP addresses aren&apos;t stored; locations are approximate. Your own visits while
        signed in as an admin aren&apos;t counted. Every visitor is counted, signed in or not; once someone orders (as a
        guest or with an account), their visits from that browser show their name. Some phones only report a general name such
        as &ldquo;Android phone&rdquo;.
      </p>
    </div>
  );
}
