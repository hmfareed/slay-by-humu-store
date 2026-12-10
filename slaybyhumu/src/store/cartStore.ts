// src/store/cartStore.ts
import { create } from 'zustand';
import axios from 'axios';
import { API_URL } from '@/src/lib/api';
import { hasSession } from '@/src/lib/session';
import { getEffectivePrice } from '@/src/lib/pricing';
import { saveGuestCart } from '@/src/lib/guestCart';

const API_BAR_URL = API_URL;

export interface CartProduct {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  images: string[];
  category?: string | { name: string; _id: string };
  description?: string;
}

export interface CartItem {
  product: CartProduct;
  quantity: number;
}

interface CartStore {
  items: CartItem[];
  addItem: (product: CartProduct & { quantity?: number }) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  clearCart: () => void;
  getTotalItems: () => number;
  getTotalPrice: () => number;
  setItems: (items: CartItem[]) => void;
}

// Same per-item limit the server enforces for carts and checkout
const MAX_QTY_PER_ITEM = 50;

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],

  setItems: (items) => set({ items }),

  addItem: async (product) => {
    const signedIn = hasSession();
    
    // Optimistic UI update
    set((state) => {
      const existing = state.items.findIndex(item => item.product._id === product._id);
      if (existing !== -1) {
        const updated = [...state.items];
        updated[existing].quantity = Math.min(updated[existing].quantity + (product.quantity || 1), MAX_QTY_PER_ITEM);
        return { items: updated };
      } else {
        return { items: [...state.items, { product, quantity: product.quantity || 1 }] };
      }
    });

    // Sync with backend if logged in
    if (signedIn) {
      try {
        await axios.post(`${API_BAR_URL}/cart`, {
          productId: product._id,
          quantity: product.quantity || 1,
        });
      } catch (error) {
        console.error('Failed to sync cart with backend:', error);
      }
    }
  },

  removeItem: async (productId: string) => {
    const signedIn = hasSession();

    // Optimistic UI update
    set((state) => ({
      items: state.items.filter(item => item.product._id !== productId)
    }));

    // Sync with backend if logged in
    if (signedIn) {
      try {
        await axios.delete(`${API_BAR_URL}/cart/${productId}`);
      } catch (error) {
        console.error('Failed to remove item from backend cart:', error);
      }
    }
  },

  updateQuantity: async (productId: string, quantity: number) => {
    const signedIn = hasSession();

    if (quantity <= 0) {
      await get().removeItem(productId);
      return;
    }
    quantity = Math.min(quantity, MAX_QTY_PER_ITEM);

    // Optimistic UI update
    set((state) => {
      const existing = state.items.findIndex(item => item.product._id === productId);
      if (existing !== -1) {
        const updated = [...state.items];
        updated[existing].quantity = quantity;
        return { items: updated };
      }
      return state;
    });

    // Sync with backend if logged in
    if (signedIn) {
      try {
        await axios.put(`${API_BAR_URL}/cart/${productId}`, {
          quantity
        });
      } catch (error) {
        console.error('Failed to update quantity on backend:', error);
      }
    }
  },

  clearCart: () => set({ items: [] }),

  getTotalItems: () => {
    return get().items.reduce((total, item) => total + item.quantity, 0);
  },

  getTotalPrice: () => {
    return get().items.reduce((total, item) => total + getEffectivePrice(item.product) * item.quantity, 0);
  }
}));

// Keep a guest's cart in the browser whenever it changes. Signed-in carts are
// saved on the server, so they're never written here. (Signing out clears the
// cart while signed out, which empties the saved copy too.)
if (typeof window !== 'undefined') {
  useCartStore.subscribe((state, previous) => {
    if (state.items !== previous.items && !hasSession()) saveGuestCart(state.items);
  });
}
