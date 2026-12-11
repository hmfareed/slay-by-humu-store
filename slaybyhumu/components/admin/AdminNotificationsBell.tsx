'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Loader2,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { setCachedUser } from '@/src/lib/session';
import { useNotificationStore } from '@/src/store/notificationStore';

interface AdminNotification {
  _id: string;
  title: string;
  message: string;
  isRead: boolean;
  type: 'order' | 'system' | 'account';
  createdAt: string;
}

const ORDER_NUMBER_REGEX = /\bSBH-[A-Z0-9]{6,}\b/i;

function formatRelativeTime(iso: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

function getDestination(notification: AdminNotification): string | null {
  const orderMatch = notification.message.match(ORDER_NUMBER_REGEX);
  if (orderMatch) {
    return `/admin/orders?search=${encodeURIComponent(orderMatch[0].toUpperCase())}`;
  }
  if (notification.type === 'order' || /order|stock/i.test(notification.title)) {
    return '/admin/orders';
  }
  return null;
}

export default function AdminNotificationsBell() {
  const router = useRouter();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const setUnreadCount = useNotificationStore((s) => s.setUnreadCount);
  const decrementUnread = useNotificationStore((s) => s.decrementUnread);
  const resetUnread = useNotificationStore((s) => s.resetUnread);

  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/notifications`, { cache: 'no-store' });

      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || 'Could not load notifications.');
      }

      const data: AdminNotification[] = await res.json();
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      setUnreadCount(list.filter((n) => !n.isRead).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [setUnreadCount]);

  // Listen for live notifications pushed by AuthContext's polling loop
  useEffect(() => {
    const onNewNotification = (event: Event) => {
      const detail = (event as CustomEvent<AdminNotification>).detail;
      if (!detail?._id) return;
      setItems((prev) => {
        if (prev.some((n) => n._id === detail._id)) return prev;
        return [detail, ...prev];
      });
    };

    window.addEventListener('new_notification', onNewNotification);
    return () => window.removeEventListener('new_notification', onNewNotification);
  }, []);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications();
    }
  };

  const handleItemClick = async (notification: AdminNotification) => {
    if (!notification.isRead) {
      setItems((prev) =>
        prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n)),
      );
      decrementUnread();
      try {
        await fetch(`${API_URL}/notifications/${notification._id}/read`, { method: 'PUT' });
      } catch (err) {
        console.error('Failed to mark notification read:', err);
      }
    }

    const destination = getDestination(notification);
    setIsOpen(false);
    if (destination) {
      router.push(destination);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch(`${API_URL}/notifications`, { method: 'PUT' });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        resetUnread();
      }
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`p-2 relative rounded-xl transition-all active:scale-95 ${
          isOpen
            ? 'bg-zinc-100 dark:bg-zinc-800 text-[#C5A059]'
            : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
        }`}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C5A059] text-zinc-950 text-[10px] font-bold flex items-center justify-center tabular-nums border-2 border-white dark:border-[#121212] leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Admin notifications"
          className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-50"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-sm font-semibold text-zinc-900 dark:text-white">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#C5A059]/15 text-[#C5A059] text-[10px] font-bold tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#C5A059] hover:bg-[#C5A059]/10 transition-colors disabled:opacity-50"
                >
                  {markingAll ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <CheckCheck size={13} />
                  )}
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                disabled={loading}
                aria-label="Refresh notifications"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="max-h-[65vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {loading && items.length === 0 ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-36 bg-zinc-200 dark:bg-zinc-800 rounded" />
                      <div className="h-3 w-full bg-zinc-100 dark:bg-zinc-800/60 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
                <button
                  type="button"
                  onClick={() => void fetchNotifications()}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:text-[#C5A059] transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center">
                <Bell size={24} className="mx-auto text-zinc-300 dark:text-zinc-700 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  All caught up
                </p>
                <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                  New orders and stock alerts will show up here.
                </p>
              </div>
            ) : (
              items.slice(0, 20).map((item) => {
                const isShortfall = /short on stock/i.test(item.title);
                const isOrder = item.type === 'order' || ORDER_NUMBER_REGEX.test(item.message);
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/70 ${
                      !item.isRead ? 'bg-[#C5A059]/[0.05]' : ''
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isShortfall
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : isOrder
                            ? 'bg-[#C5A059]/15 text-[#C5A059]'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {isShortfall ? (
                        <AlertTriangle size={15} />
                      ) : isOrder ? (
                        <ShoppingCart size={15} />
                      ) : (
                        <Bell size={15} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            item.isRead
                              ? 'font-medium text-zinc-700 dark:text-zinc-300'
                              : 'font-semibold text-zinc-900 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-[#C5A059] shrink-0 mt-1"
                          />
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                      <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1 tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
