import { useState, useEffect } from 'react';
import { API_URL } from '@/src/lib/api';
import { hasSession, setCachedUser } from '@/src/lib/session';
import type { Order } from '@/components/admin/orders/types';

/** Loads the orders ledger for the selected date range and exposes a manual refresh. */
export function useOrdersFeed() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadedAtMs, setLoadedAtMs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const triggerRefresh = () => {
    setLoading(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;

    const loadOrders = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }

        const params = new URLSearchParams();
        if (fromDate) params.append('fromDate', fromDate);
        if (toDate) params.append('toDate', toDate);

        const query = params.toString();
        const res = await fetch(`${API_URL}/orders/all${query ? `?${query}` : ''}`, { cache: 'no-store' });
        if (!active) return;

        if (res.status === 401) {
          setCachedUser(null);
          setErrorMessage('Your session has expired. Redirecting to login...');
          setTimeout(() => {
            window.location.href = '/login?expired=true';
          }, 1200);
          return;
        }

        if (res.status === 403) {
          setErrorMessage('Access denied: You are not authorized as an administrator.');
          setOrders([]);
          return;
        }

        const data = await res.json();
        if (!active) return;
        if (Array.isArray(data)) {
          setOrders(data);
          setLoadedAtMs(Date.now());
          setErrorMessage(null);
        } else {
          setErrorMessage(data.message || 'Failed to load orders');
          setOrders([]);
        }
      } catch (error) {
        if (!active) return;
        console.error('Error fetching orders:', error);
        setErrorMessage('Network error while connecting to server. Please check backend connection.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadOrders();
    return () => {
      active = false;
    };
  }, [fromDate, toDate, refreshKey]);

  return {
    orders,
    setOrders,
    loadedAtMs,
    loading,
    setLoading,
    errorMessage,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    triggerRefresh,
  };
}
