'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { ToastType } from '@/components/admin/products/types';

interface ProductToastProps {
  notification: { type: ToastType; message: string } | null;
}

/** Floating system toast for the admin product catalog. */
export default function ProductToast({ notification }: ProductToastProps) {
  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          className={`fixed top-6 right-6 z-[300] flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl border text-sm font-medium ${
            notification.type === 'success'
              ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800/80 backdrop-blur-md'
              : 'bg-rose-950/90 text-rose-200 border-rose-800/80 backdrop-blur-md'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertCircle size={18} className="text-rose-400 flex-shrink-0" />
          )}
          <span>{notification.message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
