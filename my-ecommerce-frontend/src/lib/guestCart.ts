// A guest's cart, kept in the browser so it survives reloads, closing the tab
// and coming back later. Signed-in customers' carts are kept on the server
// instead, so this only ever holds a guest's cart. Holds product details for
// display only; prices are always re-checked on the server at checkout.

import type { CartItem } from '@/src/store/cartStore';

const KEY = 'sbh_guest_cart';
const KEEP_DAYS = 30;
const MAX_ITEMS = 50;
const MAX_QTY = 50;

const hasStorage = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

// Only well-formed items, with sensible quantities: the stored copy may be old
// or edited by hand
const clean = (items: unknown): CartItem[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is CartItem =>
      !!item &&
      typeof item === 'object' &&
      typeof item.product?._id === 'string' &&
      typeof item.product?.name === 'string' &&
      typeof item.product?.price === 'number' &&
      Number.isFinite(item.quantity),
    )
    .map((item) => ({
      product: { ...item.product, images: Array.isArray(item.product.images) ? item.product.images : [] },
      quantity: Math.min(Math.max(1, Math.floor(item.quantity)), MAX_QTY),
    }))
    .slice(0, MAX_ITEMS);
};

export function readGuestCart(): CartItem[] {
  if (!hasStorage()) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved || typeof saved.savedAt !== 'number') return [];
    if (Date.now() - saved.savedAt > KEEP_DAYS * 24 * 60 * 60 * 1000) {
      localStorage.removeItem(KEY);
      return [];
    }
    return clean(saved.items);
  } catch {
    return [];
  }
}

export function saveGuestCart(items: CartItem[]) {
  if (!hasStorage()) return;
  try {
    if (items.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), items: clean(items) }));
  } catch {
    // Storage full or blocked (e.g. private browsing): the cart still works for this visit
  }
}

// Returns the guest cart and forgets it (used when the guest signs in)
export function takeGuestCart(): CartItem[] {
  const items = readGuestCart();
  saveGuestCart([]);
  return items;
}
