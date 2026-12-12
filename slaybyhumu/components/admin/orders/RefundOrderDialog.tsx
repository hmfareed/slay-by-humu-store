'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import type { Order } from '@/components/admin/orders/types';
import { customerName, displayOrderCode } from '@/components/admin/orders/orderHelpers';

interface RefundOrderDialogProps {
  orderToRefund: Order | null;
  setOrderToRefund: (order: Order | null) => void;
  refundReason: string;
  setRefundReason: (value: string) => void;
  refundManualOnly: boolean;
  setRefundManualOnly: (value: boolean) => void;
  isRefunding: boolean;
  handleConfirmRefund: () => Promise<void>;
}

/** Refund confirmation dialog (Paystack refund or manual record). */
export default function RefundOrderDialog({
  orderToRefund,
  setOrderToRefund,
  refundReason,
  setRefundReason,
  refundManualOnly,
  setRefundManualOnly,
  isRefunding,
  handleConfirmRefund,
}: RefundOrderDialogProps) {
  return (
    <AnimatePresence>
      {orderToRefund && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isRefunding && setOrderToRefund(null)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="refund-dialog-title"
            className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
              <RotateCcw size={22} />
            </div>
            <div className="text-center mb-5">
              <h3 id="refund-dialog-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                Refund Order {displayOrderCode(orderToRefund)}?
              </h3>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                Refund <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">₵{Number(orderToRefund.chargedAmount || orderToRefund.totalAmount || 0).toLocaleString()}</span> for{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">{customerName(orderToRefund, 'Guest')}</span>.
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 text-[11px] mt-1.5">
                {orderToRefund.paystackReference && !refundManualOnly
                  ? `This triggers a Paystack refund (${orderToRefund.paystackReference}), notifies the customer, and restores stock if unshipped.`
                  : 'This marks the order as refunded in your records, notifies the customer, and restores stock if unshipped.'}
              </p>
            </div>

            <div className="space-y-3 mb-5">
              <div>
                <label htmlFor="refund-reason" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Reason / Note (optional)
                </label>
                <input
                  id="refund-reason"
                  type="text"
                  maxLength={300}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Out of stock / customer requested refund"
                  className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                />
              </div>
              {orderToRefund.paystackReference && (
                <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={refundManualOnly}
                    onChange={(e) => setRefundManualOnly(e.target.checked)}
                    className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 accent-[#C5A059]"
                  />
                  <span>Record manual refund only (I already refunded via Paystack dashboard or Mobile Money)</span>
                </label>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void handleConfirmRefund()}
                disabled={isRefunding}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
              >
                {isRefunding ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    Processing Refund...
                  </>
                ) : orderToRefund.paystackReference && !refundManualOnly ? (
                  'Yes, Refund via Paystack'
                ) : (
                  'Yes, Mark as Refunded'
                )}
              </button>
              <button
                type="button"
                onClick={() => setOrderToRefund(null)}
                disabled={isRefunding}
                className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
