'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { API_URL } from '@/src/lib/api';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  UserX,
  UserCheck,
  Trash2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  X,
  ChevronRight,
  MessageCircle,
  ShoppingBag,
  Mail,
  Download,
  Copy,
  Check,
} from 'lucide-react';
import { hasSession, setCachedUser } from '@/src/lib/session';
import { customerWhatsappLink } from '@/src/lib/contact';

interface RegisteredUser {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  avatar?: string;
  totalOrders?: number;
  totalSpent?: number;
}

interface GuestBuyer {
  key: string;
  name: string;
  email: string;
  phone: string;
  totalOrders: number;
  paidOrders: number;
  totalSpent: number;
  firstOrderAt: string;
  lastOrderAt: string;
  searchQuery: string;
}

interface NewsletterSubscriber {
  _id: string;
  email: string;
  source?: string;
  isActive: boolean;
  user?: { _id: string; name: string } | null;
  createdAt: string;
}

type DirectoryTab = 'registered' | 'guests' | 'subscribers';

function AdminCustomersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);

  const [activeTab, setActiveTab] = useState<DirectoryTab>('registered');
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [guests, setGuests] = useState<GuestBuyer[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [copiedEmails, setCopiedEmails] = useState(false);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState(urlSearch ?? '');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }

  // System popup state (no browser confirm/alert)
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const triggerRefresh = () => {
    setLoading(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;

    const loadDirectory = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }

        const [usersRes, guestsRes, subsRes] = await Promise.all([
          fetch(`${API_URL}/users`, { cache: 'no-store' }),
          fetch(`${API_URL}/admin/guests`, { cache: 'no-store' }),
          fetch(`${API_URL}/admin/subscribers`, { cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;

        if (usersRes.status === 401 || guestsRes.status === 401) {
          setCachedUser(null);
          setErrorMessage('Your session has expired. Redirecting to login...');
          setTimeout(() => {
            window.location.href = '/login?expired=true';
          }, 1200);
          return;
        }

        if (usersRes.status === 403 || guestsRes.status === 403) {
          setErrorMessage('Access denied: You are not authorized as an administrator.');
          setUsers([]);
          setGuests([]);
          setSubscribers([]);
          return;
        }

        const [usersData, guestsData, subsData] = await Promise.all([
          usersRes.json().catch(() => null),
          guestsRes.json().catch(() => null),
          subsRes && subsRes.ok ? subsRes.json().catch(() => null) : Promise.resolve(null),
        ]);
        if (!active) return;

        if (Array.isArray(usersData)) {
          setUsers(usersData);
          setErrorMessage(null);
        } else {
          setErrorMessage(usersData?.message || 'Failed to load customers');
          setUsers([]);
        }

        setGuests(Array.isArray(guestsData) ? guestsData : []);
        setSubscribers(Array.isArray(subsData) ? subsData : []);
      } catch (error) {
        if (!active) return;
        console.error('Error fetching customers:', error);
        setErrorMessage('Network error while connecting to server. Please check backend connection.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDirectory();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleToggleStatus = async (userId: string) => {
    setActionLoading(userId);
    try {
      const res = await fetch(`${API_URL}/users/${userId}/status`, {
        method: 'PUT',
      });
      if (res.status === 401) {
        setCachedUser(null);
        router.replace('/login?expired=true');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, isActive: data.isActive } : u)));
        showToast('success', `Client status updated to ${data.isActive ? 'Active' : 'Disabled'}.`);
      } else {
        showToast('error', 'Failed to update client status');
      }
    } catch (error) {
      console.error('Toggle error:', error);
      showToast('error', 'Network error while updating status');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteConfirmed = async (userId: string, name: string) => {
    setIsDeletingUser(true);
    try {
      const res = await fetch(`${API_URL}/users/${userId}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        setCachedUser(null);
        router.replace('/login?expired=true');
        return;
      }
      if (res.ok) {
        setUsers((prev) => prev.filter((u) => u._id !== userId));
        setUserToDelete(null);
        showToast('success', `Client account for ${name} has been permanently deleted.`);
      } else {
        const data = await res.json().catch(() => ({}));
        showToast('error', data.message || 'Failed to delete user');
      }
    } catch (error) {
      console.error('Delete error:', error);
      showToast('error', 'Network error while deleting user');
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleRowClick = (e: React.MouseEvent, href: string) => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;

    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea')) return;

    if (e.metaKey || e.ctrlKey) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    router.push(href);
  };

  const q = search.trim().toLowerCase();
  const filteredUsers = users.filter(
    (u) =>
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.phone && u.phone.toLowerCase().includes(q)),
  );

  const filteredGuests = guests.filter(
    (g) =>
      !q ||
      (g.name || '').toLowerCase().includes(q) ||
      (g.email || '').toLowerCase().includes(q) ||
      (g.phone && g.phone.toLowerCase().includes(q)),
  );

  const filteredSubscribers = subscribers.filter(
    (s) =>
      !q ||
      s.email.toLowerCase().includes(q) ||
      (s.user?.name || '').toLowerCase().includes(q) ||
      (s.source || '').toLowerCase().includes(q),
  );

  const handleCopySubscriberEmails = async () => {
    const list = filteredSubscribers.map((s) => s.email).join(', ');
    if (!list) return;
    try {
      await navigator.clipboard.writeText(list);
      setCopiedEmails(true);
      showToast('success', `Copied ${filteredSubscribers.length} subscriber email(s).`);
      setTimeout(() => setCopiedEmails(false), 2000);
    } catch {
      showToast('error', 'Could not copy subscriber emails.');
    }
  };

  const handleExportSubscribersCsv = () => {
    if (filteredSubscribers.length === 0) return;
    const escapeCsv = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      ['Email', 'Customer Name', 'Source', 'Subscribed Date'],
      ...filteredSubscribers.map((s) => [
        s.email,
        s.user?.name || '',
        s.source || 'footer',
        new Date(s.createdAt).toISOString().slice(0, 10),
      ]),
    ];
    const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `slaybyhumu-vip-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteSubscriber = async (sub: NewsletterSubscriber) => {
    setDeletingSubId(sub._id);
    try {
      const res = await fetch(`${API_URL}/admin/subscribers/${sub._id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast('error', data.message || 'Failed to remove subscriber');
        return;
      }
      setSubscribers((prev) => prev.filter((item) => item._id !== sub._id));
      showToast('success', `Removed ${sub.email} from VIP list.`);
    } catch {
      showToast('error', 'Network error while removing subscriber.');
    } finally {
      setDeletingSubId(null);
    }
  };

  const totalCustomers = users.filter((u) => u.role === 'user').length;
  const activeCustomers = users.filter((u) => u.role === 'user' && u.isActive).length;
  const disabledCustomers = users.filter((u) => u.role === 'user' && !u.isActive).length;

  return (
    <div className="space-y-8 pb-12 relative">
      {/* In-App Floating Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-6 right-6 z-[300] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold uppercase tracking-wider backdrop-blur-md ${
              notification.type === 'success'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-[#C5A059]/40'
                : 'bg-rose-950/95 text-rose-200 border-rose-800'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 size={16} className="text-[#C5A059] flex-shrink-0" />
            ) : (
              <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
            )}
            <span>{notification.message}</span>
            <button
              type="button"
              onClick={() => setNotification(null)}
              aria-label="Dismiss notification"
              className="ml-2 p-1 text-zinc-400 hover:text-white dark:hover:text-zinc-900 transition-colors"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Client Directory
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Review registered clientele, guest buyers, order histories, and account permissions.
          </p>
        </div>
        <button
          type="button"
          onClick={triggerRefresh}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
          Refresh Clients
        </button>
      </div>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="flex-shrink-0" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={triggerRefresh}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold active:scale-95 transition-all"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        <button
          type="button"
          onClick={() => setActiveTab('registered')}
          className={`text-left bg-white dark:bg-[#121212] border rounded-2xl p-4 md:p-6 shadow-sm transition-colors ${
            activeTab === 'registered'
              ? 'border-[#C5A059]/60'
              : 'border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Registered Clients
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {totalCustomers}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">With accounts</p>
        </button>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Active Accounts
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {activeCustomers}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">In good standing</p>
        </div>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Restricted
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {disabledCustomers}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Access suspended</p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('guests')}
          className={`text-left bg-white dark:bg-[#121212] border rounded-2xl p-4 md:p-6 shadow-sm transition-colors ${
            activeTab === 'guests'
              ? 'border-[#C5A059]/60'
              : 'border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Guest Buyers
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {guests.length}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Checked out without account</p>
        </button>
      </div>

      {/* Directory Tabs + Search */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('registered')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
                activeTab === 'registered'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm'
                  : 'bg-white dark:bg-[#121212] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40'
              }`}
            >
              <span>Registered</span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">{users.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guests')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
                activeTab === 'guests'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm'
                  : 'bg-white dark:bg-[#121212] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40'
              }`}
            >
              <span>Guest Buyers</span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">{guests.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subscribers')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-2 ${
                activeTab === 'subscribers'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm'
                  : 'bg-white dark:bg-[#121212] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40'
              }`}
            >
              <Mail size={13} />
              <span>VIP Subscribers</span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">{subscribers.length}</span>
            </button>
          </div>

          {activeTab === 'subscribers' && filteredSubscribers.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySubscriberEmails()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] transition-colors"
              >
                {copiedEmails ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                {copiedEmails ? 'Copied' : 'Copy Emails'}
              </button>
              <button
                type="button"
                onClick={handleExportSubscribersCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C5A059] hover:bg-[#b08d4b] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
              >
                <Download size={13} /> Export CSV ({filteredSubscribers.length})
              </button>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 flex items-center shadow-sm">
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
            <input
              type="text"
              placeholder={
                activeTab === 'registered'
                  ? 'Search registered clients by name, email, or telephone...'
                  : activeTab === 'guests'
                    ? 'Search guest buyers by name, email, or telephone...'
                    : 'Search VIP newsletter subscribers by email...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 transition-all text-zinc-800 dark:text-zinc-200 text-sm font-sans"
            />
          </div>
        </div>
      </div>

      {activeTab === 'registered' ? (
        <>
          {/* Registered Mobile Card Layout */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {loading ? (
              <>
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 shadow-sm animate-pulse space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800"></div>
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                        <div className="h-3 w-40 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                      </div>
                    </div>
                    <div className="h-12 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl"></div>
                  </div>
                ))}
              </>
            ) : filteredUsers.length === 0 ? (
              <div className="py-16 text-center text-zinc-500 text-sm">No customers match your query.</div>
            ) : (
              filteredUsers.map((user) => {
                const waUrl = customerWhatsappLink(
                  user.phone,
                  `Hi ${(user.name || '').split(' ')[0] || 'there'}, this is Slay by Humu.`,
                );
                return (
                  <div
                    key={user._id}
                    onClick={(e) => handleRowClick(e, `/admin/customers/${user._id}`)}
                    className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 shadow-sm relative overflow-hidden cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/[0.035] hover:border-zinc-300/80 dark:hover:border-zinc-700/80 active:scale-[0.99] transition-all duration-150 group"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#C5A059] opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                    />
                    <div className="flex items-center gap-3.5 mb-4">
                      <div className="w-11 h-11 rounded-full flex items-center justify-center font-serif font-bold text-[#C5A059] bg-zinc-900 dark:bg-zinc-800 border border-[#C5A059]/30 group-hover:border-[#C5A059]/70 transition-colors overflow-hidden flex-shrink-0">
                        {user.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.avatar}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (user.name || '?').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm truncate">
                          <Link
                            href={`/admin/customers/${user._id}`}
                            className="font-semibold text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors inline-flex items-center gap-1.5 max-w-full"
                          >
                            <span className="truncate">{user.name}</span>
                            {user.role === 'admin' && (
                              <span className="text-[9px] bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider flex-shrink-0">
                                Admin
                              </span>
                            )}
                            <ChevronRight
                              size={14}
                              className="text-zinc-400/70 group-hover:text-[#C5A059] group-hover:translate-x-0.5 transition-all duration-150 flex-shrink-0"
                            />
                          </Link>
                        </h3>
                        <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 py-3 border-y border-zinc-100 dark:border-zinc-800/60 mb-3.5">
                      <div>
                        <p className="text-[10px] text-zinc-400 uppercase font-semibold">Orders</p>
                        <p className="text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white mt-0.5">
                          {user.totalOrders || 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-400 uppercase font-semibold">Spent</p>
                        <p className="text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white mt-0.5">
                          ₵{Number(user.totalSpent || 0).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                          user.isActive !== false
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-zinc-100 text-zinc-500 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-500'
                        }`}
                      >
                        {user.isActive !== false ? 'Active' : 'Disabled'}
                      </span>
                      <div className="inline-flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white active:scale-95 transition-all"
                            title="Message on WhatsApp"
                            aria-label={`Message ${user.name} on WhatsApp`}
                          >
                            <MessageCircle size={15} />
                          </a>
                        )}
                        {user.role !== 'admin' && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleStatus(user._id);
                              }}
                              disabled={actionLoading === user._id}
                              className={`p-2 rounded-lg border active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                user.isActive !== false
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500 hover:border-amber-500 hover:text-white'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500 hover:border-emerald-500 hover:text-white'
                              }`}
                              title={user.isActive !== false ? 'Disable account' : 'Enable account'}
                              aria-label={user.isActive !== false ? `Disable ${user.name}` : `Enable ${user.name}`}
                            >
                              {user.isActive !== false ? <UserX size={15} /> : <UserCheck size={15} />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUserToDelete({ id: user._id, name: user.name });
                              }}
                              disabled={actionLoading === user._id}
                              className="p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500 hover:border-rose-500 hover:text-white active:scale-95 rounded-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Delete permanently"
                              aria-label={`Delete ${user.name}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Registered PC Table Layout */}
          <div className="hidden md:block bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
                  <tr>
                    <th className="px-6 py-4">Client</th>
                    <th className="px-6 py-4">Phone</th>
                    <th className="px-6 py-4">Orders</th>
                    <th className="px-6 py-4">Total Spent</th>
                    <th className="px-6 py-4">Joined</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                  {loading ? (
                    <>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <tr key={i} className="animate-pulse">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-800"></div>
                              <div className="space-y-1.5">
                                <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                                <div className="h-3 w-36 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4"><div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                          <td className="px-6 py-4"><div className="h-4 w-8 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                          <td className="px-6 py-4"><div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                          <td className="px-6 py-4"><div className="h-4 w-20 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                          <td className="px-6 py-4"><div className="h-6 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                          <td className="px-6 py-4 text-right"><div className="h-7 w-20 bg-zinc-200 dark:bg-zinc-800 rounded-lg ml-auto"></div></td>
                        </tr>
                      ))}
                    </>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-zinc-500 text-sm">
                        No customers found matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                      const waUrl = customerWhatsappLink(
                        user.phone,
                        `Hi ${(user.name || '').split(' ')[0] || 'there'}, this is Slay by Humu.`,
                      );
                      return (
                        <tr
                          key={user._id}
                          onClick={(e) => handleRowClick(e, `/admin/customers/${user._id}`)}
                          className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/[0.035] active:bg-zinc-100/80 dark:active:bg-white/[0.06] transition-colors duration-150 group"
                        >
                          <td className="relative px-6 py-4">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#C5A059] opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                            />
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full flex items-center justify-center font-serif font-bold text-sm text-[#C5A059] bg-zinc-900 dark:bg-zinc-800 border border-[#C5A059]/30 group-hover:border-[#C5A059]/70 transition-colors overflow-hidden flex-shrink-0">
                                {user.avatar ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={user.avatar}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  (user.name || '?').charAt(0).toUpperCase()
                                )}
                              </div>
                              <div>
                                <Link
                                  href={`/admin/customers/${user._id}`}
                                  className="font-semibold text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors inline-flex items-center gap-1.5"
                                >
                                  <span>{user.name}</span>
                                  {user.role === 'admin' && (
                                    <span className="text-[9px] bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30 px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider">
                                      Admin
                                    </span>
                                  )}
                                  <ChevronRight
                                    size={14}
                                    className="text-[#C5A059] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 flex-shrink-0"
                                  />
                                </Link>
                                <p className="text-xs text-zinc-500">{user.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                            {user.phone || '—'}
                          </td>
                          <td className="px-6 py-4 font-mono text-sm tabular-nums text-zinc-900 dark:text-white">
                            {user.totalOrders || 0}
                          </td>
                          <td className="px-6 py-4 font-mono font-medium text-sm tabular-nums text-zinc-900 dark:text-white">
                            ₵{Number(user.totalSpent || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                            {new Date(user.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize border ${
                                user.isActive !== false
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                  : 'bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-500'
                              }`}
                            >
                              {user.isActive !== false ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div
                              className="inline-flex items-center justify-end gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2 rounded-lg border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white active:scale-95 transition-all"
                                  title="Message on WhatsApp"
                                  aria-label={`Message ${user.name} on WhatsApp`}
                                >
                                  <MessageCircle size={15} />
                                </a>
                              )}
                              {user.role !== 'admin' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleStatus(user._id);
                                    }}
                                    disabled={actionLoading === user._id}
                                    className={`p-2 rounded-lg border active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                      user.isActive !== false
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500 hover:border-amber-500 hover:text-white'
                                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500 hover:border-emerald-500 hover:text-white'
                                    }`}
                                    title={user.isActive !== false ? 'Disable account' : 'Enable account'}
                                    aria-label={user.isActive !== false ? `Disable ${user.name}` : `Enable ${user.name}`}
                                  >
                                    {user.isActive !== false ? <UserX size={15} /> : <UserCheck size={15} />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setUserToDelete({ id: user._id, name: user.name });
                                    }}
                                    disabled={actionLoading === user._id}
                                    className="p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500 hover:border-rose-500 hover:text-white rounded-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Delete permanently"
                                    aria-label={`Delete ${user.name}`}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : activeTab === 'guests' ? (
        <>
          {/* Guest Buyers Mobile Cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {loading ? (
              <div className="py-12 text-center text-zinc-500 text-sm">Loading guest buyers...</div>
            ) : filteredGuests.length === 0 ? (
              <div className="py-16 text-center text-zinc-500 text-sm">No guest buyers match your query.</div>
            ) : (
              filteredGuests.map((guest) => {
                const ordersHref = `/admin/orders?search=${encodeURIComponent(guest.searchQuery)}`;
                const waUrl = customerWhatsappLink(
                  guest.phone,
                  `Hi ${(guest.name || '').split(' ')[0] || 'there'}, this is Slay by Humu.`,
                );
                return (
                  <div
                    key={guest.key}
                    onClick={(e) => handleRowClick(e, ordersHref)}
                    className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 shadow-sm cursor-pointer hover:border-[#C5A059]/40 transition-all space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-sm text-zinc-900 dark:text-white truncate">{guest.name}</h3>
                          <span className="text-[9px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0">
                            Guest
                          </span>
                        </div>
                        {guest.email && <p className="text-xs text-zinc-500 truncate mt-0.5">{guest.email}</p>}
                        {guest.phone && <p className="text-xs font-mono text-zinc-500 mt-0.5">{guest.phone}</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 py-3 border-y border-zinc-100 dark:border-zinc-800/60">
                      <div>
                        <p className="text-[10px] text-zinc-400 uppercase font-semibold">Orders</p>
                        <p className="text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white mt-0.5">
                          {guest.totalOrders}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-400 uppercase font-semibold">Paid Spend</p>
                        <p className="text-sm font-mono font-semibold tabular-nums text-zinc-900 dark:text-white mt-0.5">
                          ₵{Number(guest.totalSpent || 0).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                      <span className="text-[11px] text-zinc-400 tabular-nums">
                        Last order {new Date(guest.lastOrderAt).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-600 hover:text-white transition-all"
                            aria-label={`Message ${guest.name} on WhatsApp`}
                          >
                            <MessageCircle size={15} />
                          </a>
                        )}
                        <Link
                          href={ordersHref}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:text-[#C5A059] transition-colors"
                        >
                          <ShoppingBag size={13} /> Orders
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Guest Buyers PC Table */}
          <div className="hidden md:block bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
                  <tr>
                    <th className="px-6 py-4">Guest Buyer</th>
                    <th className="px-6 py-4">Phone</th>
                    <th className="px-6 py-4">Orders</th>
                    <th className="px-6 py-4">Total Spent</th>
                    <th className="px-6 py-4">Last Order</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 text-sm">
                        Loading guest buyers...
                      </td>
                    </tr>
                  ) : filteredGuests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 text-sm">
                        No guest buyers found matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredGuests.map((guest) => {
                      const ordersHref = `/admin/orders?search=${encodeURIComponent(guest.searchQuery)}`;
                      const waUrl = customerWhatsappLink(
                        guest.phone,
                        `Hi ${(guest.name || '').split(' ')[0] || 'there'}, this is Slay by Humu.`,
                      );
                      return (
                        <tr
                          key={guest.key}
                          onClick={(e) => handleRowClick(e, ordersHref)}
                          className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/[0.035] transition-colors group"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full flex items-center justify-center font-serif font-bold text-sm text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shrink-0">
                                {(guest.name || 'G').charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors">
                                    {guest.name}
                                  </span>
                                  <span className="text-[9px] bg-zinc-100 dark:bg-zinc-800 text-zinc-500 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                                    Guest
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-500">{guest.email || 'No email provided'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                            {guest.phone || '—'}
                          </td>
                          <td className="px-6 py-4 font-mono text-sm tabular-nums text-zinc-900 dark:text-white">
                            {guest.totalOrders}
                          </td>
                          <td className="px-6 py-4 font-mono font-medium text-sm tabular-nums text-zinc-900 dark:text-white">
                            ₵{Number(guest.totalSpent || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                            {new Date(guest.lastOrderAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2 rounded-lg border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white active:scale-95 transition-all"
                                  title="Message on WhatsApp"
                                  aria-label={`Message ${guest.name} on WhatsApp`}
                                >
                                  <MessageCircle size={15} />
                                </a>
                              )}
                              <Link
                                href={ordersHref}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:text-[#C5A059] transition-colors"
                              >
                                <ShoppingBag size={13} /> View Orders
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-zinc-500 text-sm">Loading VIP subscribers...</div>
          ) : filteredSubscribers.length === 0 ? (
            <div className="p-14 text-center">
              <Mail className="mx-auto mb-3 text-zinc-300 dark:text-zinc-700" size={32} />
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                {subscribers.length === 0 ? 'No VIP newsletter subscribers yet' : 'No subscribers match your search'}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Shoppers who subscribe via the storefront footer will appear here for easy CSV export.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
                  <tr>
                    <th className="px-6 py-4">Subscriber Email</th>
                    <th className="px-6 py-4">Account</th>
                    <th className="px-6 py-4">Source</th>
                    <th className="px-6 py-4">Subscribed</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                  {filteredSubscribers.map((sub) => (
                    <tr key={sub._id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors">
                      <td className="px-6 py-4 font-medium text-zinc-900 dark:text-white">{sub.email}</td>
                      <td className="px-6 py-4 text-xs text-zinc-500">
                        {sub.user ? (
                          <Link
                            href={`/admin/customers/${sub.user._id}`}
                            className="font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#C5A059] transition-colors"
                          >
                            {sub.user.name}
                          </Link>
                        ) : (
                          <span>Visitor</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                          {sub.source || 'footer'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-zinc-500 tabular-nums">
                        {new Date(sub.createdAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          disabled={deletingSubId === sub._id}
                          onClick={() => void handleDeleteSubscriber(sub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white text-xs font-semibold transition-colors disabled:opacity-50"
                          aria-label={`Remove ${sub.email}`}
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Client Deletion Confirmation Dialog */}
      <AnimatePresence>
        {userToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isDeletingUser && setUserToDelete(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
                <Trash2 size={22} />
              </div>
              <div className="text-center mb-6">
                <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">Delete Client Account?</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                  Are you sure you want to permanently erase the client account for{' '}
                  <span className="font-semibold text-zinc-900 dark:text-white">&ldquo;{userToDelete.name}&rdquo;</span>?
                </p>
                <p className="text-rose-600 dark:text-rose-400 text-[11px] font-semibold mt-2.5">
                  ⚠️ This will permanently remove their access and client credentials.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDeleteConfirmed(userToDelete.id, userToDelete.name)}
                  disabled={isDeletingUser}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {isDeletingUser ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      Deleting Client...
                    </>
                  ) : (
                    'Yes, Delete Client'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setUserToDelete(null)}
                  disabled={isDeletingUser}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  No, Keep Client
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AdminCustomersPage() {
  return (
    <Suspense fallback={null}>
      <AdminCustomersContent />
    </Suspense>
  );
}
