'use client';

import type { RefObject } from 'react';
import { X, UploadCloud, Star } from 'lucide-react';
import ProductThumbnail from '@/components/admin/ProductThumbnail';
import { MAX_IMAGES, type QueuedImage } from '@/components/admin/products/types';

interface ProductImageGalleryProps {
  existingImages: string[];
  newImages: QueuedImage[];
  totalSelectedImages: number;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFilesChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveExisting: (url: string) => void;
  onMakeExistingCover: (index: number) => void;
  onRemoveNew: (id: string) => void;
  onMakeNewCover: (index: number) => void;
}

/** Multi-photo gallery manager (up to MAX_IMAGES photos) for the product form. */
export default function ProductImageGallery({
  existingImages,
  newImages,
  totalSelectedImages,
  fileInputRef,
  onFilesChange,
  onRemoveExisting,
  onMakeExistingCover,
  onRemoveNew,
  onMakeNewCover,
}: ProductImageGalleryProps) {
  return (
    <div className="md:col-span-2 space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
          Product Gallery ({totalSelectedImages} / {MAX_IMAGES} photos)
        </label>
        <span className="text-[11px] text-zinc-400">
          First photo is the storefront cover
        </span>
      </div>

      {totalSelectedImages > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
          {existingImages.map((url, idx) => (
            <div
              key={url}
              className={`relative rounded-xl overflow-hidden border-2 aspect-square bg-zinc-100 dark:bg-zinc-900 group ${
                idx === 0 ? 'border-[#C5A059]' : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <ProductThumbnail src={url} name={`Product photo ${idx + 1}`} size="lg" className="!w-full !h-full !rounded-none !border-0" />
              {idx === 0 ? (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#C5A059] text-zinc-950 text-[9px] font-bold uppercase tracking-wider">
                  Cover
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onMakeExistingCover(idx)}
                  title="Make cover photo"
                  aria-label="Make cover photo"
                  className="absolute top-1.5 left-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-[#C5A059] hover:text-zinc-950 transition-colors"
                >
                  <Star size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onRemoveExisting(url)}
                title="Remove photo"
                aria-label="Remove photo"
                className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-rose-600 transition-colors"
              >
                <X size={11} />
              </button>
            </div>
          ))}

          {newImages.map((item, idx) => {
            const isCover = existingImages.length === 0 && idx === 0;
            return (
              <div
                key={item.id}
                className={`relative rounded-xl overflow-hidden border-2 aspect-square bg-zinc-100 dark:bg-zinc-900 ${
                  isCover ? 'border-[#C5A059]' : 'border-emerald-500/60'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- blob: object-URL preview of a local file; next/image cannot optimize it */}
                <img
                  src={item.previewUrl}
                  alt="New upload preview"
                  className="w-full h-full object-cover"
                />
                {isCover ? (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#C5A059] text-zinc-950 text-[9px] font-bold uppercase tracking-wider">
                    Cover
                  </span>
                ) : existingImages.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onMakeNewCover(idx)}
                    title="Make cover photo"
                    aria-label="Make cover photo"
                    className="absolute top-1.5 left-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-[#C5A059] hover:text-zinc-950 transition-colors"
                  >
                    <Star size={11} />
                  </button>
                ) : (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider">
                    New
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveNew(item.id)}
                  title="Remove photo"
                  aria-label="Remove photo"
                  className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-rose-600 transition-colors"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {totalSelectedImages < MAX_IMAGES && (
        <div className="p-4 border-2 border-dashed border-zinc-300 dark:border-zinc-700 hover:border-[#C5A059] transition-colors rounded-2xl flex flex-col sm:flex-row items-center gap-4 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-[#C5A059] flex-shrink-0">
            <UploadCloud size={22} />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={onFilesChange}
              className="text-xs text-zinc-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#C5A059]/10 file:text-[#C5A059] hover:file:bg-[#C5A059]/20 cursor-pointer"
            />
            <p className="text-[11px] text-zinc-400 mt-1.5">
              Add up to {MAX_IMAGES - totalSelectedImages} more photo{MAX_IMAGES - totalSelectedImages === 1 ? '' : 's'} (JPEG, PNG, or WebP). Existing photos are preserved unless you remove them.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
