'use client';

import type { Dispatch, SetStateAction } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { OrdersNotification } from '@/components/admin/orders/useOrdersToast';

interface OrdersToastProps {
  notification: OrdersNotification | null;
  setNotification: Dispatch<SetStateAction<OrdersNotification | null>>;
}

/** In-app floating toast notification. */
export default function OrdersToast({ notification, setNotification }: OrdersToastProps) {
  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          className={`fixed top-6 right-6 z-[300] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold uppercase tracking-wider backdrop-blur-md ${
            notification.type === 'success'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-[#C5A059]/40'
              : 'bg-rose-950/95 text-rose-200 border-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 size={16} className="text-[#C5A059] flex-shrink-0" />
          ) : (
            <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
          )}
          <span>{notification.message}</span>
          <button
            onClick={() => setNotification(null)}
            className="ml-2 p-1 text-zinc-400 hover:text-white dark:hover:text-zinc-900 transition-colors"
          >
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
