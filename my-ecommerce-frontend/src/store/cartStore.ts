// src/store/cartStore.ts
import { create } from 'zustand';
import axios from 'axios';
import { API_URL } from '@/src/lib/api';
import { getEffectivePrice } from '@/src/lib/pricing';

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
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    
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
    if (token) {
      try {
        await axios.post(`${API_BAR_URL}/cart`, {
          productId: product._id,
          quantity: product.quantity || 1,
        }, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch (error) {
        console.error('Failed to sync cart with backend:', error);
      }
    }
  },

  removeItem: async (productId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    // Optimistic UI update
    set((state) => ({
      items: state.items.filter(item => item.product._id !== productId)
    }));

    // Sync with backend if logged in
    if (token) {
      try {
        await axios.delete(`${API_BAR_URL}/cart/${productId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch (error) {
        console.error('Failed to remove item from backend cart:', error);
      }
    }
  },

  updateQuantity: async (productId: string, quantity: number) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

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
    if (token) {
      try {
        await axios.put(`${API_BAR_URL}/cart/${productId}`, {
          quantity
        }, {
          headers: { Authorization: `Bearer ${token}` }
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