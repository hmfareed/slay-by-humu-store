'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Heart } from 'lucide-react';
import { useWishlistStore, type WishlistProduct } from '@/src/store/wishlistStore';
import { useNotification } from '@/src/context/NotificationContext';

const emptySubscribe = () => () => {};

interface WishlistButtonProduct {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  images?: string[];
  category?: string | { name: string };
  description?: string;
}

export default function WishlistButton({
  product,
  variant = 'icon',
  className = '',
}: {
  product: WishlistButtonProduct;
  variant?: 'icon' | 'pill';
  className?: string;
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const items = useWishlistStore((s) => s.items);
  const addItem = useWishlistStore((s) => s.addItem);
  const removeItem = useWishlistStore((s) => s.removeItem);
  const hydrateGuestWishlist = useWishlistStore((s) => s.hydrateGuestWishlist);
  const { showNotification } = useNotification();

  useEffect(() => {
    hydrateGuestWishlist();
  }, [hydrateGuestWishlist]);

  const saved = mounted && items.some((item) => item._id === product._id);

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (saved) {
      void removeItem(product._id);
      showNotification(`Removed ${product.name} from wishlist`, 'info');
      return;
    }

    const payload: WishlistProduct = {
      _id: product._id,
      name: product.name,
      price: product.price,
      salePrice: product.salePrice ?? null,
      images: product.images || [],
      category: typeof product.category === 'object' ? product.category?.name : product.category,
      description: product.description,
    };
    void addItem(payload);
    showNotification(`${product.name} saved to wishlist`, 'success');
  };

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-sans font-semibold uppercase tracking-wider transition-all active:scale-95 ${
          saved
            ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            : 'border-brand-text/15 bg-brand-panel/60 text-brand-text hover:border-brand-accent/50 hover:text-brand-accent'
        } ${className}`}
      >
        <Heart className={`w-4 h-4 transition-transform ${saved ? 'fill-current scale-110' : ''}`} />
        <span>{saved ? 'Saved' : 'Save'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
      className={`w-9 h-9 rounded-full bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md border border-black/5 dark:border-white/10 shadow-sm flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${className}`}
    >
      <Heart
        className={`w-4 h-4 transition-colors ${
          saved ? 'text-rose-500 fill-rose-500' : 'text-zinc-600 dark:text-zinc-300 hover:text-rose-500'
        }`}
      />
    </button>
  );
}
