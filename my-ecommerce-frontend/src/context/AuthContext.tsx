'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/src/store/cartStore';
import { useWishlistStore } from '@/src/store/wishlistStore';
import { useNotificationStore } from '@/src/store/notificationStore';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';
import { decodeToken, isTokenExpired } from '@/src/lib/jwt';

const API = API_URL;

// How often to check for new notifications while the tab is open
const NOTIFICATION_POLL_MS = 30_000;

interface UserInfo {
  _id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
}

interface AuthContextType {
  user: UserInfo | null;
  token: string | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  login: (token: string, user: UserInfo) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  orderCount: number;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('token');
      if (stored && !isTokenExpired(stored)) {
        return stored;
      } else if (stored) {
        localStorage.removeItem('token');
      }
    }
    return null;
  });

  const [user, setUser] = useState<UserInfo | null>(() => {
    if (typeof window !== 'undefined') {
      const storedToken = localStorage.getItem('token');
      if (storedToken && !isTokenExpired(storedToken)) {
        try {
          const payload = decodeToken(storedToken);
          if (payload) {
            return {
              _id: payload.id || payload._id || '',
              name: payload.name || '',
              email: payload.email || '',
              role: payload.role || 'user',
              avatar: payload.avatar,
            };
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(true);
  const [orderCount, setOrderCount] = useState(0);
  const router = useRouter();
  const { showNotification } = useNotification();

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setOrderCount(0);
    
    // Clear global stores to prevent state leaking between users on same device
    useCartStore.getState().clearCart();
    useWishlistStore.getState().clearWishlist();

    router.push('/login');
  }, [router]);

  const fetchUserData = useCallback(async (activeToken: string) => {
    if (isTokenExpired(activeToken)) {
      logout();
      return;
    }

    try {
      const headers = { Authorization: `Bearer ${activeToken}` };
      
      const [wlRes, cartRes, notifRes, ordersRes] = await Promise.all([
        fetch(`${API}/wishlist`, { headers }),
        fetch(`${API}/cart`, { headers }),
        fetch(`${API}/notifications`, { headers }),
        fetch(`${API}/orders`, { headers })
      ]);

      if (wlRes.status === 401 || cartRes.status === 401 || notifRes.status === 401 || ordersRes.status === 401) {
        console.warn('Session expired. Logging out.');
        showNotification('Your session has expired. Please log in again.', 'error');
        logout();
        return;
      }

      if (wlRes.ok) {
        const wlData = await wlRes.json();
        const formattedWishlist = wlData.items?.map((i: any) => i.product) || [];
        useWishlistStore.getState().setItems(formattedWishlist);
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
        const activeOrders = Array.isArray(ordersData) ? ordersData.filter((o: any) => ['pending', 'processing', 'shipped'].includes(o.status)) : [];
        setOrderCount(activeOrders.length);
      }
    } catch (err) {
      console.error('Failed to fetch secured data', err);
    }
  }, [logout, showNotification]);

  // Init data after mount
  useEffect(() => {
    if (token) {
      fetchUserData(token);
    }
    setIsLoading(false);
  }, [token, fetchUserData]);

  // Poll for new notifications while the tab is visible (Vercel can't hold a
  // WebSocket open, so this replaces the old Socket.IO push).
  useEffect(() => {
    if (!token || !user?._id) return;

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
        const res = await fetch(`${API}/notifications/poll${query}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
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
  }, [token, user?._id, showNotification]);

  const login = useCallback((newToken: string, userInfo: UserInfo) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
    setUser(userInfo);
    fetchUserData(newToken);
  }, [fetchUserData]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API}/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser({ _id: data._id, name: data.name, email: data.email, role: data.role, avatar: data.avatar });
        fetchUserData(token);
      } else if (res.status === 401) {
        logout();
      }
    } catch (err) {
      console.error('Failed to refresh user:', err);
    }
  }, [token, fetchUserData, logout]);

  // Helper: fetch with auth header and auto logout on 401
  const authFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      console.warn('Authentication token expired or rejected. Logging out.');
      showNotification('Your session has expired. Please log in again.', 'error');
      logout();
    }
    return res;
  }, [token, logout, showNotification]);

  return (
    <AuthContext.Provider value={{ user, token, isLoggedIn: !!token, isLoading, login, logout, refreshUser, authFetch, orderCount }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
