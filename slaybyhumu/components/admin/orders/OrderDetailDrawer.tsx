'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Package,
  MapPin,
  CreditCard,
  User,
  Calendar,
  Printer,
  MessageCircle,
  Copy,
  Check,
  RotateCcw,
} from 'lucide-react';
import ProductThumbnail from '@/components/admin/ProductThumbnail';
import { customerWhatsappLink } from '@/src/lib/contact';
import type { Order } from '@/components/admin/orders/types';
import {
  customerEmail,
  customerName,
  customerPhone,
  customerRawName,
  displayOrderCode,
  paymentBadge,
} from '@/components/admin/orders/orderHelpers';
import OrderFulfillmentForm, {
  type OrderFulfillmentFormProps,
} from '@/components/admin/orders/OrderFulfillmentForm';

interface OrderDetailDrawerProps extends Omit<OrderFulfillmentFormProps, 'selectedOrder'> {
  selectedOrder: Order | null;
  setSelectedOrder: (order: Order | null) => void;
  copiedRef: boolean;
  handleCopyPaystackRef: (ref: string) => Promise<void>;
  handlePrintSlip: (order: Order) => void;
  handleStatusChange: (orderId: string, newStatus: string) => Promise<void>;
  openRefundDialog: (order: Order) => void;
  setOrderToCancel: (order: Order | null) => void;
}

