'use client';

import { Edit2, Trash2, Star, Bell } from 'lucide-react';
import ProductThumbnail from '@/components/admin/ProductThumbnail';
import PriceDisplay from '@/components/PriceDisplay';
import {
  formatAdminPrice,
  getCategoryName,
  type Product,
  type ProductRowActions,
} from '@/components/admin/products/types';

interface ProductMobileListProps extends ProductRowActions {
  loading: boolean;
  products: Product[];
}

/** Card layout for the product catalog on small screens. */
export default function ProductMobileList({
  loading,
  products,
  waitlistCounts,
  togglingId,
  featuringId,
  onToggleSoldOut,
  onToggleFeatured,
  onEdit,
  onDelete,
  renderStockStepper,
}: ProductMobileListProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:hidden">
      {loading ? (
        <>
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm animate-pulse space-y-3">
              <div className="flex gap-4">
                <div className="w-20 h-20 rounded-2xl bg-zinc-200 dark:bg-zinc-800 flex-shrink-0"></div>
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                  <div className="h-3 w-20 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                  <div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                </div>
              </div>
            </div>
          ))}
        </>
      ) : products.length === 0 ? (
        <div className="py-16 text-center text-zinc-500 text-sm">No products found matching query.</div>
      ) : (
        products.map((product) => (
          <div key={product._id} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm">
            <div className="flex gap-4">
              <ProductThumbnail
                src={product.images?.[0]}
                name={product.name}
                size="lg"
                badge={product.isSoldOut ? 'Sold Out' : product.badge}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-zinc-900 dark:text-white truncate text-sm">{product.name}</h3>
                  {(waitlistCounts[product._id] ?? 0) > 0 && (
                    <span
                      title={`${waitlistCounts[product._id]} shopper(s) waiting for restock`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-bold shrink-0"
                    >
                      <Bell size={10} />
                      {waitlistCounts[product._id]}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {getCategoryName(product.category) || 'Uncategorized'}
                  {product.images?.length > 1 ? ` · ${product.images.length} photos` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <PriceDisplay
                    price={Number(product.price)}
                    salePrice={product.salePrice}
                    size="xs"
                    format={formatAdminPrice}
                    priceClassName="font-mono font-bold text-zinc-900 dark:text-white tabular-nums text-sm"
                    originalClassName="font-mono text-zinc-400 tabular-nums"
                  />
                </div>
                <div className="mt-2">{renderStockStepper(product)}</div>
              </div>
            </div>

            {/* Quick Sold-Out Toggle for Mobile */}
            <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-zinc-900 dark:text-white block">Sold Out Status</span>
                <span className={`text-[11px] font-medium ${product.isSoldOut ? 'text-rose-500 font-bold' : 'text-zinc-500'}`}>
                  {product.isSoldOut ? 'Marked as Sold Out' : 'Available in store'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(product.isSoldOut)}
                onClick={() => onToggleSoldOut(product._id, product.isSoldOut)}
                disabled={togglingId === product._id}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  product.isSoldOut ? 'bg-rose-500' : 'bg-zinc-300 dark:bg-zinc-700'
                } ${togglingId === product._id ? 'opacity-50 cursor-wait' : ''}`}
                title={product.isSoldOut ? 'Click to mark as Available' : 'Click to mark as Sold Out'}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    product.isSoldOut ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex gap-2 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/60">
              <button
                type="button"
                onClick={() => void onToggleFeatured(product)}
                disabled={featuringId === product._id}
                className={`px-3 py-2 rounded-xl font-semibold text-xs uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1.5 ${
                  product.isFeatured
                    ? 'bg-[#C5A059]/15 text-[#A8853F] dark:text-[#C5A059] border border-[#C5A059]/30'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
                title={product.isFeatured ? 'Remove from Homepage Hero' : 'Feature on Homepage Hero'}
              >
                <Star size={13} className={product.isFeatured ? 'fill-current' : ''} />
                Hero
              </button>
              <button
                type="button"
                onClick={() => onEdit(product)}
                className="flex-1 flex items-center justify-center gap-2 py-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-[#C5A059] active:scale-95 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
              >
                <Edit2 size={13} /> Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete(product)}
                className="flex-1 flex items-center justify-center gap-2 py-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white active:scale-95 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
