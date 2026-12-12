'use client';

import { RefreshCw, Download, Clock, Plus, AlertCircle } from 'lucide-react';
import { exportOrdersCsv } from '@/src/lib/adminOrderExport';
import type { Order } from '@/components/admin/orders/types';

interface OrdersHeaderProps {
  filteredOrders: Order[];
  loading: boolean;
  stale24Count: number;
  setShowRecordManualOrder: (open: boolean) => void;
  setShowStaleCleanup: (open: boolean) => void;
  triggerRefresh: () => void;
}

/** Page title plus the Record / Clean Up / Export / Refresh actions. */
export default function OrdersHeader({
  filteredOrders,
  loading,
  stale24Count,
  setShowRecordManualOrder,
  setShowStaleCleanup,
  triggerRefresh,
}: OrdersHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
          Orders Ledger
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
          Track, verify, and fulfill client transactions across Ghana and worldwide.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
        <button
          type="button"
          onClick={() => setShowRecordManualOrder(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all duration-150 shadow-sm"
        >
          <Plus size={15} />
          Record Order
        </button>
        {stale24Count > 0 && (
          <button
            type="button"
            onClick={() => setShowStaleCleanup(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500/10 hover:bg-amber-600 text-amber-700 dark:text-amber-400 hover:text-white border border-amber-500/30 rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all duration-150 shadow-sm"
          >
            <Clock size={14} />
            Clean Up Unpaid ({stale24Count})
          </button>
        )}
        <button
          type="button"
          onClick={() => exportOrdersCsv(filteredOrders)}
          disabled={filteredOrders.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-40"
        >
          <Download size={14} />
          Export CSV ({filteredOrders.length})
        </button>
        <button
          type="button"
          onClick={triggerRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
          Refresh
        </button>
      </div>
    </div>
  );
}

interface OrdersErrorBannerProps {
  errorMessage: string | null;
  triggerRefresh: () => void;
}

/** Error alert banner with a retry button. */
export function OrdersErrorBanner({ errorMessage, triggerRefresh }: OrdersErrorBannerProps) {
  if (!errorMessage) return null;
  return (
    <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
      <div className="flex items-center gap-3">
        <AlertCircle size={20} className="flex-shrink-0" />
        <p className="text-sm font-medium">{errorMessage}</p>
      </div>
      <button
        type="button"
        onClick={triggerRefresh}
        className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold active:scale-95 transition-all"
      >
        <RefreshCw size={14} /> Retry
      </button>
    </div>
  );
}
