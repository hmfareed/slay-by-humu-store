'use client';

import { Suspense, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { API_URL } from '@/src/lib/api';
import { compressImages, fitsUploadLimit, TOO_LARGE_MESSAGE } from '@/src/lib/compressImage';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Minus,
  Search,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  Star,
  Bell,
} from 'lucide-react';
import ProductThumbnail from '@/components/admin/ProductThumbnail';
import PriceDisplay from '@/components/PriceDisplay';
import { isOnSale } from '@/src/lib/pricing';
import { hasSession, setCachedUser } from '@/src/lib/session';

interface Product {
  _id: string;
  name: string;
  description: string;
  price: number;
  salePrice?: number | null;
  category: string | { name: string };
  stock: number;
  images: string[];
  texture?: string;
  lace?: string;
  longevity?: string;
  styling?: string;
  badge?: string;
  isFeatured?: boolean;
  isSoldOut?: boolean;
}

interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_IMAGES = 5;
const STORE_CATEGORIES = ['Straight', 'Curly', 'Wavy', 'Short', 'Long'];

const getCategoryName = (category: Product['category']): string =>
  typeof category === 'string' ? category : category?.name || '';

const formatAdminPrice = (amount: number) =>
  `₵${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

// Returns an error message for the regular/sale price pair, or null if valid.
// An empty sale price means "no sale".
const getPricingError = (price: string, salePrice: string): string | null => {
  if (salePrice.trim() === '') return null;
  const sale = Number(salePrice);
  const regular = Number(price);
  if (!Number.isFinite(sale) || sale <= 0) return 'Sale price must be greater than 0.';
  if (price.trim() !== '' && Number.isFinite(regular) && sale >= regular) {
    return 'Sale price must be lower than the regular price.';
  }
  return null;
};

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const urlStock = searchParams.get('stock');
  const initialStockFilter = urlStock === 'low' || urlStock === 'out' ? urlStock : 'all';

  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);
  const [prevUrlStock, setPrevUrlStock] = useState<string | null>(urlStock);
  const [products, setProducts] = useState<Product[]>([]);
  const [waitlistCounts, setWaitlistCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState(urlSearch ?? '');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out' | 'featured' | 'waitlist'>(initialStockFilter);

  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }

  if (urlStock !== prevUrlStock) {
    setPrevUrlStock(urlStock);
    if (urlStock === 'low' || urlStock === 'out') {
      setStockFilter(urlStock);
    } else if (urlStock === null) {
      setStockFilter('all');
    }
  }

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  // Fast single-product toggle & inline stock editing tracking
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [featuringId, setFeaturingId] = useState<string | null>(null);
  const [stockSavingId, setStockSavingId] = useState<string | null>(null);
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editingStockValue, setEditingStockValue] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    salePrice: '',
    category: STORE_CATEGORIES[0],
    stock: '',
    brand: 'SlayByHumu',
    texture: '',
    lace: '',
    longevity: '',
    styling: '',
    badge: '',
    isFeatured: false,
    isSoldOut: false,
  });
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<QueuedImage[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // System popup state (no browser confirm/alert)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setNotification({ type, message: msg });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === msg ? null : prev));
    }, 4000);
  };

  const handleUnauthorized = () => {
    setCachedUser(null);
    showToast('error', 'Your session has expired. Redirecting to login...');
    setTimeout(() => {
      window.location.href = '/login?expired=true';
    }, 1200);
  };

  const clearQueuedImages = (items: QueuedImage[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const resetForm = () => {
    clearQueuedImages(newImages);
    setFormData({
      name: '',
      description: '',
      price: '',
      salePrice: '',
      category: STORE_CATEGORIES[0],
      stock: '',
      brand: 'SlayByHumu',
      texture: '',
      lace: '',
      longevity: '',
      styling: '',
      badge: '',
      isFeatured: false,
      isSoldOut: false,
    });
    setExistingImages([]);
    setNewImages([]);
    setEditingProductId(null);
    setMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const triggerRefresh = () => {
    setLoading(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;

    const loadProducts = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }
        const [res, waitlistRes] = await Promise.all([
          fetch(`${API_URL}/products`, { cache: 'no-store' }),
          fetch(`${API_URL}/admin/waitlist`, { cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;

        if (res.status === 401) {
          setCachedUser(null);
          setErrorMessage('Your session has expired. Redirecting to login...');
          setTimeout(() => {
            window.location.href = '/login?expired=true';
          }, 1200);
          return;
        }

        const data = await res.json();
        const waitlistData = waitlistRes && waitlistRes.ok ? await waitlistRes.json().catch(() => null) : null;
        if (!active) return;
        if (res.ok && Array.isArray(data)) {
          setProducts(data);
          setWaitlistCounts(waitlistData?.countsByProduct ?? {});
          setErrorMessage(null);
        } else {
          setErrorMessage(data?.message || 'Failed to retrieve products from server.');
        }
      } catch (error) {
        if (!active) return;
        console.error('Error fetching products:', error);
        setErrorMessage('Network error while connecting to server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProducts();
    return () => {
      active = false;
    };
  }, [refreshKey]);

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

  const handleToggleSoldOut = async (id: string, currentStatus?: boolean) => {
    const targetProduct = products.find((p) => p._id === id);
    const newStatus = !currentStatus;
    setTogglingId(id);

    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => (p._id === id ? { ...p, isSoldOut: newStatus } : p)),
    );

    try {
      const res = await fetch(`${API_URL}/products/${id}/toggle-sold-out`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update sold out status');
      }

      const updated = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p._id === id ? { ...p, isSoldOut: updated.isSoldOut } : p)),
      );
      if (!updated.isSoldOut) {
        fetch(`${API_URL}/admin/waitlist`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.countsByProduct) setWaitlistCounts(d.countsByProduct);
          })
          .catch(() => {});
      }
      showToast(
        'success',
        `"${targetProduct?.name || 'Product'}" marked as ${updated.isSoldOut ? 'Sold Out' : 'Available'}.`,
      );
    } catch (error) {
      // Revert optimistic update on failure
      setProducts((prev) =>
        prev.map((p) => (p._id === id ? { ...p, isSoldOut: currentStatus } : p)),
      );
      showToast('error', error instanceof Error ? error.message : 'Failed to toggle sold out status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleFeatured = async (product: Product) => {
    const nextFeatured = !product.isFeatured;
    setFeaturingId(product._id);
    setProducts((prev) =>
      prev.map((p) => (p._id === product._id ? { ...p, isFeatured: nextFeatured } : p)),
    );

    try {
      const res = await fetch(`${API_URL}/products/${product._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFeatured: nextFeatured }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update featured status');
      }

      const updated: Product = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p._id === product._id ? { ...p, isFeatured: Boolean(updated.isFeatured) } : p)),
      );
      showToast(
        'success',
        updated.isFeatured
          ? `"${product.name}" pinned to Homepage Hero.`
          : `"${product.name}" removed from Homepage Hero.`,
      );
    } catch (error) {
      setProducts((prev) =>
        prev.map((p) => (p._id === product._id ? { ...p, isFeatured: product.isFeatured } : p)),
      );
      showToast('error', error instanceof Error ? error.message : 'Failed to update featured status.');
    } finally {
      setFeaturingId(null);
    }
  };

  const handleQuickStockSave = async (product: Product, nextStock: number) => {
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      showToast('error', 'Stock must be 0 or greater.');
      return;
    }
    if (nextStock === product.stock) {
      setEditingStockId(null);
      return;
    }

    const previousStock = product.stock;
    setStockSavingId(product._id);
    setEditingStockId(null);
    setProducts((prev) =>
      prev.map((p) => (p._id === product._id ? { ...p, stock: nextStock } : p)),
    );

    try {
      const res = await fetch(`${API_URL}/products/${product._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock: nextStock }),
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to update stock');
      }

      const updated: Product = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p._id === product._id ? { ...p, stock: updated.stock } : p)),
      );
      if (previousStock <= 0 && updated.stock > 0) {
        fetch(`${API_URL}/admin/waitlist`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.countsByProduct) setWaitlistCounts(d.countsByProduct);
          })
          .catch(() => {});
      }
      showToast('success', `"${product.name}" stock updated to ${updated.stock}.`);
    } catch (error) {
      setProducts((prev) =>
        prev.map((p) => (p._id === product._id ? { ...p, stock: previousStock } : p)),
      );
      showToast('error', error instanceof Error ? error.message : 'Failed to update stock.');
    } finally {
      setStockSavingId(null);
    }
  };

  const commitInlineStockEdit = (product: Product) => {
    const parsed = Number(editingStockValue.trim());
    if (editingStockValue.trim() === '' || !Number.isInteger(parsed) || parsed < 0) {
      setEditingStockId(null);
      return;
    }
    void handleQuickStockSave(product, parsed);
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

  const handleDeleteConfirmed = async (id: string, name: string) => {
    setIsDeletingProduct(true);
    try {
      const res = await fetch(`${API_URL}/products/${id}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        setProductToDelete(null);
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        setProducts((prev) => prev.filter((p) => p._id !== id));
        setProductToDelete(null);
        showToast('success', `"${name}" removed from catalog.`);
      } else {
        const data = await res.json().catch(() => ({}));
        showToast('error', data.message || 'Failed to delete product.');
      }
    } catch {
      showToast('error', 'Failed to delete product.');
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const salePriceError = getPricingError(formData.price, formData.salePrice);
  const showSalePreview =
    !salePriceError &&
    formData.salePrice.trim() !== '' &&
    isOnSale({ price: Number(formData.price), salePrice: Number(formData.salePrice) });

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const pCat = getCategoryName(p.category);
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (pCat && String(pCat).toLowerCase().includes(q)) ||
      (p.texture && p.texture.toLowerCase().includes(q)) ||
      (p.lace && p.lace.toLowerCase().includes(q)) ||
      (p.badge && p.badge.toLowerCase().includes(q));
    const matchesCategory = categoryFilter === 'all' || pCat === categoryFilter;
    const matchesStock =
      stockFilter === 'all' ||
      (stockFilter === 'low' && p.stock < 10) ||
      (stockFilter === 'out' && (Boolean(p.isSoldOut) || p.stock <= 0)) ||
      (stockFilter === 'featured' && Boolean(p.isFeatured)) ||
      (stockFilter === 'waitlist' && (waitlistCounts[p._id] ?? 0) > 0);
    return matchesSearch && matchesCategory && matchesStock;
  });

  const lowStockTotal = products.filter((p) => p.stock < 10).length;
  const soldOutTotal = products.filter((p) => Boolean(p.isSoldOut) || p.stock <= 0).length;
  const featuredTotal = products.filter((p) => Boolean(p.isFeatured)).length;
  const waitlistedTotal = products.filter((p) => (waitlistCounts[p._id] ?? 0) > 0).length;

  const stockColorClass = (stock: number) =>
    stock > 10
      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
      : stock > 0
        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';

  const renderStockStepper = (product: Product) => {
    const busy = stockSavingId === product._id;
    const isEditing = editingStockId === product._id;
    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => void handleQuickStockSave(product, Math.max(0, product.stock - 1))}
          disabled={busy || product.stock <= 0}
          aria-label={`Decrease stock for ${product.name}`}
          className="w-6 h-6 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] disabled:opacity-35 transition-colors"
        >
          <Minus size={12} />
        </button>

        {isEditing ? (
          <input
            type="number"
            min="0"
            max="100000"
            autoFocus
            value={editingStockValue}
            onChange={(e) => setEditingStockValue(e.target.value)}
            onBlur={() => commitInlineStockEdit(product)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitInlineStockEdit(product);
              } else if (e.key === 'Escape') {
                setEditingStockId(null);
              }
            }}
            aria-label={`Stock quantity for ${product.name}`}
            className="w-14 px-1.5 py-0.5 text-center text-xs font-mono font-semibold bg-white dark:bg-zinc-950 border border-[#C5A059] rounded-lg focus:outline-none text-zinc-900 dark:text-white tabular-nums"
          />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setEditingStockId(product._id);
              setEditingStockValue(String(product.stock));
            }}
            title="Click to type exact stock quantity"
            className={`px-2.5 py-1 rounded-full text-xs font-medium border font-mono tabular-nums cursor-pointer hover:ring-2 hover:ring-[#C5A059]/30 transition-all ${stockColorClass(product.stock)} ${busy ? 'opacity-50' : ''}`}
          >
            {product.stock} units
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleQuickStockSave(product, product.stock + 1)}
          disabled={busy}
          aria-label={`Increase stock for ${product.name}`}
          className="w-6 h-6 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] disabled:opacity-35 transition-colors"
        >
          <Plus size={12} />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Floating System Toast */}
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

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-zinc-900 dark:text-white">Product Catalog</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Manage your inventory, pricing, sold out labels, and multi-photo galleries.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider bg-[#C5A059] hover:bg-[#b08d4b] text-white active:scale-95 transition-all shadow-sm"
        >
          <Plus size={16} /> Add New Product
        </button>
      </div>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="flex-shrink-0" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={triggerRefresh}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold active:scale-95 transition-all"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by name, specs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
          />
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
          <select
            aria-label="Filter by stock level"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as 'all' | 'low' | 'out' | 'featured' | 'waitlist')}
            className="bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs font-medium py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 w-full sm:w-auto text-zinc-700 dark:text-zinc-300"
          >
            <option value="all">All Products ({products.length})</option>
            <option value="featured">Featured Hero ({featuredTotal})</option>
            <option value="low">Low Stock &lt; 10 ({lowStockTotal})</option>
            <option value="out">Sold Out ({soldOutTotal})</option>
            {waitlistedTotal > 0 && (
              <option value="waitlist">Has Waitlist ({waitlistedTotal})</option>
            )}
          </select>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs font-medium py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 w-full sm:w-auto text-zinc-700 dark:text-zinc-300"
          >
            <option value="all">All Categories ({products.length})</option>
            {STORE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mobile Card Layout */}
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
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center text-zinc-500 text-sm">No products found matching query.</div>
        ) : (
          filteredProducts.map((product) => (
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
                  onClick={() => handleToggleSoldOut(product._id, product.isSoldOut)}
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
                  onClick={() => void handleToggleFeatured(product)}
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
                  onClick={() => handleEdit(product)}
                  className="flex-1 flex items-center justify-center gap-2 py-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-[#C5A059] active:scale-95 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setProductToDelete(product)}
                  className="flex-1 flex items-center justify-center gap-2 py-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white active:scale-95 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* PC Table Layout */}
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
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 text-sm">
                    No products cataloged matching current query.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => (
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
                          onClick={() => handleToggleSoldOut(product._id, product.isSoldOut)}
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
                          onClick={() => void handleToggleFeatured(product)}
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
                          onClick={() => handleEdit(product)}
                          className="p-2 text-zinc-500 hover:text-[#C5A059] hover:bg-[#C5A059]/10 rounded-lg active:scale-95 transition-all"
                          title="Edit Product"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductToDelete(product)}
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

      {/* Add/Edit Product Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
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
                  onClick={() => setIsModalOpen(false)}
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

                <form id="addProductForm" onSubmit={handleAddProduct} className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Product Name</label>
                    <input
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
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
                          onChange={handleInputChange}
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
                          onChange={handleInputChange}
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
                      onChange={handleInputChange}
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
                      onChange={handleInputChange}
                      required
                      className="w-full px-4 py-2.5 font-mono tabular-nums bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Category</label>
                    <select
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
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
                      onChange={handleInputChange}
                      placeholder="e.g. Raw, Unprocessed"
                      className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Lace Specification</label>
                    <input
                      name="lace"
                      value={formData.lace}
                      onChange={handleInputChange}
                      placeholder="e.g. Ultra-Thin HD Swiss"
                      className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Longevity</label>
                    <input
                      name="longevity"
                      value={formData.longevity}
                      onChange={handleInputChange}
                      placeholder="e.g. 2-3+ Years"
                      className="w-full px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider mb-2 text-zinc-700 dark:text-zinc-300">Styling Capabilities</label>
                    <input
                      name="styling"
                      value={formData.styling}
                      onChange={handleInputChange}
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
                      onChange={handleInputChange}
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

                  {/* Multi-Photo Gallery Manager (up to 5 photos) */}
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
                                onClick={() => makeExistingCover(idx)}
                                title="Make cover photo"
                                aria-label="Make cover photo"
                                className="absolute top-1.5 left-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-[#C5A059] hover:text-zinc-950 transition-colors"
                              >
                                <Star size={11} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeExistingImage(url)}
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
                              {/* eslint-disable-next-line @next/next/no-img-element */}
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
                                  onClick={() => makeNewCover(idx)}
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
                                onClick={() => removeNewImage(item.id)}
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
                            onChange={handleImageFilesChange}
                            className="text-xs text-zinc-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#C5A059]/10 file:text-[#C5A059] hover:file:bg-[#C5A059]/20 cursor-pointer"
                          />
                          <p className="text-[11px] text-zinc-400 mt-1.5">
                            Add up to {MAX_IMAGES - totalSelectedImages} more photo{MAX_IMAGES - totalSelectedImages === 1 ? '' : 's'} (JPEG, PNG, or WebP). Existing photos are preserved unless you remove them.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              </div>

              <div className="p-6 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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

      {/* Product Deletion Confirmation Dialog */}
      <AnimatePresence>
        {productToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isDeletingProduct && setProductToDelete(null)}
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
                  <span className="font-semibold text-zinc-900 dark:text-white">&ldquo;{productToDelete.name}&rdquo;</span> priced at{' '}
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                    ₵{Number(productToDelete.price).toLocaleString()}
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
                  onClick={() => handleDeleteConfirmed(productToDelete._id, productToDelete.name)}
                  disabled={isDeletingProduct}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {isDeletingProduct ? (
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
                  onClick={() => setProductToDelete(null)}
                  disabled={isDeletingProduct}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  No, Keep Product
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense fallback={null}>
      <AdminProductsContent />
    </Suspense>
  );
}
