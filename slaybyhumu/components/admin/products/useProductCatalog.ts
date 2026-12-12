import { useState, useEffect } from 'react';
import { API_URL } from '@/src/lib/api';
import { hasSession, setCachedUser } from '@/src/lib/session';
import type { Product, ShowToast } from '@/components/admin/products/types';

interface UseProductCatalogOptions {
  showToast: ShowToast;
  handleUnauthorized: () => void;
}

/**
 * Product list state for the admin catalog: loading, refresh, and the fast
 * per-row mutations (sold-out toggle, hero toggle, inline stock, delete).
 */
export function useProductCatalog({ showToast, handleUnauthorized }: UseProductCatalogOptions) {
  const [products, setProducts] = useState<Product[]>([]);
  const [waitlistCounts, setWaitlistCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fast single-product toggle & inline stock editing tracking
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [featuringId, setFeaturingId] = useState<string | null>(null);
  const [stockSavingId, setStockSavingId] = useState<string | null>(null);
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editingStockValue, setEditingStockValue] = useState('');

  // System popup state (no browser confirm/alert)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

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

  return {
    products,
    waitlistCounts,
    loading,
    errorMessage,
    triggerRefresh,
    togglingId,
    featuringId,
    stockSavingId,
    editingStockId,
    setEditingStockId,
    editingStockValue,
    setEditingStockValue,
    productToDelete,
    setProductToDelete,
    isDeletingProduct,
    handleToggleSoldOut,
    handleToggleFeatured,
    handleQuickStockSave,
    commitInlineStockEdit,
    handleDeleteConfirmed,
  };
}
