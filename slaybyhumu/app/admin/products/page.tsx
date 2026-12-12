'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, AlertCircle, RefreshCw } from 'lucide-react';
import { setCachedUser } from '@/src/lib/session';
import { getCategoryName, type Product, type StockFilter, type ToastType } from '@/components/admin/products/types';
import { useProductCatalog } from '@/components/admin/products/useProductCatalog';
import { useProductForm } from '@/components/admin/products/useProductForm';
import ProductToast from '@/components/admin/products/ProductToast';
import ProductFilters from '@/components/admin/products/ProductFilters';
import ProductMobileList from '@/components/admin/products/ProductMobileList';
import ProductTable from '@/components/admin/products/ProductTable';
import StockStepper from '@/components/admin/products/StockStepper';
import ProductFormModal from '@/components/admin/products/ProductFormModal';
import DeleteProductDialog from '@/components/admin/products/DeleteProductDialog';

function AdminProductsContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const urlStock = searchParams.get('stock');
  const initialStockFilter = urlStock === 'low' || urlStock === 'out' ? urlStock : 'all';

  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);
  const [prevUrlStock, setPrevUrlStock] = useState<string | null>(urlStock);
  const [search, setSearch] = useState(urlSearch ?? '');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>(initialStockFilter);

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

  const [notification, setNotification] = useState<{ type: ToastType; message: string } | null>(null);

  const showToast = (type: ToastType, msg: string) => {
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

  const catalog = useProductCatalog({ showToast, handleUnauthorized });
  const { products, waitlistCounts, loading, errorMessage, triggerRefresh } = catalog;
  const form = useProductForm({ showToast, handleUnauthorized, triggerRefresh });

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

  const renderStockStepper = (product: Product) => (
    <StockStepper
      product={product}
      busy={catalog.stockSavingId === product._id}
      isEditing={catalog.editingStockId === product._id}
      editingValue={catalog.editingStockValue}
      onEditingValueChange={catalog.setEditingStockValue}
      onStartEdit={() => {
        catalog.setEditingStockId(product._id);
        catalog.setEditingStockValue(String(product.stock));
      }}
      onCancelEdit={() => catalog.setEditingStockId(null)}
      onCommitEdit={() => catalog.commitInlineStockEdit(product)}
      onSave={(nextStock) => void catalog.handleQuickStockSave(product, nextStock)}
    />
  );

  const rowActions = {
    waitlistCounts,
    togglingId: catalog.togglingId,
    featuringId: catalog.featuringId,
    onToggleSoldOut: catalog.handleToggleSoldOut,
    onToggleFeatured: catalog.handleToggleFeatured,
    onEdit: form.handleEdit,
    onDelete: catalog.setProductToDelete,
    renderStockStepper,
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Floating System Toast */}
      <ProductToast notification={notification} />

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
          onClick={form.openForCreate}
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
      <ProductFilters
        search={search}
        onSearchChange={setSearch}
        stockFilter={stockFilter}
        onStockFilterChange={setStockFilter}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={setCategoryFilter}
        totalCount={products.length}
        featuredTotal={featuredTotal}
        lowStockTotal={lowStockTotal}
        soldOutTotal={soldOutTotal}
        waitlistedTotal={waitlistedTotal}
      />

      {/* Mobile Card Layout */}
      <ProductMobileList loading={loading} products={filteredProducts} {...rowActions} />

      {/* PC Table Layout */}
      <ProductTable loading={loading} products={filteredProducts} {...rowActions} />

      {/* Add/Edit Product Modal */}
      <ProductFormModal form={form} />

      {/* Product Deletion Confirmation Dialog */}
      <DeleteProductDialog
        product={catalog.productToDelete}
        isDeleting={catalog.isDeletingProduct}
        onCancel={() => catalog.setProductToDelete(null)}
        onConfirm={catalog.handleDeleteConfirmed}
      />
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
