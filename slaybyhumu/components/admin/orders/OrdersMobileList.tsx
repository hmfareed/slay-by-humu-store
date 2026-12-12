'use client';

import { Eye, Ban, MessageCircle } from 'lucide-react';
import { customerWhatsappLink } from '@/src/lib/contact';
import type { Order } from '@/components/admin/orders/types';
import {
  customerEmail,
  customerName,
  customerPhone,
  customerRawName,
  displayOrderCode,
  formatOrderStatus,
  paymentBadge,
  statusBadge,
} from '@/components/admin/orders/orderHelpers';

interface OrdersMobileListProps {
  loading: boolean;
  filteredOrders: Order[];
  openOrderDrawer: (order: Order) => void;
  setOrderToCancel: (order: Order | null) => void;
}

/** Card layout of the orders ledger for small screens. */
export default function OrdersMobileList({
  loading,
  filteredOrders,
  openOrderDrawer,
  setOrderToCancel,
}: OrdersMobileListProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:hidden">
      {loading ? (
        <>
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm animate-pulse space-y-3">
              <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
              <div className="h-3 w-40 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
              <div className="h-10 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl"></div>
            </div>
          ))}
        </>
      ) : filteredOrders.length === 0 ? (
        <div className="py-16 text-center text-zinc-500 text-sm">No orders match your filter.</div>
      ) : (
        filteredOrders.map((order) => {
          const waUrl = customerWhatsappLink(
            customerPhone(order),
            `Hi ${customerRawName(order) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(order)}.`,
          );
          return (
            <div key={order._id} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-bold text-zinc-900 dark:text-white tabular-nums">
                    {displayOrderCode(order)}
                  </span>
                  <p className="font-semibold text-zinc-900 dark:text-white text-sm mt-0.5 truncate">
                    {customerName(order)}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">{customerEmail(order)}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${statusBadge(order.status)}`}>
                    {formatOrderStatus(order.status)}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${paymentBadge(order.paymentStatus || 'unpaid')}`}>
                    {order.paymentStatus || 'unpaid'}
                  </span>
                </div>
              </div>

              {order.stockShortfall && order.status !== 'cancelled' && (
                <div className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[11px] font-medium">
                  Short on stock — restock or issue refund
                </div>
              )}

              <div className="flex justify-between items-center py-2.5 border-y border-zinc-100 dark:border-zinc-800/60">
                <span className="text-xs text-zinc-500 tabular-nums">
                  {new Date(order.createdAt).toLocaleDateString()}
                </span>
                <span className="font-mono font-bold text-zinc-900 dark:text-white tabular-nums text-sm">
                  ₵{Number(order.totalAmount || 0).toLocaleString()}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Message on WhatsApp"
                    className="w-9 h-9 flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white active:scale-90 rounded-xl transition-all"
                  >
                    <MessageCircle size={15} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => openOrderDrawer(order)}
                  aria-label="View Order"
                  className="w-9 h-9 flex items-center justify-center bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:text-[#C5A059] active:scale-90 rounded-xl transition-all"
                >
                  <Eye size={16} />
                </button>
                {(order.status === 'pending' || order.status === 'processing') && (
                  <button
                    type="button"
                    onClick={() => setOrderToCancel(order)}
                    aria-label="Cancel Order"
                    className="w-9 h-9 flex items-center justify-center bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white active:scale-90 rounded-xl transition-all"
                  >
                    <Ban size={15} />
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
