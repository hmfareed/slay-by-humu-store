'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import ProductFormFields from '@/components/admin/products/ProductFormFields';
import ProductImageGallery from '@/components/admin/products/ProductImageGallery';
import { MAX_IMAGES } from '@/components/admin/products/types';
import type { ProductFormState } from '@/components/admin/products/useProductForm';

interface ProductFormModalProps {
  form: ProductFormState;
}

/** Add/Edit product modal: header, validation message, form body, and footer actions. */
export default function ProductFormModal({ form }: ProductFormModalProps) {
  const {
    isModalOpen,
    closeModal,
    editingProductId,
    message,
    uploading,
    salePriceError,
    totalSelectedImages,
  } = form;

  return (
    <AnimatePresence>
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            className="bg-white dark:bg-[#121212] w-full max-w-2xl rounded-2xl shadow-2xl relative z-10 max-h-[90vh] flex flex-col overflow-hidden border border-zinc-200 dark:border-zinc-800"
          >
            <div className="p-6 border-b border-zinc-100 dark:border-zinc-800/80 flex justify-between items-center bg-zinc-50/50 dark:bg-zinc-900/50">
              <div>
                <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white">
                  {editingProductId ? 'Edit Product Specifications' : 'Publish New Hair Product'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Configure pricing, texture, lace density, sold out status, and up to {MAX_IMAGES} photos.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="text-zinc-500 hover:text-black dark:hover:text-white p-1.5 rounded-lg active:scale-95 transition-all"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              {message && (
                <div className="p-3.5 rounded-xl mb-6 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs font-medium border border-rose-200 dark:border-rose-900/50">
                  {message}
                </div>
              )}

              <form id="addProductForm" onSubmit={form.handleAddProduct} className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                <ProductFormFields
                  formData={form.formData}
                  setFormData={form.setFormData}
                  onInputChange={form.handleInputChange}
                  salePriceError={salePriceError}
                  showSalePreview={form.showSalePreview}
                />

                {/* Multi-Photo Gallery Manager (up to 5 photos) */}
                <ProductImageGallery
                  existingImages={form.existingImages}
                  newImages={form.newImages}
                  totalSelectedImages={totalSelectedImages}
                  fileInputRef={form.fileInputRef}
                  onFilesChange={form.handleImageFilesChange}
                  onRemoveExisting={form.removeExistingImage}
                  onMakeExistingCover={form.makeExistingCover}
                  onRemoveNew={form.removeNewImage}
                  onMakeNewCover={form.makeNewCover}
                />
              </form>
            </div>

            <div className="p-6 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                className="px-5 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-95 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="addProductForm"
                disabled={uploading || Boolean(salePriceError) || totalSelectedImages === 0}
                className="px-6 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider bg-[#C5A059] hover:bg-[#b08d4b] text-white active:scale-[0.98] transition-all disabled:opacity-50 flex items-center shadow-sm"
              >
                {uploading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin mr-2"></span>{' '}
                    {editingProductId ? 'Saving...' : 'Publishing...'}
                  </>
                ) : editingProductId ? (
                  'Save Changes'
                ) : (
                  'Publish Product'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
