import type { ReactNode } from 'react';

export interface Product {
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

export interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
}

export interface ProductFormData {
  name: string;
  description: string;
  price: string;
  salePrice: string;
  category: string;
  stock: string;
  brand: string;
  texture: string;
  lace: string;
  longevity: string;
  styling: string;
  badge: string;
  isFeatured: boolean;
  isSoldOut: boolean;
}

export type StockFilter = 'all' | 'low' | 'out' | 'featured' | 'waitlist';

export type ToastType = 'success' | 'error';
export type ShowToast = (type: ToastType, msg: string) => void;

export const MAX_IMAGES = 5;
export const STORE_CATEGORIES = ['Straight', 'Curly', 'Wavy', 'Short', 'Long'];

export const createEmptyFormData = (): ProductFormData => ({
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

export const getCategoryName = (category: Product['category']): string =>
  typeof category === 'string' ? category : category?.name || '';

export const formatAdminPrice = (amount: number) =>
  `₵${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

// Returns an error message for the regular/sale price pair, or null if valid.
// An empty sale price means "no sale".
export const getPricingError = (price: string, salePrice: string): string | null => {
  if (salePrice.trim() === '') return null;
  const sale = Number(salePrice);
  const regular = Number(price);
  if (!Number.isFinite(sale) || sale <= 0) return 'Sale price must be greater than 0.';
  if (price.trim() !== '' && Number.isFinite(regular) && sale >= regular) {
    return 'Sale price must be lower than the regular price.';
  }
  return null;
};

export const stockColorClass = (stock: number) =>
  stock > 10
    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
    : stock > 0
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';

/** Props shared by the mobile card list and desktop table for per-row actions. */
export interface ProductRowActions {
  waitlistCounts: Record<string, number>;
  togglingId: string | null;
  featuringId: string | null;
  onToggleSoldOut: (id: string, currentStatus?: boolean) => Promise<void>;
  onToggleFeatured: (product: Product) => Promise<void>;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  renderStockStepper: (product: Product) => ReactNode;
}
