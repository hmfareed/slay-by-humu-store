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

interface ProductTableProps extends ProductRowActions {
  loading: boolean;
  products: Product[];
}

/** Desktop table layout for the product catalog. */
export default function ProductTable({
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
}: ProductTableProps) {
  return (
    <div className="hidden md:block bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
            <tr>
              <th className="px-6 py-4">Item Details</th>
              <th className="px-6 py-4">Category</th>
              <th className="px-6 py-4">Unit Price</th>
              <th className="px-6 py-4">Inventory Level</th>
              <th className="px-6 py-4">Availability</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {loading ? (
              <>
                {[1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex-shrink-0"></div>
                        <div className="space-y-1.5">
                          <div className="h-4 w-40 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                          <div className="h-3 w-56 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4"><div className="h-4 w-20 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-6 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                    <td className="px-6 py-4"><div className="h-6 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                    <td className="px-6 py-4 text-right"><div className="h-7 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-lg ml-auto"></div></td>
                  </tr>
                ))}
              </>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 text-sm">
                  No products cataloged matching current query.
                </td>
              </tr>
            ) : (
              products.map((product) => (
                <tr key={product._id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      <ProductThumbnail
                        src={product.images?.[0]}
                        name={product.name}
                        size="sm"
                        badge={product.isSoldOut ? 'Sold Out' : undefined}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-zinc-900 dark:text-white text-sm">{product.name}</p>
                          {product.isFeatured && (
                            <span className="px-1.5 py-0.5 rounded bg-[#C5A059]/15 text-[#A8853F] dark:text-[#C5A059] text-[10px] font-bold uppercase tracking-wider">
                              Hero
                            </span>
                          )}
                          {(waitlistCounts[product._id] ?? 0) > 0 && (
                            <span
                              title={`${waitlistCounts[product._id]} shopper(s) waiting to be emailed when restocked`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-bold uppercase tracking-wider"
                            >
                              <Bell size={10} />
                              {waitlistCounts[product._id]} waiting
                            </span>
                          )}
                          {product.images?.length > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                              {product.images.length} photos
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 line-clamp-1 w-64 mt-0.5">{product.description}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    {getCategoryName(product.category) || 'Standard'}
                  </td>
                  <td className="px-6 py-4">
                    <PriceDisplay
                      price={Number(product.price)}
                      salePrice={product.salePrice}
                      size="sm"
                      format={formatAdminPrice}
                      className="flex-nowrap"
                      priceClassName="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums"
                      originalClassName="font-mono text-zinc-400 tabular-nums"
                    />
                  </td>
                  <td className="px-6 py-4">{renderStockStepper(product)}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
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
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border font-mono ${
                          product.isSoldOut
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        }`}
                      >
                        {product.isSoldOut ? 'Sold Out' : 'Available'}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onToggleFeatured(product)}
                        disabled={featuringId === product._id}
                        className={`p-2 rounded-lg active:scale-95 transition-all disabled:opacity-50 ${
                          product.isFeatured
                            ? 'text-[#C5A059] bg-[#C5A059]/15 hover:bg-[#C5A059]/25'
                            : 'text-zinc-400 hover:text-[#C5A059] hover:bg-[#C5A059]/10'
                        }`}
                        title={product.isFeatured ? 'Featured on Homepage Hero (click to remove)' : 'Feature on Homepage Hero'}
                        aria-label={product.isFeatured ? `Unfeature ${product.name}` : `Feature ${product.name}`}
                      >
                        <Star size={15} className={product.isFeatured ? 'fill-current' : ''} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(product)}
                        className="p-2 text-zinc-500 hover:text-[#C5A059] hover:bg-[#C5A059]/10 rounded-lg active:scale-95 transition-all"
                        title="Edit Product"
                        aria-label={`Edit ${product.name}`}
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(product)}
                        className="p-2 text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg active:scale-95 transition-all"
                        title="Delete Product"
                        aria-label={`Delete ${product.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
