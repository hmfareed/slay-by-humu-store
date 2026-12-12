'use client';

import type { Dispatch, SetStateAction } from 'react';
import PriceDisplay from '@/components/PriceDisplay';
import { STORE_CATEGORIES, type ProductFormData } from '@/components/admin/products/types';

interface ProductFormFieldsProps {
  formData: ProductFormData;
  setFormData: Dispatch<SetStateAction<ProductFormData>>;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  salePriceError: string | null;
  showSalePreview: boolean;
}

/**
 * Text, pricing, spec, and toggle fields of the add/edit product form.
 * Rendered as direct children of the form's grid.
 */
export default function ProductFormFields({
  formData,
  setFormData,
  onInputChange,
  salePriceError,
  showSalePreview,
}: ProductFormFieldsProps) {
  return (
    <>
      <div className="md:col-span-2">
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Product Name</label>
        <input
          name="name"
          value={formData.name}
          onChange={onInputChange}
          placeholder="e.g. 30″ Raw Virgin Burmese Curly"
          required
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white"
        />
      </div>

      {/* Pricing: regular price + optional sale price */}
      <div className="md:col-span-2 p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="product-price" className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Regular Price (₵)</label>
            <input
              id="product-price"
              name="price"
              type="number"
              min="0.01"
              step="0.01"
              value={formData.price}
              onChange={onInputChange}
              required
              className="w-full px-4 py-2.5 font-mono tabular-nums bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="product-sale-price" className="block text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                Sale Price (₵) <span className="text-zinc-400 font-normal lowercase">(optional)</span>
              </label>
              {formData.salePrice !== '' && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, salePrice: '' }))}
                  className="text-[11px] font-semibold text-zinc-500 hover:text-rose-600 transition-colors"
                >
                  Remove sale
                </button>
              )}
            </div>
            <input
              id="product-sale-price"
              name="salePrice"
              type="number"
              min="0.01"
              step="0.01"
              value={formData.salePrice}
              onChange={onInputChange}
              placeholder="No discount"
              aria-invalid={Boolean(salePriceError)}
              aria-describedby="product-sale-price-help"
              className={`w-full px-4 py-2.5 font-mono tabular-nums bg-white dark:bg-zinc-900/80 border rounded-xl focus:outline-none focus:ring-2 text-zinc-900 dark:text-white ${
                salePriceError
                  ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500/30'
                  : 'border-zinc-200 dark:border-zinc-800 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60'
              }`}
            />
          </div>
        </div>
        <div id="product-sale-price-help" className="mt-3 text-xs" aria-live="polite">
          {salePriceError ? (
            <p className="text-rose-600 dark:text-rose-400 font-medium">{salePriceError}</p>
          ) : showSalePreview ? (
            <p className="flex flex-wrap items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span>Storefront preview:</span>
              <PriceDisplay
                price={Number(formData.price)}
                salePrice={Number(formData.salePrice)}
                size="sm"
                priceClassName="font-semibold text-[#C5A059]"
                originalClassName="text-zinc-400"
              />
            </p>
          ) : (
            <p className="text-zinc-500 dark:text-zinc-400">
              Leave sale price empty to sell at the regular price. A sale price must be lower than the regular price.
            </p>
          )}
        </div>
      </div>

      <div className="md:col-span-2">
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Description</label>
        <textarea
          name="description"
          value={formData.description}
          onChange={onInputChange}
          required
          rows={3}
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white resize-none"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Stock Quantity</label>
        <input
          name="stock"
          type="number"
          min="0"
          value={formData.stock}
          onChange={onInputChange}
          required
          className="w-full px-4 py-2.5 font-mono tabular-nums bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Category</label>
        <select
          name="category"
          value={formData.category}
          onChange={onInputChange}
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white font-medium"
        >
          {STORE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Texture</label>
        <input
          name="texture"
          value={formData.texture}
          onChange={onInputChange}
          placeholder="e.g. Raw, Unprocessed"
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Lace Specification</label>
        <input
          name="lace"
          value={formData.lace}
          onChange={onInputChange}
          placeholder="e.g. Ultra-Thin HD Swiss"
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Longevity</label>
        <input
          name="longevity"
          value={formData.longevity}
          onChange={onInputChange}
          placeholder="e.g. 2-3+ Years"
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Styling Capabilities</label>
        <input
          name="styling"
          value={formData.styling}
          onChange={onInputChange}
          placeholder="e.g. Takes Bleach & Heat"
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">
          Image Badge <span className="text-zinc-400 font-normal lowercase">(optional)</span>
        </label>
        <input
          name="badge"
          value={formData.badge}
          onChange={onInputChange}
          placeholder="e.g. 100% Raw Hair"
          className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>

      {/* Feature on Homepage Hero Toggle */}
      <div className="md:col-span-2 p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 flex items-center justify-between gap-4">
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-white block">
            Feature on Homepage Hero
          </label>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Pins this piece to the top storefront hero carousel. If none are featured, all pieces rotate.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={formData.isFeatured}
          onClick={() => setFormData((prev) => ({ ...prev, isFeatured: !prev.isFeatured }))}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            formData.isFeatured ? 'bg-[#C5A059]' : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
              formData.isFeatured ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Dedicated Sold Out Toggle in Modal */}
      <div className="md:col-span-2 p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 flex items-center justify-between gap-4">
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-white block">
            Mark as Sold Out
          </label>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Displays a luxury &ldquo;SOLD OUT&rdquo; badge on the storefront and disables purchasing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormData((prev) => ({ ...prev, isSoldOut: !prev.isSoldOut }))}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            formData.isSoldOut ? 'bg-rose-500' : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
              formData.isSoldOut ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </>
  );
}
