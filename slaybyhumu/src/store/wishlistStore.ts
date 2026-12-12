import { create } from 'zustand';
import axios from 'axios';
import { API_URL } from '@/src/lib/api';
import { hasSession } from '@/src/lib/session';

const API_BAR_URL = API_URL;
const GUEST_WISHLIST_KEY = 'sbh_guest_wishlist';

export interface WishlistProduct {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  images: string[];
  category?: string;
  description?: string;
}

function readGuestWishlist(): WishlistProduct[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is WishlistProduct => Boolean(item && typeof item._id === 'string'))
      : [];
  } catch {
    return [];
  }
}

function saveGuestWishlist(items: WishlistProduct[]) {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) window.localStorage.removeItem(GUEST_WISHLIST_KEY);
    else window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

interface WishlistStore {
  items: WishlistProduct[];
  guestHydrated: boolean;
  setItems: (items: WishlistProduct[]) => void;
  hydrateGuestWishlist: () => void;
  addItem: (product: WishlistProduct) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  isInWishlist: (productId: string) => boolean;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistStore>((set, get) => ({
  items: [],
  guestHydrated: false,

  setItems: (items) => set({ items }),

  hydrateGuestWishlist: () => {
    if (get().guestHydrated || hasSession()) return;
    const saved = readGuestWishlist();
    set({
      guestHydrated: true,
      items: saved.length > 0 && get().items.length === 0 ? saved : get().items,
    });
  },

  addItem: async (product) => {
    const signedIn = hasSession();

    // Optimistic UI update
    set((state) => {
      if (state.items.find((item) => item._id === product._id)) return state;
      const next = [...state.items, product];
      if (!signedIn) saveGuestWishlist(next);
      return { items: next };
    });

    // Sync with backend if logged in
    if (signedIn) {
      try {
        await axios.post(`${API_BAR_URL}/wishlist`, { productId: product._id });
      } catch (error) {
        console.error('Failed to sync wishlist to database', error);
      }
    }
  },

  removeItem: async (productId) => {
    const signedIn = hasSession();

    // Optimistic clean
    set((state) => {
      const next = state.items.filter((item) => item._id !== productId);
      if (!signedIn) saveGuestWishlist(next);
      return { items: next };
    });

    if (signedIn) {
      try {
        await axios.delete(`${API_BAR_URL}/wishlist/${productId}`);
      } catch (error) {
        console.error('Failed to remove from database wishlist', error);
      }
    }
  },

  isInWishlist: (productId) => {
    return get().items.some((item) => item._id === productId);
  },

  clearWishlist: () => {
    if (!hasSession()) saveGuestWishlist([]);
    set({ items: [] });
  },
}));
