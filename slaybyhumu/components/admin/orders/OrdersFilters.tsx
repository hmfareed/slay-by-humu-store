'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Search, AlertTriangle } from 'lucide-react';
import { STATUS_TABS, type Order, type PaymentFilterValue } from '@/components/admin/orders/types';
import { formatOrderStatus } from '@/components/admin/orders/orderHelpers';

interface OrdersStatusTabsProps {
  orders: Order[];
  statusFilter: string;
  setStatusFilter: (status: string) => void;
}

/** Status filter tabs with per-status counts. */
export function OrdersStatusTabs({ orders, statusFilter, setStatusFilter }: OrdersStatusTabsProps) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 text-zinc-600 dark:text-zinc-400 scrollbar-none">
      {STATUS_TABS.map((tab) => {
        const isSelected = statusFilter === tab;
        const count = orders.filter((o) => tab === 'all' || o.status === tab).length;
        return (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium uppercase tracking-wider transition-all duration-150 capitalize whitespace-nowrap active:scale-95 flex items-center gap-1.5 ${
              isSelected
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm border border-zinc-900 dark:border-zinc-100 font-semibold'
                : 'bg-white dark:bg-[#121212] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span>{formatOrderStatus(tab)}</span>
            <span
              className={`font-mono text-[11px] tabular-nums px-1.5 py-0.2 rounded-md ${
                isSelected
                  ? 'bg-zinc-700 text-zinc-200 dark:bg-zinc-300 dark:text-zinc-800'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface OrdersToolbarProps {
  orders: Order[];
  search: string;
  setSearch: (value: string) => void;
  paymentFilter: PaymentFilterValue;
  setPaymentFilter: (value: PaymentFilterValue) => void;
  paidCount: number;
  unpaidCount: number;
  refundedCount: number;
  shortfallCount: number;
  shortfallOnly: boolean;
  setShortfallOnly: Dispatch<SetStateAction<boolean>>;
  fromDate: string;
  setFromDate: (value: string) => void;
  toDate: string;
  setToDate: (value: string) => void;
  setLoading: (loading: boolean) => void;
}

/** Search box, payment filter, shortfall chip and date range. */
export function OrdersToolbar({
  orders,
  search,
  setSearch,
  paymentFilter,
  setPaymentFilter,
  paidCount,
  unpaidCount,
  refundedCount,
  shortfallCount,
  shortfallOnly,
  setShortfallOnly,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  setLoading,
}: OrdersToolbarProps) {
  return (
    <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between shadow-sm">
      <div className="relative flex-1 min-w-0 lg:max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
        <input
          type="text"
          placeholder="Search order #, client, Paystack ref, tracking..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 transition-all text-zinc-800 dark:text-zinc-200 text-sm font-sans"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Payment status filter */}
        <select
          aria-label="Filter by payment status"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value as PaymentFilterValue)}
          className="px-3 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300"
        >
          <option value="all">All Payments ({orders.length})</option>
          <option value="paid">Paid ({paidCount})</option>
          <option value="unpaid">Unpaid ({unpaidCount})</option>
          <option value="refunded">Refunded ({refundedCount})</option>
        </select>

        {/* Shortfall toggle chip */}
        {(shortfallCount > 0 || shortfallOnly) && (
          <button
            type="button"
            onClick={() => setShortfallOnly((prev) => !prev)}
            className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              shortfallOnly
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
            }`}
          >
            <AlertTriangle size={13} />
            Short on stock ({shortfallCount})
          </button>
        )}

        {/* Date range */}
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setLoading(true);
              setFromDate(e.target.value);
            }}
            className="px-3 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300 font-mono"
          />
          <span className="text-zinc-400 text-xs uppercase tracking-wider font-semibold">to</span>
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setLoading(true);
              setToDate(e.target.value);
            }}
            className="px-3 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300 font-mono"
          />
        </div>
      </div>
    </div>
  );
}
