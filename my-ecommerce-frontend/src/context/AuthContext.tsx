'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/src/store/cartStore';
import { useWishlistStore, type WishlistProduct } from '@/src/store/wishlistStore';
import { useNotificationStore } from '@/src/store/notificationStore';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';
import { readGuestCart, takeGuestCart } from '@/src/lib/guestCart';
import {
  getCachedUser,
  hasLegacyToken,
  setCachedUser,
  takeLegacyToken,
  toSessionUser,
  type SessionUser,
} from '@/src/lib/session';

const API = API_URL;

// How often to check for new notifications while the tab is open
const NOTIFICATION_POLL_MS = 30_000;

type UserInfo = SessionUser;

interface AuthContextType {
  user: UserInfo | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  /** Call after a successful login or sign-up response (the server has set the session cookie). */
  login: (user: UserInfo) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  orderCount: number;
}

const AuthContext = createContext<AuthContextType | null>(null);

// The session is an httpOnly cookie the browser sends with every same-origin
// request, so no request here adds an Authorization header.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(() => getCachedUser());
  // Only wait before rendering signed-in pages while an old login is being moved to a cookie
  const [isLoading, setIsLoading] = useState(() => hasLegacyToken());
  const [orderCount, setOrderCount] = useState(0);
  const router = useRouter();
  const { showNotification } = useNotification();

  const saveUser = useCallback((next: UserInfo | null) => {
    setCachedUser(next);
    setUser(next);
  }, []);

  // Forget the signed-in account on this device (cart, wishlist and counts too)
  const clearLocalSession = useCallback(() => {
    saveUser(null);
    setOrderCount(0);
    useCartStore.getState().clearCart();
    useWishlistStore.getState().clearWishlist();
    useNotificationStore.getState().resetUnread();
  }, [saveUser]);

  const logout = useCallback(() => {
    fetch(`${API}/users/logout`, { method: 'POST' }).catch(() => {});
    clearLocalSession();
    router.push('/login');
  }, [clearLocalSession, router]);

  const expireSession = useCallback(() => {
    console.warn('Session expired. Logging out.');
    showNotification('Your session has expired. Please log in again.', 'error');
    logout();
  }, [logout, showNotification]);

  const fetchUserData = useCallback(async () => {
    try {
      const [wlRes, cartRes, notifRes, ordersRes] = await Promise.all([
        fetch(`${API}/wishlist`),
        fetch(`${API}/cart`),
        fetch(`${API}/notifications`),
        fetch(`${API}/orders`),
      ]);

      if ([wlRes, cartRes, notifRes, ordersRes].some((res) => res.status === 401)) {
        expireSession();
        return;
      }

      if (wlRes.ok) {
        const wlData: { items?: { product: WishlistProduct }[] } = await wlRes.json();
        useWishlistStore.getState().setItems(wlData.items?.map((i) => i.product) || []);
      }

      if (cartRes.ok) {
        const cartData = await cartRes.json();
        useCartStore.getState().setItems(cartData.items || []);
      }

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        const unread = Array.isArray(notifData) ? notifData.filter((n: { isRead: boolean }) => !n.isRead).length : 0;
        useNotificationStore.getState().setUnreadCount(unread);
      }

      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        const activeOrders = Array.isArray(ordersData)
          ? ordersData.filter((o: { status: string }) => ['pending', 'processing', 'shipped'].includes(o.status))
          : [];
        setOrderCount(activeOrders.length);
      }
    } catch (err) {
      console.error('Failed to fetch secured data', err);
    }
  }, [expireSession]);

  // On load: move a pre-cookie login into a session cookie, then confirm the
  // session is still valid and load the account's cart, wishlist and counts.
  useEffect(() => {
    let cancelled = false;

    // A guest gets back the cart they left (restored after the first render so
    // the server-rendered page and the browser agree)
    if (!getCachedUser() && !hasLegacyToken()) {
      const saved = readGuestCart();
      if (saved.length > 0) useCartStore.getState().setItems(saved);
    }

    (async () => {
      const legacyToken = takeLegacyToken();
      if (legacyToken) {
        try {
          const res = await fetch(`${API}/users/session`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${legacyToken}` },
          });
          if (!cancelled) saveUser(res.ok ? toSessionUser(await res.json()) : null);
        } catch (err) {
          console.error('Failed to restore session:', err);
        }
        if (!cancelled) setIsLoading(false);
      }

      if (cancelled || !getCachedUser()) return;
      try {
        const res = await fetch(`${API}/users/me`);
        if (cancelled) return;
        if (res.ok) {
          saveUser(toSessionUser(await res.json()));
          fetchUserData();
        } else if (res.status === 401) {
          // Signed out elsewhere or expired: forget it quietly, without leaving the page
          clearLocalSession();
        }
      } catch (err) {
        console.error('Failed to check session:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Runs once per page load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll for new notifications while the tab is visible (Vercel can't hold a
  // WebSocket open, so this replaces the old Socket.IO push).
  useEffect(() => {
    if (!user?._id) return;

    let since: string | null = null; // server time of the previous poll
    let stopped = false;
    const seen = new Set<string>(); // the server overlaps polls a little; skip repeats

    const handleNewNotification = (notification: { _id: string; title: string }) => {
      showNotification(notification.title, 'info');
      useNotificationStore.getState().incrementUnread();
      // The notifications page listens for this to show it straight away
      window.dispatchEvent(new CustomEvent('new_notification', { detail: notification }));
    };

    const poll = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      try {
        const query = since ? `?since=${encodeURIComponent(since)}` : '';
        const res = await fetch(`${API}/notifications/poll${query}`);
        if (!res.ok || stopped) return;
        const data: { notifications: { _id: string; title: string }[]; serverTime: string } = await res.json();
        since = data.serverTime;
        // Newest first from the server; show oldest first so the list ends up in order
        for (const notification of [...data.notifications].reverse()) {
          if (seen.has(notification._id)) continue;
          seen.add(notification._id);
          handleNewNotification(notification);
        }
        if (seen.size > 200) seen.clear();
      } catch (err) {
        console.error('Notification poll failed:', err);
      }
    };

    poll();
    const interval = window.setInterval(poll, NOTIFICATION_POLL_MS);
    // Catch up as soon as the customer comes back to the tab
    document.addEventListener('visibilitychange', poll);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [user?._id, showNotification]);

  const login = useCallback(
    (userInfo: UserInfo) => {
      saveUser(toSessionUser(userInfo));
      // Add what they picked as a guest to the account's cart, then load the
      // combined cart (it replaces the one on screen)
      const guestItems = takeGuestCart();
      (async () => {
        for (const item of guestItems) {
          try {
            await fetch(`${API}/cart`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ productId: item.product._id, quantity: item.quantity }),
            });
          } catch {
            // e.g. offline: the item stays in the list on screen until the cart reloads
          }
        }
        fetchUserData();
      })();
    },
    [saveUser, fetchUserData],
  );

  const refreshUser = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API}/users/me`);
      if (res.ok) {
        saveUser(toSessionUser(await res.json()));
        fetchUserData();
      } else if (res.status === 401) {
        logout();
      }
    } catch (err) {
      console.error('Failed to refresh user:', err);
    }
  }, [user, saveUser, fetchUserData, logout]);

  // fetch() for signed-in requests: JSON by default, and a 401 ends the session
  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
      if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) expireSession();
      return res;
    },
    [expireSession],
  );

  return (
    <AuthContext.Provider
      value={{ user, isLoggedIn: !!user, isLoading, login, logout, refreshUser, authFetch, orderCount }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
