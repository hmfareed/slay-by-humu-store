import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The tests run in Node, so give the code a browser-like localStorage
class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null; }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { localStorage: storage });
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const wig = { _id: '64b0000000000000000000a1', name: 'Bone Straight', price: 500, salePrice: 450, images: ['a.jpg'] };
const bob = { _id: '64b0000000000000000000b2', name: 'Bob', price: 300, images: [] };

describe('guest cart storage', () => {
  it('saves and restores the cart, and forgets it when taken', async () => {
    const { saveGuestCart, readGuestCart, takeGuestCart } = await import('@/src/lib/guestCart');
    saveGuestCart([{ product: wig, quantity: 2 }]);
    expect(readGuestCart()).toEqual([{ product: wig, quantity: 2 }]);
    expect(takeGuestCart()).toHaveLength(1);
    expect(readGuestCart()).toEqual([]);
  });

  it('drops broken items and keeps quantities sensible', async () => {
    const { readGuestCart } = await import('@/src/lib/guestCart');
    storage.setItem('sbh_guest_cart', JSON.stringify({
      savedAt: Date.now(),
      items: [{ product: wig, quantity: 2.7 }, { product: bob, quantity: 900 }, { product: { name: 'no id' }, quantity: 1 }, null, { product: bob, quantity: -3 }],
    }));
    expect(readGuestCart().map((i) => i.quantity)).toEqual([2, 50, 1]);
    storage.setItem('sbh_guest_cart', 'not json');
    expect(readGuestCart()).toEqual([]);
  });

  it('forgets a cart left for more than 30 days', async () => {
    const { readGuestCart } = await import('@/src/lib/guestCart');
    storage.setItem('sbh_guest_cart', JSON.stringify({ savedAt: Date.now() - 31 * 24 * 60 * 60 * 1000, items: [{ product: wig, quantity: 1 }] }));
    expect(readGuestCart()).toEqual([]);
    expect(storage.getItem('sbh_guest_cart')).toBeNull();
  });
});

describe('the cart keeps a guest cart in the browser', () => {
  it('saves every change a guest makes, and empties it when cleared', async () => {
    const { useCartStore } = await import('@/src/store/cartStore');
    const { readGuestCart } = await import('@/src/lib/guestCart');
    const cart = useCartStore.getState();

    await cart.addItem({ ...wig, quantity: 1 });
    await cart.addItem({ ...bob });
    await useCartStore.getState().updateQuantity(wig._id, 3);
    expect(readGuestCart().map((i) => [i.product.name, i.quantity])).toEqual([['Bone Straight', 3], ['Bob', 1]]);

    await useCartStore.getState().removeItem(bob._id);
    expect(readGuestCart()).toHaveLength(1);

    useCartStore.getState().clearCart();
    expect(storage.getItem('sbh_guest_cart')).toBeNull();
  });

  it('never stores a signed-in customer’s cart in the browser', async () => {
    storage.setItem('sbh_user', JSON.stringify({ _id: 'u1', name: 'Ama', email: 'a@x.com', role: 'user' }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
    const { useCartStore } = await import('@/src/store/cartStore');
    useCartStore.getState().setItems([{ product: wig, quantity: 1 }]);
    expect(storage.getItem('sbh_guest_cart')).toBeNull();
  });
});
