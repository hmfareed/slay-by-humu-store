'use client';

import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useTheme } from 'next-themes';
import { formatDay, type DayCount } from './types';

// The darker gold keeps 3:1 contrast against the white card in light mode
const BAR = { light: '#A8853F', dark: '#C5A059' };

function DayTooltip({ active, payload }: { active?: boolean; payload?: { payload: DayCount }[] }) {
  const day = active ? payload?.[0]?.payload : undefined;
  if (!day) return null;
  return (
    <div className="rounded-xl border border-[#C5A059]/30 bg-[#121212]/95 px-3 py-2 shadow-xl text-xs">
      <p className="text-zinc-400 mb-1">{formatDay(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
      <p className="text-white tabular-nums">
        <span className="font-semibold">{day.visits}</span> visit{day.visits === 1 ? '' : 's'}
      </p>
      <p className="text-zinc-400 tabular-nums">
        {day.visitors} visitor{day.visitors === 1 ? '' : 's'} · {day.pageViews} page view{day.pageViews === 1 ? '' : 's'}
      </p>
      <p className="text-[10px] text-zinc-500 mt-1">Click to see this day&apos;s visits</p>
    </div>
  );
}

export default function VisitsChart({
  data,
  selected,
  onSelect,
}: {
  data: DayCount[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  const { resolvedTheme } = useTheme();
  const fill = resolvedTheme === 'dark' ? BAR.dark : BAR.light;
  const short = data.length <= 14;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#3f3f46" opacity={0.15} />
        <XAxis
          dataKey="date"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11, fill: '#71717a' }}
          tickFormatter={(day: string) => formatDay(day, short ? { weekday: 'short', day: 'numeric' } : { day: 'numeric', month: 'short' })}
          interval="preserveStartEnd"
          minTickGap={12}
          dy={10}
        />
        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#71717a' }} allowDecimals={false} />
        <Tooltip cursor={{ fill: 'rgba(197, 160, 89, 0.08)' }} content={<DayTooltip />} />
        <Bar
          dataKey="visits"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
          className="cursor-pointer"
          onClick={(entry) => {
            const day = (entry as { payload?: DayCount }).payload?.date;
            if (day) onSelect(day);
          }}
        >
          {data.map((day) => (
            <Cell key={day.date} fill={fill} fillOpacity={day.date === selected ? 1 : 0.55} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
