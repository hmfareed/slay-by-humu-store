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
  paymentBadge,
  statusBadge,
} from '@/components/admin/orders/orderHelpers';

interface OrdersTableProps {
  loading: boolean;
  filteredOrders: Order[];
  updatingId: string | null;
  openOrderDrawer: (order: Order) => void;
  setOrderToCancel: (order: Order | null) => void;
  handleStatusChange: (orderId: string, newStatus: string) => Promise<void>;
}

/** Table layout of the orders ledger for desktop screens. */
export default function OrdersTable({
  loading,
  filteredOrders,
  updatingId,
  openOrderDrawer,
  setOrderToCancel,
  handleStatusChange,
}: OrdersTableProps) {
  return (
    <div className="hidden md:block bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
            <tr>
              <th className="px-6 py-4">Order ID</th>
              <th className="px-6 py-4">Customer</th>
              <th className="px-6 py-4">Date</th>
              <th className="px-6 py-4">Total</th>
              <th className="px-6 py-4">Payment</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {loading ? (
              <>
                {[1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                    <td className="px-6 py-4">
                      <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded mb-1.5"></div>
                      <div className="h-3 w-36 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                    </td>
                    <td className="px-6 py-4"><div className="h-4 w-20 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-6 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                    <td className="px-6 py-4"><div className="h-7 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 ml-auto">
                        <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800"></div>
                        <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800"></div>
                      </div>
                    </td>
                  </tr>
                ))}
              </>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-zinc-500 text-sm">
                  No orders match your filter criteria.
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => {
                const waUrl = customerWhatsappLink(
                  customerPhone(order),
                  `Hi ${customerRawName(order) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(order)}.`,
                );
                return (
                  <tr key={order._id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors group">
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => openOrderDrawer(order)}
                        className="font-mono font-medium text-xs text-zinc-900 dark:text-white hover:text-[#C5A059] transition-colors tabular-nums text-left"
                      >
                        {displayOrderCode(order)}
                      </button>
                      {order.fulfillment?.trackingNumber && (
                        <p className="text-[10px] font-mono text-zinc-400 mt-0.5 truncate max-w-[140px]">
                          {order.fulfillment.courierName ? `${order.fulfillment.courierName} · ` : ''}
                          {order.fulfillment.trackingNumber}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-zinc-900 dark:text-white text-sm">{customerName(order)}</p>
                      <p className="text-xs text-zinc-500">{customerEmail(order)}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                      ₵{Number(order.totalAmount || 0).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${paymentBadge(order.paymentStatus || 'unpaid')}`}>
                        {order.paymentStatus || 'unpaid'}
                      </span>
                      {order.stockShortfall && order.status !== 'cancelled' && (
                        <span className="mt-1.5 block w-fit px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Short on stock
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {updatingId === order._id ? (
                        <span className="text-xs text-[#C5A059] font-medium flex items-center gap-1.5">
                          <span className="w-3 h-3 border-2 border-[#C5A059]/30 border-t-[#C5A059] rounded-full animate-spin"></span>
                          Updating...
                        </span>
                      ) : (
                        <select
                          aria-label={`Order status for ${displayOrderCode(order)}`}
                          value={order.status}
                          onChange={(e) => handleStatusChange(order._id, e.target.value)}
                          className={`text-xs font-medium rounded-full px-3 py-1.5 focus:outline-none cursor-pointer capitalize transition-all ${statusBadge(order.status)}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="processing">Processing</option>
                          <option value="shipped">Shipped</option>
                          <option value="picked_up">Picked Up</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {waUrl && (
                          <div className="relative group/tooltip flex items-center justify-center">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Message customer on WhatsApp"
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all duration-150"
                            >
                              <MessageCircle size={15} />
                            </a>
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                              WhatsApp
                            </div>
                          </div>
                        )}

                        <div className="relative group/tooltip flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => openOrderDrawer(order)}
                            aria-label="View Order"
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:text-[#C5A059] hover:bg-[#C5A059]/10 active:scale-90 transition-all duration-150"
                          >
                            <Eye size={16} />
                          </button>
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                            View
                          </div>
                        </div>

                        {(order.status === 'pending' || order.status === 'processing') && (
                          <div className="relative group/tooltip flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => setOrderToCancel(order)}
                              aria-label="Cancel Order"
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 active:scale-90 transition-all duration-150"
                            >
                              <Ban size={15} />
                            </button>
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                              Cancel
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
