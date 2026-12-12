'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Tag,
  Plus,
  Search,
  Copy,
  Check,
  Edit2,
  Trash2,
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Power,
  TicketPercent,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import {
  formatCouponBenefit,
  isValidCouponCode,
  normalizeCouponCode,
  type CouponType,
} from '@/src/lib/coupons';

interface AdminCoupon {
  _id: string;
  code: string;
  type: CouponType;
  value: number;
  description: string;
  minOrderAmount: number;
  maxDiscount?: number | null;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  paidOrders?: number;
  paidRevenue?: number;
  totalDiscountGiven?: number;
  createdAt: string;
}

type StatusFilter = 'all' | 'active' | 'paused' | 'ended';

interface CouponFormState {
  code: string;
  type: CouponType;
  value: string;
  description: string;
  minOrderAmount: string;
  maxDiscount: string;
  maxUses: string;
  expiresAt: string;
  isActive: boolean;
}

const EMPTY_FORM: CouponFormState = {
  code: '',
  type: 'percentage',
  value: '10',
  description: '',
  minOrderAmount: '',
  maxDiscount: '',
  maxUses: '',
  expiresAt: '',
  isActive: true,
};

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function getCouponState(coupon: AdminCoupon, nowMs: number): 'active' | 'paused' | 'expired' | 'maxed' {
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= nowMs) return 'expired';
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) return 'maxed';
  return coupon.isActive ? 'active' : 'paused';
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<AdminCoupon | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  // Delete modal state
  const [couponToDelete, setCouponToDelete] = useState<AdminCoupon | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Toast notification
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/admin/coupons`, { cache: 'no-store' });
        if (!active) return;
        const data = await res.json().catch(() => null);
        if (!active) return;
        if (res.ok && Array.isArray(data)) {
          setCoupons(data);
          setNowMs(Date.now());
          setErrorMessage(null);
        } else {
          setErrorMessage(data?.message || 'Failed to load promo codes');
        }
      } catch {
        if (active) setErrorMessage('Network error while loading promo codes');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modalOpen && !submitting) setModalOpen(false);
      else if (couponToDelete && !deleting) setCouponToDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, submitting, couponToDelete, deleting]);

  const triggerRefresh = () => {
    setLoading(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (coupon: AdminCoupon) => {
    setEditingCoupon(coupon);
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: coupon.type === 'free_delivery' ? '0' : String(coupon.value),
      description: coupon.description || '',
      minOrderAmount: coupon.minOrderAmount > 0 ? String(coupon.minOrderAmount) : '',
      maxDiscount: coupon.maxDiscount != null ? String(coupon.maxDiscount) : '',
      maxUses: coupon.maxUses != null ? String(coupon.maxUses) : '',
      expiresAt: toDateInputValue(coupon.expiresAt),
      isActive: coupon.isActive,
    });
    setModalOpen(true);
  };

  const handleCopyCode = async (coupon: AdminCoupon) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon._id);
      setTimeout(() => setCopiedId((prev) => (prev === coupon._id ? null : prev)), 1800);
    } catch {
      showToast('error', 'Could not copy promo code');
    }
  };

  const handleToggleActive = async (coupon: AdminCoupon) => {
    setTogglingId(coupon._id);
    try {
      const nextActive = !coupon.isActive;
      const res = await fetch(`${API_URL}/admin/coupons/${coupon._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', data.message || 'Failed to update promo code');
        return;
      }
      setCoupons((prev) =>
        prev.map((c) => (c._id === coupon._id ? { ...c, isActive: Boolean(data.isActive) } : c)),
      );
      showToast(
        'success',
        nextActive ? `${coupon.code} is now active` : `${coupon.code} has been paused`,
      );
    } catch {
      showToast('error', 'Network error while updating promo code');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeCouponCode(form.code);
    if (!code || !isValidCouponCode(code)) {
      showToast('error', 'Code must be 3–32 characters (letters, numbers, - or _)');
      return;
    }
    if (form.type === 'percentage') {
      const val = Number(form.value);
      if (!Number.isFinite(val) || val < 1 || val > 95) {
        showToast('error', 'Percentage discount must be between 1% and 95%');
        return;
      }
    } else if (form.type === 'fixed') {
      const val = Number(form.value);
      if (!Number.isFinite(val) || val <= 0) {
        showToast('error', 'Fixed discount amount must be greater than 0');
        return;
      }
    }

    const expiresAtIso = form.expiresAt ? `${form.expiresAt}T23:59:59.999Z` : null;

    const payload = {
      code,
      type: form.type,
      value: form.type === 'free_delivery' ? 0 : Number(form.value),
      description: form.description.trim(),
      minOrderAmount: form.minOrderAmount.trim() ? Number(form.minOrderAmount) : 0,
      maxDiscount:
        form.type === 'percentage' && form.maxDiscount.trim() ? Number(form.maxDiscount) : null,
      maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
      expiresAt: expiresAtIso,
      isActive: form.isActive,
    };

    setSubmitting(true);
    try {
      const url = editingCoupon
        ? `${API_URL}/admin/coupons/${editingCoupon._id}`
        : `${API_URL}/admin/coupons`;
      const method = editingCoupon ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', data.message || 'Failed to save promo code');
        return;
      }

      if (editingCoupon) {
        setCoupons((prev) =>
          prev.map((c) => (c._id === editingCoupon._id ? { ...c, ...data } : c)),
        );
        showToast('success', `Updated promo code ${data.code}`);
      } else {
        setCoupons((prev) => [data, ...prev]);
        showToast('success', `Created promo code ${data.code}`);
      }
      setNowMs(Date.now());
      setModalOpen(false);
    } catch {
      showToast('error', 'Network error while saving promo code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!couponToDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/admin/coupons/${couponToDelete._id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', data.message || 'Failed to delete promo code');
        return;
      }
      setCoupons((prev) => prev.filter((c) => c._id !== couponToDelete._id));
      showToast('success', `Deleted promo code ${couponToDelete.code}`);
      setCouponToDelete(null);
    } catch {
      showToast('error', 'Network error while deleting promo code');
    } finally {
      setDeleting(false);
    }
  };

  const stats = useMemo(() => {
    let activeCount = 0;
    let endedOrPaused = 0;
    let totalRedemptions = 0;
    let totalPaidRevenue = 0;
    for (const c of coupons) {
      const st = getCouponState(c, nowMs);
      if (st === 'active') activeCount++;
      else endedOrPaused++;
      totalRedemptions += c.usedCount || 0;
      totalPaidRevenue += c.paidRevenue || 0;
    }
    return { activeCount, endedOrPaused, totalRedemptions, totalPaidRevenue };
  }, [coupons, nowMs]);

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      const state = getCouponState(c, nowMs);
      if (statusFilter === 'active' && state !== 'active') return false;
      if (statusFilter === 'paused' && state !== 'paused') return false;
      if (statusFilter === 'ended' && state !== 'expired' && state !== 'maxed') return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [coupons, search, statusFilter, nowMs]);

  const statusBadge = (state: ReturnType<typeof getCouponState>) => {
    switch (state) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            Active
          </span>
        );
      case 'paused':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
            Paused
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/20">
            Expired
          </span>
        );
      case 'maxed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            Limit Reached
          </span>
        );
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white text-sm transition-all';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5';

  return (
    <div className="space-y-8 pb-12 relative">
      {/* Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-6 right-6 z-[300] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold uppercase tracking-wider backdrop-blur-md ${
              toast.type === 'success'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-[#C5A059]/40'
                : 'bg-rose-950/95 text-rose-200 border-rose-800'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 size={16} className="text-[#C5A059] shrink-0" />
            ) : (
              <AlertCircle size={16} className="text-rose-400 shrink-0" />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 p-1 text-zinc-400 hover:text-white dark:hover:text-zinc-900"
              aria-label="Dismiss notification"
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
            Promo Codes &amp; Coupons
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Create discount codes, free-delivery promos, and influencer codes — and track the paid revenue each code drives.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={triggerRefresh}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] transition-all shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all shadow-sm"
          >
            <Plus size={15} /> Create Promo Code
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={18} className="shrink-0" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={triggerRefresh}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">Active Codes</p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums mt-1">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Live at checkout</p>
        </div>
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">Total Uses</p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums mt-1">
            {stats.totalRedemptions}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Orders with a code</p>
        </div>
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">Paid Promo Revenue</p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-[#C5A059] tabular-nums mt-1">
            ₵{stats.totalPaidRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Confirmed paid sales</p>
        </div>
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-5 shadow-sm">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500">Paused / Ended</p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums mt-1">
            {stats.endedOrPaused}
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">Inactive or expired</p>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
          <input
            type="text"
            placeholder="Search by code (e.g. SLAY10) or influencer / campaign note..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-800 dark:text-zinc-200 text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'paused', label: 'Paused' },
              { id: 'ended', label: 'Expired / Maxed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-950'
                  : 'bg-zinc-50 dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coupons List */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
            <Loader2 size={24} className="animate-spin text-[#C5A059]" />
            <p className="text-xs uppercase tracking-widest font-medium">Loading promo codes…</p>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="p-14 text-center">
            <Tag className="mx-auto mb-3 text-zinc-300 dark:text-zinc-700" size={32} />
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {coupons.length === 0 ? 'No promo codes yet' : 'No promo codes match your filter'}
            </p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              {coupons.length === 0
                ? 'Create your first code like SLAY10 or FREESHIP and advertise it in your Storefront Announcement Bar.'
                : 'Try clearing your search or choosing another status filter.'}
            </p>
            {coupons.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider"
              >
                <Plus size={14} /> Create First Promo Code
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
                  <tr>
                    <th className="px-6 py-4">Code &amp; Note</th>
                    <th className="px-6 py-4">Offer</th>
                    <th className="px-6 py-4">Usage</th>
                    <th className="px-6 py-4">Paid Sales</th>
                    <th className="px-6 py-4">Status / Expiry</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                  {filteredCoupons.map((coupon) => {
                    const state = getCouponState(coupon, nowMs);
                    return (
                      <tr
                        key={coupon._id}
                        className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm tracking-wider text-zinc-900 dark:text-white bg-zinc-100 dark:bg-zinc-800/90 px-2.5 py-1 rounded-lg border border-zinc-200/80 dark:border-zinc-700/80">
                              {coupon.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(coupon)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-[#C5A059] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                              title="Copy code"
                              aria-label={`Copy ${coupon.code}`}
                            >
                              {copiedId === coupon._id ? (
                                <Check size={14} className="text-emerald-500" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          </div>
                          {coupon.description && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-[240px] truncate">
                              {coupon.description}
                            </p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-semibold text-zinc-900 dark:text-white">
                            {formatCouponBenefit({
                              type: coupon.type,
                              value: coupon.value,
                              maxDiscount: coupon.maxDiscount,
                            })}
                          </p>
                          {coupon.minOrderAmount > 0 && (
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              Min spend: ₵{coupon.minOrderAmount.toFixed(2)}
                            </p>
                          )}
                        </td>
                        <td className="px-6 py-4 font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300">
                          {coupon.usedCount} / {coupon.maxUses ?? '∞'}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-mono font-semibold text-sm text-zinc-900 dark:text-white tabular-nums">
                            ₵{(coupon.paidRevenue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </p>
                          <p className="text-[11px] text-zinc-500 tabular-nums">
                            {coupon.paidOrders ?? 0} paid {(coupon.paidOrders ?? 0) === 1 ? 'order' : 'orders'}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <div>{statusBadge(state)}</div>
                          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                            {coupon.expiresAt
                              ? `Ends ${new Date(coupon.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
                              : 'No expiry'}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingId === coupon._id}
                              onClick={() => void handleToggleActive(coupon)}
                              className={`p-2 rounded-xl border transition-colors disabled:opacity-50 ${
                                coupon.isActive
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 hover:text-[#C5A059]'
                              }`}
                              title={coupon.isActive ? 'Pause promo code' : 'Activate promo code'}
                              aria-label={coupon.isActive ? `Pause ${coupon.code}` : `Activate ${coupon.code}`}
                            >
                              <Power size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(coupon)}
                              className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] transition-colors"
                              title="Edit promo code"
                              aria-label={`Edit ${coupon.code}`}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setCouponToDelete(coupon)}
                              className="p-2 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors"
                              title="Delete promo code"
                              aria-label={`Delete ${coupon.code}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {filteredCoupons.map((coupon) => {
                const state = getCouponState(coupon, nowMs);
                return (
                  <div key={coupon._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm tracking-wider text-zinc-900 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg">
                            {coupon.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(coupon)}
                            className="p-1 text-zinc-400 hover:text-[#C5A059]"
                            aria-label={`Copy ${coupon.code}`}
                          >
                            {copiedId === coupon._id ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                          </button>
                        </div>
                        {coupon.description && (
                          <p className="text-xs text-zinc-500 mt-1">{coupon.description}</p>
                        )}
                      </div>
                      {statusBadge(state)}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-zinc-50/80 dark:bg-zinc-900/60 p-3 rounded-xl">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-zinc-400">Offer</p>
                        <p className="font-semibold text-zinc-900 dark:text-white mt-0.5">
                          {formatCouponBenefit({
                            type: coupon.type,
                            value: coupon.value,
                            maxDiscount: coupon.maxDiscount,
                          })}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-zinc-400">Paid Sales</p>
                        <p className="font-mono font-semibold text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                          ₵{(coupon.paidRevenue ?? 0).toFixed(2)} ({coupon.paidOrders ?? 0})
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-zinc-400">Redemptions</p>
                        <p className="font-mono text-zinc-700 dark:text-zinc-300 mt-0.5">
                          {coupon.usedCount} / {coupon.maxUses ?? '∞'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-zinc-400">Expiry</p>
                        <p className="text-zinc-700 dark:text-zinc-300 mt-0.5">
                          {coupon.expiresAt
                            ? new Date(coupon.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                            : 'No expiry'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={togglingId === coupon._id}
                        onClick={() => void handleToggleActive(coupon)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                      >
                        {coupon.isActive ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(coupon)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setCouponToDelete(coupon)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !submitting && setModalOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="coupon-modal-title"
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#121212] rounded-2xl p-6 sm:p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800"
            >
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#C5A059]/15 text-[#C5A059] flex items-center justify-center">
                    <TicketPercent size={18} strokeWidth={1.75} />
                  </div>
                  <h2 id="coupon-modal-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white">
                    {editingCoupon ? `Edit ${editingCoupon.code}` : 'New Promo Code'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => !submitting && setModalOpen(false)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Close dialog"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="coupon-code" className={labelClass}>
                    Promo Code
                  </label>
                  <input
                    id="coupon-code"
                    type="text"
                    required
                    maxLength={32}
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. SLAY10, WELCOME50, AMA15"
                    className={inputClass + ' font-mono uppercase tracking-wider'}
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    3–32 characters. Letters, numbers, hyphens, or underscores only.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="coupon-type" className={labelClass}>
                      Discount Type
                    </label>
                    <select
                      id="coupon-type"
                      value={form.type}
                      onChange={(e) => {
                        const nextType = e.target.value as CouponType;
                        setForm((f) => ({
                          ...f,
                          type: nextType,
                          value: nextType === 'free_delivery' ? '0' : f.value === '0' ? '10' : f.value,
                        }));
                      }}
                      className={inputClass}
                    >
                      <option value="percentage">Percentage Off (%)</option>
                      <option value="fixed">Fixed Amount Off (₵)</option>
                      <option value="free_delivery">Free Delivery</option>
                    </select>
                  </div>

                  {form.type !== 'free_delivery' && (
                    <div>
                      <label htmlFor="coupon-value" className={labelClass}>
                        {form.type === 'percentage' ? 'Discount (%)' : 'Discount Amount (₵)'}
                      </label>
                      <input
                        id="coupon-value"
                        type="number"
                        step="0.01"
                        min={form.type === 'percentage' ? 1 : 0.5}
                        max={form.type === 'percentage' ? 95 : 100000}
                        required
                        value={form.value}
                        onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                        placeholder={form.type === 'percentage' ? '10' : '50'}
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="coupon-min" className={labelClass}>
                      Min Order Subtotal (₵) <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                    </label>
                    <input
                      id="coupon-min"
                      type="number"
                      min={0}
                      step="1"
                      value={form.minOrderAmount}
                      onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: e.target.value }))}
                      placeholder="0 (no minimum)"
                      className={inputClass + ' font-mono'}
                    />
                  </div>

                  {form.type === 'percentage' ? (
                    <div>
                      <label htmlFor="coupon-cap" className={labelClass}>
                        Max Discount Cap (₵) <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                      </label>
                      <input
                        id="coupon-cap"
                        type="number"
                        min={1}
                        step="1"
                        value={form.maxDiscount}
                        onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                        placeholder="No cap"
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="coupon-max-uses" className={labelClass}>
                        Max Total Uses <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                      </label>
                      <input
                        id="coupon-max-uses"
                        type="number"
                        min={1}
                        step="1"
                        value={form.maxUses}
                        onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                        placeholder="Unlimited"
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {form.type === 'percentage' && (
                    <div>
                      <label htmlFor="coupon-max-uses-pct" className={labelClass}>
                        Max Total Uses <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                      </label>
                      <input
                        id="coupon-max-uses-pct"
                        type="number"
                        min={1}
                        step="1"
                        value={form.maxUses}
                        onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                        placeholder="Unlimited"
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                  )}
                  <div className={form.type === 'percentage' ? '' : 'sm:col-span-2'}>
                    <label htmlFor="coupon-expiry" className={labelClass}>
                      Expiry Date <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                    </label>
                    <input
                      id="coupon-expiry"
                      type="date"
                      value={form.expiresAt}
                      onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="coupon-note" className={labelClass}>
                    Influencer / Campaign Note <span className="font-normal text-zinc-400 normal-case">(optional)</span>
                  </label>
                  <input
                    id="coupon-note"
                    type="text"
                    maxLength={200}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="e.g. Influencer: Ama K — December Holiday Promo"
                    className={inputClass}
                  />
                </div>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50/80 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/60 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">Active at Checkout</p>
                    <p className="text-xs text-zinc-500">Turn off to save as a draft or pause this code.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="w-5 h-5 accent-[#C5A059] rounded cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    disabled={submitting}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
                  >
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
                    {submitting ? 'Saving...' : editingCoupon ? 'Save Changes' : 'Create Code'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {couponToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deleting && setCouponToDelete(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 text-center"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
                <Trash2 size={22} />
              </div>
              <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                Delete {couponToDelete.code}?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mb-6">
                Shoppers will no longer be able to apply this code at checkout. Any past orders that used it will keep their recorded discount.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDeleteConfirmed()}
                  disabled={deleting}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-xs uppercase tracking-wider disabled:opacity-60"
                >
                  {deleting ? 'Deleting...' : 'Yes, Delete Promo Code'}
                </button>
                <button
                  type="button"
                  onClick={() => setCouponToDelete(null)}
                  disabled={deleting}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
