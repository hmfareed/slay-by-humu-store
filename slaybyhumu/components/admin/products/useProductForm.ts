import { useState, useRef } from 'react';
import { API_URL } from '@/src/lib/api';
import { compressImages, fitsUploadLimit, TOO_LARGE_MESSAGE } from '@/src/lib/compressImage';
import { isOnSale } from '@/src/lib/pricing';
import {
  MAX_IMAGES,
  createEmptyFormData,
  getCategoryName,
  getPricingError,
  type Product,
  type ProductFormData,
  type QueuedImage,
  type ShowToast,
} from '@/components/admin/products/types';

interface UseProductFormOptions {
  showToast: ShowToast;
  handleUnauthorized: () => void;
  triggerRefresh: () => void;
}

/**
 * Add/edit product modal state: form fields, the photo gallery queue
 * (existing URLs + newly picked files), validation, and submission.
 */
export function useProductForm({ showToast, handleUnauthorized, triggerRefresh }: UseProductFormOptions) {
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  // Form State
  const [formData, setFormData] = useState<ProductFormData>(createEmptyFormData);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<QueuedImage[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearQueuedImages = (items: QueuedImage[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const resetForm = () => {
    clearQueuedImages(newImages);
    setFormData(createEmptyFormData());
    setExistingImages([]);
    setNewImages([]);
    setEditingProductId(null);
    setMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const totalSelectedImages = existingImages.length + newImages.length;

  const handleImageFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    const remaining = MAX_IMAGES - totalSelectedImages;
    if (remaining <= 0) {
      setMessage(`Maximum of ${MAX_IMAGES} photos per product reached. Remove one first to add another.`);
      e.target.value = '';
      return;
    }

    const accepted = picked.slice(0, remaining);
    if (picked.length > remaining) {
      setMessage(`Only ${remaining} more photo${remaining === 1 ? '' : 's'} could be added (max ${MAX_IMAGES} total).`);
    } else {
      setMessage('');
    }

    const queued: QueuedImage[] = accepted.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setNewImages((prev) => [...prev, ...queued]);
    e.target.value = '';
  };

  const removeExistingImage = (url: string) => {
    setExistingImages((prev) => prev.filter((item) => item !== url));
  };

  const makeExistingCover = (index: number) => {
    setExistingImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const copy = [...prev];
      const [chosen] = copy.splice(index, 1);
      return [chosen, ...copy];
    });
  };

  const removeNewImage = (id: string) => {
    setNewImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const makeNewCover = (index: number) => {
    setNewImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const copy = [...prev];
      const [chosen] = copy.splice(index, 1);
      return [chosen, ...copy];
    });
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalSelectedImages === 0) {
      setMessage('Please select at least 1 product image.');
      return;
    }
    if (totalSelectedImages > MAX_IMAGES) {
      setMessage(`A product can have at most ${MAX_IMAGES} photos.`);
      return;
    }
    const pricingError = getPricingError(formData.price, formData.salePrice);
    if (pricingError) {
      setMessage(pricingError);
      return;
    }

    setUploading(true);
    setMessage('');

    const data = new FormData();
    data.append('name', formData.name);
    data.append('description', formData.description);
    data.append('price', formData.price);
    // Always sent: an empty value clears any existing sale price
    data.append('salePrice', formData.salePrice.trim());
    data.append('category', formData.category);
    data.append('stock', formData.stock);
    data.append('brand', formData.brand);
    data.append('texture', formData.texture);
    data.append('lace', formData.lace);
    data.append('longevity', formData.longevity);
    data.append('styling', formData.styling);
    data.append('badge', formData.badge);
    data.append('isFeatured', String(formData.isFeatured));
    data.append('isSoldOut', String(formData.isSoldOut));

    if (editingProductId) {
      data.append('existingImages', JSON.stringify(existingImages));
    }

    if (newImages.length > 0) {
      // Compress all newly selected photos together to fit Vercel's 4.5 MB limit
      const compressed = await compressImages(newImages.map((img) => img.file));
      if (!fitsUploadLimit(compressed)) {
        setMessage(TOO_LARGE_MESSAGE);
        setUploading(false);
        return;
      }
      for (const photo of compressed) {
        data.append('images', photo);
      }
    }

    try {
      const url = editingProductId
        ? `${API_URL}/products/${editingProductId}`
        : `${API_URL}/products`;

      const method = editingProductId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        body: data,
      });

      if (res.status === 401) {
        setIsModalOpen(false);
        handleUnauthorized();
        return;
      }

      const result = await res.json();

      if (res.ok) {
        showToast('success', editingProductId ? 'Product updated successfully.' : 'New product published to catalog.');
        resetForm();
        setIsModalOpen(false);
        triggerRefresh();
      } else {
        setMessage(result.message || `Failed to ${editingProductId ? 'update' : 'publish'} product.`);
      }
    } catch {
      setMessage(`Server error while ${editingProductId ? 'updating' : 'uploading'} product.`);
    } finally {
      setUploading(false);
    }
  };

  const openForCreate = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleEdit = (product: Product) => {
    clearQueuedImages(newImages);
    setEditingProductId(product._id);
    setExistingImages(Array.isArray(product.images) ? [...product.images] : []);
    setNewImages([]);
    setMessage('');
    setFormData({
      name: product.name,
      description: product.description,
      price: product.price.toString(),
      salePrice: product.salePrice != null ? product.salePrice.toString() : '',
      category: getCategoryName(product.category),
      stock: product.stock.toString(),
      brand: 'SlayByHumu',
      texture: product.texture || '',
      lace: product.lace || '',
      longevity: product.longevity || '',
      styling: product.styling || '',
      badge: product.badge || '',
      isFeatured: Boolean(product.isFeatured),
      isSoldOut: Boolean(product.isSoldOut),
    });
    setIsModalOpen(true);
  };

  const closeModal = () => setIsModalOpen(false);

  const salePriceError = getPricingError(formData.price, formData.salePrice);
  const showSalePreview =
    !salePriceError &&
    formData.salePrice.trim() !== '' &&
    isOnSale({ price: Number(formData.price), salePrice: Number(formData.salePrice) });

  return {
    isModalOpen,
    closeModal,
    openForCreate,
    handleEdit,
    uploading,
    message,
    formData,
    setFormData,
    handleInputChange,
    salePriceError,
    showSalePreview,
    existingImages,
    newImages,
    totalSelectedImages,
    fileInputRef,
    handleImageFilesChange,
    removeExistingImage,
    makeExistingCover,
    removeNewImage,
    makeNewCover,
    handleAddProduct,
    editingProductId,
  };
}

export type ProductFormState = ReturnType<typeof useProductForm>;
