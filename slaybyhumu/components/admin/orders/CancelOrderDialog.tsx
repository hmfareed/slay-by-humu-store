'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import type { Order } from '@/components/admin/orders/types';
import { displayOrderCode } from '@/components/admin/orders/orderHelpers';

interface CancelOrderDialogProps {
  orderToCancel: Order | null;
  setOrderToCancel: (order: Order | null) => void;
  updatingId: string | null;
  handleCancelOrder: (order: Order) => Promise<void>;
}

/** Cancellation confirmation dialog. */
export default function CancelOrderDialog({
  orderToCancel,
  setOrderToCancel,
  updatingId,
  handleCancelOrder,
}: CancelOrderDialogProps) {
  return (
    <AnimatePresence>
      {orderToCancel && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOrderToCancel(null)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-4 mx-auto text-amber-600">
              <AlertTriangle size={22} />
            </div>
            <div className="text-center mb-6">
              <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">Cancel Transaction?</h3>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs">
                Are you sure you want to cancel order <span className="font-mono font-bold text-amber-500 tabular-nums">{displayOrderCode(orderToCancel)}</span>? The client will be notified.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleCancelOrder(orderToCancel)}
                disabled={!!updatingId}
                className="w-full py-3 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                {updatingId === orderToCancel._id ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    Cancelling...
                  </>
                ) : (
                  'Yes, Cancel Order'
                )}
              </button>
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
              >
                No, Return
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
