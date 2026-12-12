'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { API_URL } from '@/src/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  MapPin,
  ShoppingBag,
  DollarSign,
  UserX,
  UserCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  KeyRound,
  Copy,
  Check,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import { hasSession, setCachedUser } from '@/src/lib/session';
import { customerWhatsappLink } from '@/src/lib/contact';

interface CustomerOrder {
  _id: string;
  orderNumber?: string;
  createdAt: string;
  items?: unknown[];
  status: string;
  paymentStatus?: string;
  totalAmount: number;
}

interface CustomerAddress {
  _id: string;
  name?: string;
  street?: string;
  city?: string;
  region?: string;
  phone?: string;
  isDefault?: boolean;
}

interface UserProfile {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  isActive: boolean;
  avatar?: string;
  createdAt: string;
  totalOrders: number;
  totalSpent: number;
  paidOrders?: number;
  orders: CustomerOrder[];
  addresses: CustomerAddress[];
}

export default function CustomerProfilePage() {
  const { id } = useParams();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // System popup state (no browser confirm/alert)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  // Shown once after a reset, then forgotten when the dialog closes
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState<'password' | 'message' | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    let active = true;

    const loadUser = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }
        const res = await fetch(`${API_URL}/users/${id}`, { cache: 'no-store' });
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
          return;
        }

        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && data) {
          setUser(data);
          setErrorMessage(null);
        } else if (res.status === 404) {
          setUser(null);
          setErrorMessage(null);
        } else {
          setErrorMessage(data?.message || 'Failed to load customer account.');
        }
      } catch (error) {
        if (!active) return;
        console.error('Error loading customer:', error);
        setErrorMessage('Network error while connecting to server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadUser();
    return () => {
      active = false;
    };
  }, [id, refreshKey]);

  const handleToggleStatus = async () => {
    if (!user) return;
    setActionLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/${user._id}/status`, {
        method: 'PUT',
      });
      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setUser({ ...user, isActive: data.isActive });
        showToast('success', `Status updated to ${data.isActive ? 'Active' : 'Disabled'}.`);
      } else {
        showToast('error', 'Failed to update client status');
      }
    } catch (error) {
      console.error(error);
      showToast('error', 'Network error while updating status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!user) return;
    setActionLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/${user._id}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }
      if (res.ok) {
        setShowDeleteConfirm(false);
        router.push('/admin/customers');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast('error', data.message || 'Failed to delete client');
      }
    } catch (error) {
      console.error(error);
      showToast('error', 'Network error while deleting client');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetConfirmed = async () => {
    if (!user) return;
    setActionLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/${user._id}/password-reset`, { method: 'POST' });
      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.temporaryPassword) {
        setTempPassword(data.temporaryPassword);
      } else {
        setShowResetConfirm(false);
        showToast('error', data.message || 'Failed to reset password');
      }
    } catch (error) {
      console.error(error);
      setShowResetConfirm(false);
      showToast('error', 'Network error while resetting password');
    } finally {
      setActionLoading(false);
    }
  };

  const closeResetDialog = () => {
    setShowResetConfirm(false);
    setTempPassword(null);
    setCopied(null);
  };

  const resetMessage = (password: string) =>
    `Hi ${user?.name.split(' ')[0] || 'there'}, we've reset your Slay by Humu password.\n\n` +
    `Sign in with your email (${user?.email}) and this temporary password: ${password}\n\n` +
    `You'll be asked to choose your own password straight after signing in.`;

  const copy = async (what: 'password' | 'message') => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(what === 'password' ? tempPassword : resetMessage(tempPassword));
      setCopied(what);
      setTimeout(() => setCopied((prev) => (prev === what ? null : prev)), 2000);
    } catch {
      showToast('error', 'Could not copy. Select the password and copy it by hand.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-4 w-36 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-8 space-y-6">
          <div className="flex gap-6 items-center">
            <div className="w-20 h-20 rounded-2xl bg-zinc-200 dark:bg-zinc-800"></div>
            <div className="space-y-2 flex-1">
              <div className="h-6 w-48 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
              <div className="h-4 w-64 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-4 pt-6 border-t border-zinc-100 dark:border-zinc-800/60">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="space-y-6">
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-2 text-zinc-500 hover:text-[#C5A059] text-xs font-semibold uppercase tracking-wider"
        >
          <ArrowLeft size={14} /> Back to Client Directory
        </Link>
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="shrink-0" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setErrorMessage(null);
              setRefreshKey((k) => k + 1);
            }}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <div className="text-center py-20 text-zinc-500 text-sm">Customer account not found.</div>;
  }

  const statusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'delivered' || s === 'picked_up') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    if (s === 'shipped') return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20';
    if (s === 'cancelled') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    return 'bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30';
  };

  const paymentBadge = (ps?: string) => {
    const s = (ps || 'unpaid').toLowerCase();
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    if (s === 'refunded') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    return 'bg-zinc-100 text-zinc-500 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700';
  };

  const bestPhone = user.phone || user.addresses?.find((a) => a.phone)?.phone || '';
  const waUrl = customerWhatsappLink(
    bestPhone,
    `Hi ${user.name.split(' ')[0] || 'there'}, this is Slay by Humu.`,
  );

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

      {/* Back Button */}
      <Link
        href="/admin/customers"
        className="inline-flex items-center gap-2 text-zinc-500 hover:text-[#C5A059] active:scale-95 transition-all text-xs font-semibold uppercase tracking-wider"
      >
        <ArrowLeft size={14} /> Back to Client Directory
      </Link>

      {/* Profile Header */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start gap-6">
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center font-serif text-3xl font-bold text-[#C5A059] bg-zinc-900 dark:bg-zinc-800 border-2 border-[#C5A059]/30 overflow-hidden flex-shrink-0 shadow-sm">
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
              user.name.charAt(0).toUpperCase()
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-2xl font-bold text-zinc-900 dark:text-white">{user.name}</h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  user.isActive
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-500'
                }`}
              >
                {user.isActive ? 'Active' : 'Disabled'}
              </span>
              {user.role === 'admin' && (
                <span className="bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30 text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  Admin
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Mail size={13} className="text-[#C5A059]" /> {user.email}
              </span>
              {bestPhone && (
                <span className="flex items-center gap-1.5 font-mono tabular-nums">
                  <Phone size={13} className="text-[#C5A059]" /> {bestPhone}
                </span>
              )}
              <span className="flex items-center gap-1.5 tabular-nums">
                <Calendar size={13} className="text-[#C5A059]" /> Member since {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 flex-shrink-0 self-start">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 transition-all shadow-sm"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            )}
            {user.role !== 'admin' && (
              <>
                <button
                  type="button"
                  onClick={handleToggleStatus}
                  disabled={actionLoading}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all border active:scale-95 ${
                    user.isActive
                      ? 'border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-500/20 dark:text-amber-400 dark:hover:bg-amber-500/10'
                      : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/20 dark:text-emerald-400 dark:hover:bg-emerald-500/10'
                  }`}
                >
                  {user.isActive ? (
                    <>
                      <UserX size={14} /> Suspend
                    </>
                  ) : (
                    <>
                      <UserCheck size={14} /> Reinstate
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[#C5A059]/40 text-[#A8853F] hover:bg-[#C5A059]/10 dark:text-[#C5A059] active:scale-95 transition-all"
                >
                  <KeyRound size={14} /> Reset Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10 active:scale-95 transition-all"
                >
                  <Trash2 size={14} /> Delete
                </button>
              </>
            )}
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800/60 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total Orders', value: user.totalOrders, icon: ShoppingBag, isCurrency: false },
            { label: 'Total Expenditure', value: `₵${Number(user.totalSpent || 0).toLocaleString()}`, icon: DollarSign, isCurrency: true },
            { label: 'Saved Addresses', value: user.addresses?.length || 0, icon: MapPin, isCurrency: false },
            {
              label: 'Avg. Transaction',
              value: (user.paidOrders ?? 0) > 0 ? `₵${Math.round(user.totalSpent / (user.paidOrders as number)).toLocaleString()}` : '₵0',
              icon: DollarSign,
              isCurrency: true,
            },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <div key={i} className="flex items-center gap-3">
                <div className="p-2.5 bg-[#C5A059]/10 text-[#C5A059] rounded-xl flex-shrink-0">
                  <Icon size={16} />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                  <p className={`text-base md:text-lg font-bold text-zinc-900 dark:text-white tabular-nums ${stat.isCurrency ? 'font-mono' : 'font-serif'}`}>
                    {stat.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Two Column: Order History + Addresses */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Order History */}
        <div className="lg:col-span-2 bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="p-6 border-b border-zinc-100 dark:border-zinc-800/60">
            <h2 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Order History</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Purchases initiated by this client — click any order to inspect</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
                <tr>
                  <th className="px-6 py-3.5">Order ID</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Items</th>
                  <th className="px-6 py-3.5">Payment</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {!user.orders || user.orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-zinc-500 text-sm">
                      No order history recorded for this client.
                    </td>
                  </tr>
                ) : (
                  user.orders.map((order) => (
                    <tr
                      key={order._id}
                      onClick={() => router.push(`/admin/orders?order=${encodeURIComponent(order._id)}`)}
                      className="cursor-pointer hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors group"
                    >
                      <td className="px-6 py-3.5 font-mono font-medium text-xs text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors tabular-nums">
                        <Link
                          href={`/admin/orders?order=${encodeURIComponent(order._id)}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {order.orderNumber || `#${order._id.substring(0, 8)}`}
                        </Link>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-zinc-500 tabular-nums">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-zinc-500">
                        {order.items?.length || 0} item{order.items?.length === 1 ? '' : 's'}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${paymentBadge(order.paymentStatus)}`}>
                          {order.paymentStatus || 'unpaid'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize border ${statusBadge(order.status)}`}>
                          {(order.status || '').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono font-semibold text-zinc-900 dark:text-white tabular-nums text-sm">
                        ₵{Number(order.totalAmount || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Saved Addresses */}
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-zinc-100 dark:border-zinc-800/60">
            <h2 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Shipping Profiles</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Recorded delivery locations</p>
          </div>
          <div className="p-6 space-y-3.5">
            {!user.addresses || user.addresses.length === 0 ? (
              <p className="text-zinc-500 text-xs text-center py-6">No saved addresses on file.</p>
            ) : (
              user.addresses.map((addr) => (
                <div key={addr._id} className="p-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl border border-zinc-100 dark:border-zinc-800/60">
                  <div className="flex items-start gap-3">
                    <MapPin size={15} className="text-[#C5A059] mt-0.5 flex-shrink-0" />
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900 dark:text-white">{addr.name}</p>
                      <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                        {addr.street}, {addr.city}
                      </p>
                      <p className="text-zinc-500">{addr.region}</p>
                      {addr.phone && <p className="text-zinc-500 font-mono tabular-nums mt-1">📞 {addr.phone}</p>}
                      {addr.isDefault && (
                        <span className="mt-2 inline-block bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                          Primary
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Client Deletion Confirmation Dialog */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !actionLoading && setShowDeleteConfirm(false)}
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
                  <span className="font-semibold text-zinc-900 dark:text-white">&ldquo;{user.name}&rdquo;</span>?
                </p>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed mt-2">
                  Their saved addresses, cart, wishlist, notifications, reviews and photos are deleted too. Their orders are kept for your records.
                </p>
                <p className="text-rose-600 dark:text-rose-400 text-[11px] font-semibold mt-2.5">
                  ⚠️ This action cannot be reversed.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleDeleteConfirmed}
                  disabled={actionLoading}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {actionLoading ? (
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
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={actionLoading}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  No, Keep Client
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Password Reset Dialog */}
      <AnimatePresence>
        {showResetConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !actionLoading && !tempPassword && closeResetDialog()}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-dialog-title"
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-[#C5A059]/10 flex items-center justify-center mb-4 mx-auto text-[#C5A059]">
                <KeyRound size={22} />
              </div>

              {!tempPassword ? (
                <>
                  <div className="text-center mb-6">
                    <h3 id="reset-dialog-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                      Reset Password?
                    </h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                      This sets a temporary password for <span className="font-semibold text-zinc-900 dark:text-white">&ldquo;{user.name}&rdquo;</span>.
                      Their current password stops working straight away.
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed mt-2">
                      Only do this when the customer has asked you to, and you&apos;re sure it&apos;s them.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={handleResetConfirmed}
                      disabled={actionLoading}
                      className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 dark:bg-[#C5A059] dark:hover:bg-[#b8924d] dark:text-zinc-900 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                    >
                      {actionLoading ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                          Resetting...
                        </>
                      ) : (
                        'Yes, Reset Password'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={closeResetDialog}
                      disabled={actionLoading}
                      className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center mb-5">
                    <h3 id="reset-dialog-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                      Temporary Password
                    </h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                      Send this to {user.name.split(' ')[0]} privately, for example on WhatsApp.
                    </p>
                  </div>
                  <div className="mb-3 py-4 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center font-mono text-2xl font-semibold tracking-wider text-zinc-900 dark:text-white select-all">
                    {tempPassword}
                  </div>
                  <p className="text-amber-600 dark:text-amber-400 text-[11px] font-semibold text-center mb-5">
                    It won&apos;t be shown again once you close this.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 mb-2.5">
                    <button
                      type="button"
                      onClick={() => copy('password')}
                      className="py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                    >
                      {copied === 'password' ? (
                        <>
                          <Check size={14} /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Password
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copy('message')}
                      className="py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                    >
                      {copied === 'message' ? (
                        <>
                          <Check size={14} /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} /> Message
                        </>
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={closeResetDialog}
                    className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 dark:bg-[#C5A059] dark:hover:bg-[#b8924d] dark:text-zinc-900 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
                  >
                    Done
                  </button>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