/** Order detail slide-out drawer. */
export default function OrderDetailDrawer({
  selectedOrder,
  setSelectedOrder,
  copiedRef,
  handleCopyPaystackRef,
  handlePrintSlip,
  handleStatusChange,
  openRefundDialog,
  setOrderToCancel,
  ...fulfillmentProps
}: OrderDetailDrawerProps) {
  const selectedWhatsappUrl = selectedOrder
    ? customerWhatsappLink(
        customerPhone(selectedOrder),
        `Hi ${customerRawName(selectedOrder) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(selectedOrder)}.`,
      )
    : null;

  return (
    <AnimatePresence>
      {selectedOrder && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedOrder(null)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[100]"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-full max-w-lg bg-white dark:bg-[#121212] z-[101] shadow-2xl overflow-y-auto border-l border-zinc-200 dark:border-zinc-800"
          >
            <div className="sticky top-0 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md z-10 p-6 border-b border-zinc-100 dark:border-zinc-800/80 flex justify-between items-center gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-zinc-900 dark:text-white">Order Details</h2>
                <p className="font-mono text-xs text-zinc-500 tabular-nums mt-0.5">{displayOrderCode(selectedOrder)}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePrintSlip(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-[#C5A059] text-xs font-semibold transition-all active:scale-95"
                >
                  <Printer size={14} /> Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  aria-label="Close order details"
                  className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl active:scale-95 transition-all text-zinc-500"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Customer Info + WhatsApp */}
              <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                    <User size={13} className="text-[#C5A059]" /> Client Profile
                  </h3>
                  <p className="font-medium text-zinc-900 dark:text-white text-sm">{customerName(selectedOrder, 'Guest')}</p>
                  <p className="text-xs text-zinc-500 mt-0.5 truncate">{customerEmail(selectedOrder)}</p>
                  {customerPhone(selectedOrder) && (
                    <p className="text-xs text-zinc-500 font-mono mt-0.5 tabular-nums">{customerPhone(selectedOrder)}</p>
                  )}
                </div>
                {selectedWhatsappUrl && (
                  <a
                    href={selectedWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold active:scale-95 transition-all shrink-0 shadow-sm"
                  >
                    <MessageCircle size={14} />
                    WhatsApp
                  </a>
                )}
              </div>

              {/* Products Ordered */}
              <div>
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Package size={13} className="text-[#C5A059]" /> Purchased Items ({selectedOrder.items?.length || 0})
                </h3>
                <div className="space-y-3">
                  {selectedOrder.items?.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-3 border border-zinc-100 dark:border-zinc-800/60">
                      <ProductThumbnail
                        src={item.product?.images?.[0]}
                        name={item.product?.name}
                        size="md"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-zinc-900 dark:text-white text-sm truncate">{item.product?.name || 'Product'}</p>
                        <p className="text-xs text-zinc-500 font-mono tabular-nums mt-0.5">
                          Qty: {item.quantity} × ₵{item.price}
                        </p>
                      </div>
                      <p className="font-mono font-semibold text-zinc-900 dark:text-white text-sm tabular-nums">
                        ₵{(item.quantity * item.price).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                  {(!!selectedOrder.deliveryFee || (!!selectedOrder.discountAmount && selectedOrder.discountAmount > 0)) && (
                    <>
                      <div className="flex justify-between items-center text-xs text-zinc-500">
                        <span>Items Subtotal</span>
                        <span className="font-mono tabular-nums">
                          ₵{Number(selectedOrder.subtotal ?? Math.max(0, selectedOrder.totalAmount + (selectedOrder.discountAmount ?? 0) - (selectedOrder.deliveryFee ?? 0))).toLocaleString()}
                        </span>
                      </div>
                      {!!selectedOrder.deliveryFee && (
                        <div className="flex justify-between items-center text-xs text-zinc-500">
                          <span>Delivery Fee</span>
                          <span className="font-mono tabular-nums">₵{Number(selectedOrder.deliveryFee).toLocaleString()}</span>
                        </div>
                      )}
                      {!!selectedOrder.discountAmount && selectedOrder.discountAmount > 0 && (
                        <div className="flex justify-between items-center text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          <span>Promo{selectedOrder.couponCode ? ` (${selectedOrder.couponCode})` : ''}</span>
                          <span className="font-mono tabular-nums">-₵{Number(selectedOrder.discountAmount).toLocaleString()}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Order Total</span>
                    <span className="font-serif text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                      ₵{Number(selectedOrder.totalAmount || 0).toLocaleString()}
                    </span>
                  </div>
                  {!!selectedOrder.processingFee && (
                    <div className="flex justify-between items-center text-[11px] text-zinc-400 pt-1">
                      <span>Paystack Fee (1.95%)</span>
                      <span className="font-mono tabular-nums">+₵{Number(selectedOrder.processingFee).toFixed(2)} (Charged: ₵{Number(selectedOrder.chargedAmount || selectedOrder.totalAmount + selectedOrder.processingFee).toFixed(2)})</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Delivery Address */}
              <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                  <MapPin size={13} className="text-[#C5A059]" /> Delivery Destination
                </h3>
                <p className="text-sm text-zinc-800 dark:text-zinc-200 font-medium">{selectedOrder.shippingAddress?.address}</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {[selectedOrder.shippingAddress?.city, selectedOrder.shippingAddress?.region, selectedOrder.shippingAddress?.country].filter(Boolean).join(', ')}
                </p>
                {selectedOrder.shippingAddress?.postalCode && (
                  <p className="text-xs text-zinc-500 font-mono tabular-nums">{selectedOrder.shippingAddress.postalCode}</p>
                )}
                {selectedOrder.shippingAddress?.deliveryInstructions && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 whitespace-pre-line">
                    <span className="font-semibold">Instructions:</span> {selectedOrder.shippingAddress.deliveryInstructions}
                  </p>
                )}
                {selectedOrder.shippingAddress?.phoneNumber && (
                  <p className="text-xs font-mono font-medium text-zinc-900 dark:text-zinc-300 mt-2 flex items-center gap-1.5 tabular-nums">
                    📞 {selectedOrder.shippingAddress.phoneNumber}
                  </p>
                )}
              </div>

              {/* Payment & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <CreditCard size={13} className="text-[#C5A059]" /> Payment
                  </h3>
                  <p className="font-semibold text-zinc-900 dark:text-white text-xs">{selectedOrder.paymentMethod || 'Paystack'}</p>
                  <span className={`mt-2 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${paymentBadge(selectedOrder.paymentStatus || 'unpaid')}`}>
                    {selectedOrder.paymentStatus || 'unpaid'}
                  </span>
                  {selectedOrder.paystackReference && (
                    <div className="mt-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                      <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Paystack Ref</p>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">
                          {selectedOrder.paystackReference}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPaystackRef(selectedOrder.paystackReference!)}
                          className="text-zinc-400 hover:text-[#C5A059] transition-colors shrink-0"
                          title="Copy Paystack reference"
                        >
                          {copiedRef ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        </button>
                      </div>
                    </div>
                  )}
                  {selectedOrder.stockShortfall && selectedOrder.status !== 'cancelled' && (
                    <p className="mt-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      Some items sold out before payment arrived. Restock them or issue a refund below.
                    </p>
                  )}
                </div>
                <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#C5A059]" /> Timestamp
                  </h3>
                  <p className="font-semibold text-zinc-900 dark:text-white text-xs tabular-nums">{new Date(selectedOrder.createdAt).toLocaleDateString()}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">{new Date(selectedOrder.createdAt).toLocaleTimeString()}</p>
                </div>
              </div>

              {/* Courier / Tracking & Internal Staff Notes */}
              <OrderFulfillmentForm selectedOrder={selectedOrder} {...fulfillmentProps} />

              {/* Admin Actions */}
              <div className="pt-2 space-y-3">
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Update Order Status
                </h3>
                <select
                  aria-label="Update order status"
                  value={selectedOrder.status}
                  onChange={(e) => handleStatusChange(selectedOrder._id, e.target.value)}
                  className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
                >
                  <option value="pending">Pending</option>
                  <option value="processing">Processing</option>
                  <option value="shipped">Shipped</option>
                  <option value="picked_up">Picked Up</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  {selectedOrder.paymentStatus === 'paid' && (
                    <button
                      type="button"
                      onClick={() => openRefundDialog(selectedOrder)}
                      className="w-full py-3 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-rose-100 dark:hover:bg-rose-500/20 active:scale-[0.98] transition-all border border-rose-200 dark:border-rose-500/20 flex items-center justify-center gap-2"
                    >
                      <RotateCcw size={14} /> Issue Refund
                    </button>
                  )}
                  {(selectedOrder.status === 'pending' || selectedOrder.status === 'processing') && (
                    <button
                      type="button"
                      onClick={() => setOrderToCancel(selectedOrder)}
                      className="w-full py-3 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-amber-100 dark:hover:bg-amber-500/20 active:scale-[0.98] transition-all border border-amber-200 dark:border-amber-500/20"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
