'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import type { Product } from '@/components/admin/products/types';

interface DeleteProductDialogProps {
  product: Product | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: (id: string, name: string) => void;
}

/** Product deletion confirmation dialog (no browser confirm/alert). */
export default function DeleteProductDialog({ product, isDeleting, onCancel, onConfirm }: DeleteProductDialogProps) {
  return (
    <AnimatePresence>
      {product && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isDeleting && onCancel()}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
              <Trash2 size={22} />
            </div>
            <div className="text-center mb-6">
              <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">Delete Product?</h3>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">&ldquo;{product.name}&rdquo;</span> priced at{' '}
                <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                  ₵{Number(product.price).toLocaleString()}
                </span>
                ?
              </p>
              <p className="text-rose-600 dark:text-rose-400 text-[11px] font-semibold mt-2.5">
                ⚠️ This piece will be immediately removed from the customer storefront.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onConfirm(product._id, product.name)}
                disabled={isDeleting}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    Deleting Product...
                  </>
                ) : (
                  'Yes, Delete Product'
                )}
              </button>
              <button
                type="button"
                onClick={onCancel}
                disabled={isDeleting}
                className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
              >
                No, Keep Product
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
