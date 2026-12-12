'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { API_URL } from '@/src/lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  X,
  Package,
  MapPin,
  CreditCard,
  User,
  Calendar,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Eye,
  Ban,
  CheckCircle2,
  Download,
  Printer,
  MessageCircle,
  Copy,
  Check,
  Truck,
  StickyNote,
  RotateCcw,
  Save,
  Clock,
  Plus,
} from 'lucide-react';
import ProductThumbnail from '@/components/admin/ProductThumbnail';
import RecordManualOrderModal from '@/components/admin/RecordManualOrderModal';
import { hasSession, setCachedUser } from '@/src/lib/session';
import { customerWhatsappLink } from '@/src/lib/contact';
import { exportOrdersCsv, printOrderPackingSlip } from '@/src/lib/adminOrderExport';

interface OrderItemProduct {
  _id?: string;
  name?: string;
  images?: string[];
}

interface OrderFulfillment {
  courierName?: string;
  courierPhone?: string;
  trackingNumber?: string;
}

interface Order {
  _id: string;
  user: { _id: string; name: string; email: string; phone?: string } | null;
  guest?: { name?: string; email?: string; phone?: string };
  // The customer's details as given at checkout (orders placed before this have none)
  contact?: { name?: string; email?: string; phone?: string };
  isGuest?: boolean;
  orderNumber?: string;
  items: { product: OrderItemProduct | null; quantity: number; price: number }[];
  shippingAddress: {
    address: string;
    city: string;
    region?: string;
    country: string;
    postalCode?: string;
    phoneNumber?: string;
    deliveryInstructions?: string;
  };
  subtotal?: number;
  deliveryFee?: number;
  discountAmount?: number;
  couponCode?: string;
  processingFee?: number;
  chargedAmount?: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paystackReference?: string | null;
  // Paid, but some items sold out before the payment arrived
  stockShortfall?: boolean;
  fulfillment?: OrderFulfillment;
  adminNotes?: string;
  createdAt: string;
}

// The customer as they were at checkout. Orders placed before checkout kept a
// copy fall back to the account (as it is now) or the guest contact.
const customerRawName = (o: Order) => o.contact?.name || o.user?.name || o.guest?.name || '';
const customerName = (o: Order, guestFallback = 'Guest Checkout') => {
  const name = customerRawName(o);
  if (!name) return guestFallback;
  return o.user ? name : `${name} (Guest)`;
};
const customerEmail = (o: Order) => o.contact?.email || o.user?.email || o.guest?.email || 'N/A';
const customerPhone = (o: Order) =>
  o.contact?.phone || o.shippingAddress?.phoneNumber || o.user?.phone || o.guest?.phone || '';
const displayOrderCode = (o: Pick<Order, '_id' | 'orderNumber'>) => o.orderNumber || `#${o._id.substring(0, 8)}`;
const formatOrderStatus = (status: string) => (status || 'pending').replace(/_/g, ' ');

const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'picked_up', 'delivered', 'cancelled'] as const;
type PaymentFilterValue = 'all' | 'paid' | 'unpaid' | 'refunded';

function AdminOrdersContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const urlOrderId = searchParams.get('order');
  const urlShortfall = searchParams.get('shortfall') === '1';

  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);
  const [prevUrlOrderId, setPrevUrlOrderId] = useState<string | null>(urlOrderId);
  const [prevUrlShortfall, setPrevUrlShortfall] = useState<boolean>(urlShortfall);
  const [autoOpenedOrderId, setAutoOpenedOrderId] = useState<string | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadedAtMs, setLoadedAtMs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [search, setSearch] = useState(urlSearch ?? '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilterValue>('all');
  const [shortfallOnly, setShortfallOnly] = useState(urlShortfall);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Fulfillment + internal notes drawer form state
  const [courierName, setCourierName] = useState('');
  const [courierPhone, setCourierPhone] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [savingFulfillment, setSavingFulfillment] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Dialog states
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
  const [orderToRefund, setOrderToRefund] = useState<Order | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundManualOnly, setRefundManualOnly] = useState(false);
  const [isRefunding, setIsRefunding] = useState(false);
  const [showStaleCleanup, setShowStaleCleanup] = useState(false);
  const [staleHours, setStaleHours] = useState<24 | 48 | 72>(48);
  const [isCleaningStale, setIsCleaningStale] = useState(false);
  const [showRecordManualOrder, setShowRecordManualOrder] = useState(false);

  // In-app floating toast notifications
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const openOrderDrawer = (order: Order) => {
    setSelectedOrder(order);
    setCourierName(order.fulfillment?.courierName || '');
    setCourierPhone(order.fulfillment?.courierPhone || '');
    setTrackingNumber(order.fulfillment?.trackingNumber || '');
    setAdminNotes(order.adminNotes || '');
    setCopiedRef(false);
  };

  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }

  if (urlOrderId !== prevUrlOrderId) {
    setPrevUrlOrderId(urlOrderId);
    setAutoOpenedOrderId(null);
  }

  if (urlShortfall !== prevUrlShortfall) {
    setPrevUrlShortfall(urlShortfall);
    setShortfallOnly(urlShortfall);
  }

  if (urlOrderId && urlOrderId !== autoOpenedOrderId && orders.length > 0) {
    const match = orders.find((o) => o._id === urlOrderId);
    if (match) {
      setAutoOpenedOrderId(urlOrderId);
      openOrderDrawer(match);
    }
  }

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

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    setUpdatingId(orderId);
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.ok) {
        const { order: updated } = await res.json();
        const changes = { status: newStatus.toLowerCase(), stockShortfall: Boolean(updated?.stockShortfall) };
        setOrders((prev) => prev.map((order) => (order._id === orderId ? { ...order, ...changes } : order)));
        if (selectedOrder && selectedOrder._id === orderId) {
          setSelectedOrder({ ...selectedOrder, ...changes });
        }
        showToast('success', `Status updated to ${formatOrderStatus(newStatus)}`);
      } else {
        const errorData = await res.json();
        showToast('error', errorData.message || 'Failed to update status');
      }
    } catch (error) {
      console.error('Update error:', error);
      showToast('error', 'Network error while updating status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCancelOrder = async (order: Order) => {
    const orderId = order._id;
    setUpdatingId(orderId);
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}/cancel`, {
        method: 'PUT',
      });
      if (res.ok) {
        // Cancelling returns the stock, which clears any shortfall
        const changes = { status: 'cancelled', stockShortfall: false };
        setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, ...changes } : o)));
        if (selectedOrder && selectedOrder._id === orderId) {
          setSelectedOrder({ ...selectedOrder, ...changes });
        }
        setOrderToCancel(null);
        showToast('success', `Order ${displayOrderCode(order)} has been cancelled.`);
      } else {
        const data = await res.json();
        showToast('error', data.message || 'Failed to cancel order');
      }
    } catch (error) {
      console.error(error);
      showToast('error', 'Network error while cancelling order');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveFulfillment = async () => {
    if (!selectedOrder) return;
    setSavingFulfillment(true);
    try {
      const res = await fetch(`${API_URL}/orders/${selectedOrder._id}/fulfillment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courierName,
          courierPhone,
          trackingNumber,
          adminNotes,
        }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        const updatedOrder: Order = data.order;
        setOrders((prev) => prev.map((o) => (o._id === updatedOrder._id ? updatedOrder : o)));
        setSelectedOrder(updatedOrder);
        showToast('success', 'Delivery details & staff notes saved.');
      } else {
        showToast('error', data.message || 'Failed to save delivery details.');
      }
    } catch (error) {
      console.error(error);
      showToast('error', 'Network error while saving details.');
    } finally {
      setSavingFulfillment(false);
    }
  };

  const openRefundDialog = (order: Order) => {
    setOrderToRefund(order);
    setRefundReason('');
    setRefundManualOnly(!order.paystackReference);
  };

  const handleConfirmRefund = async () => {
    if (!orderToRefund) return;
    setIsRefunding(true);
    try {
      const res = await fetch(`${API_URL}/orders/${orderToRefund._id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: refundReason.trim() || undefined,
          manualOnly: refundManualOnly,
        }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        const updatedOrder: Order = data.order;
        setOrders((prev) => prev.map((o) => (o._id === updatedOrder._id ? updatedOrder : o)));
        if (selectedOrder && selectedOrder._id === updatedOrder._id) {
          openOrderDrawer(updatedOrder);
        }
        setOrderToRefund(null);
        showToast('success', data.message || 'Order refunded successfully.');
      } else {
        showToast('error', data.message || 'Failed to process refund.');
      }
    } catch (error) {
      console.error(error);
      showToast('error', 'Network error while processing refund.');
    } finally {
      setIsRefunding(false);
    }
  };

  const handleCopyPaystackRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      showToast('error', 'Could not copy reference.');
    }
  };

  const handlePrintSlip = (order: Order) => {
    const opened = printOrderPackingSlip(order);
    if (!opened) {
      showToast('error', 'Please allow pop-ups to print the packing slip.');
    }
  };

  const countStaleUnpaid = (hours: number) => {
    if (!loadedAtMs) return 0;
    const cutoffMs = loadedAtMs - hours * 60 * 60 * 1000;
    return orders.filter(
      (o) =>
        o.status === 'pending' &&
        (o.paymentStatus || 'unpaid') === 'unpaid' &&
        new Date(o.createdAt).getTime() <= cutoffMs,
    ).length;
  };

  const stale24Count = countStaleUnpaid(24);
  const staleSelectedCount = countStaleUnpaid(staleHours);

  const handleConfirmStaleCleanup = async () => {
    setIsCleaningStale(true);
    try {
      const res = await fetch(`${API_URL}/admin/orders/cancel-stale`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ olderThanHours: staleHours }),
      });
      if (res.status === 401) {
        setCachedUser(null);
        window.location.href = '/login?expired=true';
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setShowStaleCleanup(false);
        const count = Number(data.cancelledCount || 0);
        showToast(
          'success',
          count === 0
            ? 'No stale unpaid orders needed cancellation.'
            : `Cancelled ${count} abandoned unpaid order${count === 1 ? '' : 's'}.`,
        );
        triggerRefresh();
      } else {
        showToast('error', data.message || 'Failed to clean up unpaid orders.');
      }
    } catch {
      showToast('error', 'Network error while cleaning up unpaid orders.');
    } finally {
      setIsCleaningStale(false);
    }
  };

  const shortfallCount = orders.filter((o) => Boolean(o.stockShortfall) && o.status !== 'cancelled').length;
  const paidCount = orders.filter((o) => (o.paymentStatus || 'unpaid') === 'paid').length;
  const unpaidCount = orders.filter((o) => (o.paymentStatus || 'unpaid') === 'unpaid').length;
  const refundedCount = orders.filter((o) => (o.paymentStatus || 'unpaid') === 'refunded').length;

  const normalizedSearch = search.trim().toLowerCase();
  const normalizedIdSearch = normalizedSearch.replace(/^#/, '');
  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (paymentFilter !== 'all' && (o.paymentStatus || 'unpaid') !== paymentFilter) return false;
    if (shortfallOnly && !(Boolean(o.stockShortfall) && o.status !== 'cancelled')) return false;
    return (
      !normalizedSearch ||
      (normalizedIdSearch && (o._id || '').toLowerCase().includes(normalizedIdSearch)) ||
      (normalizedIdSearch && (o.orderNumber || '').toLowerCase().includes(normalizedIdSearch)) ||
      (o.paystackReference && o.paystackReference.toLowerCase().includes(normalizedSearch)) ||
      (o.fulfillment?.trackingNumber && o.fulfillment.trackingNumber.toLowerCase().includes(normalizedSearch)) ||
      (o.fulfillment?.courierName && o.fulfillment.courierName.toLowerCase().includes(normalizedSearch)) ||
      (o.user && o.user.name?.toLowerCase().includes(normalizedSearch)) ||
      (o.user && o.user.email?.toLowerCase().includes(normalizedSearch)) ||
      (o.user && o.user.phone?.toLowerCase().includes(normalizedSearch)) ||
      (o.guest?.name?.toLowerCase().includes(normalizedSearch)) ||
      (o.guest?.email?.toLowerCase().includes(normalizedSearch)) ||
      (o.guest?.phone?.toLowerCase().includes(normalizedSearch)) ||
      (o.contact?.name?.toLowerCase().includes(normalizedSearch)) ||
      (o.contact?.email?.toLowerCase().includes(normalizedSearch)) ||
      (o.contact?.phone?.toLowerCase().includes(normalizedSearch)) ||
      (o.shippingAddress?.address && o.shippingAddress.address.toLowerCase().includes(normalizedSearch))
    );
  });

  const statusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'delivered') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    if (s === 'picked_up') return 'bg-emerald-600 text-white border border-emerald-700';
    if (s === 'shipped') return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20';
    if (s === 'processing') return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20';
    if (s === 'cancelled') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    return 'bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30';
  };

  const paymentBadge = (ps: string) => {
    const s = (ps || '').toLowerCase();
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    if (s === 'refunded') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    return 'bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700';
  };

  const selectedWhatsappUrl = selectedOrder
    ? customerWhatsappLink(
        customerPhone(selectedOrder),
        `Hi ${customerRawName(selectedOrder) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(selectedOrder)}.`,
      )
    : null;

  const isFulfillmentDirty = Boolean(
    selectedOrder &&
      (courierName !== (selectedOrder.fulfillment?.courierName || '') ||
        courierPhone !== (selectedOrder.fulfillment?.courierPhone || '') ||
        trackingNumber !== (selectedOrder.fulfillment?.trackingNumber || '') ||
        adminNotes !== (selectedOrder.adminNotes || '')),
  );

  return (
    <div className="space-y-6 pb-12 relative">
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
              onClick={() => setNotification(null)}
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
            Orders Ledger
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Track, verify, and fulfill client transactions across Ghana and worldwide.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowRecordManualOrder(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all duration-150 shadow-sm"
          >
            <Plus size={15} />
            Record Order
          </button>
          {stale24Count > 0 && (
            <button
              type="button"
              onClick={() => setShowStaleCleanup(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500/10 hover:bg-amber-600 text-amber-700 dark:text-amber-400 hover:text-white border border-amber-500/30 rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all duration-150 shadow-sm"
            >
              <Clock size={14} />
              Clean Up Unpaid ({stale24Count})
            </button>
          )}
          <button
            type="button"
            onClick={() => exportOrdersCsv(filteredOrders)}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-40"
          >
            <Download size={14} />
            Export CSV ({filteredOrders.length})
          </button>
          <button
            type="button"
            onClick={triggerRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
            Refresh
          </button>
        </div>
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

      {/* Status Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-zinc-600 dark:text-zinc-400 scrollbar-none">
        {STATUS_TABS.map((tab) => {
          const isSelected = statusFilter === tab;
          const count = orders.filter((o) => tab === 'all' || o.status === tab).length;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium uppercase tracking-wider transition-all duration-150 capitalize whitespace-nowrap active:scale-95 flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm border border-zinc-900 dark:border-zinc-100 font-semibold'
                  : 'bg-white dark:bg-[#121212] text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-[#C5A059]/40 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <span>{formatOrderStatus(tab)}</span>
              <span
                className={`font-mono text-[11px] tabular-nums px-1.5 py-0.2 rounded-md ${
                  isSelected
                    ? 'bg-zinc-700 text-zinc-200 dark:bg-zinc-300 dark:text-zinc-800'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between shadow-sm">
        <div className="relative flex-1 min-w-0 lg:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
          <input
            type="text"
            placeholder="Search order #, client, Paystack ref, tracking..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 transition-all text-zinc-800 dark:text-zinc-200 text-sm font-sans"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Payment status filter */}
          <select
            aria-label="Filter by payment status"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as PaymentFilterValue)}
            className="px-3 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300"
          >
            <option value="all">All Payments ({orders.length})</option>
            <option value="paid">Paid ({paidCount})</option>
            <option value="unpaid">Unpaid ({unpaidCount})</option>
            <option value="refunded">Refunded ({refundedCount})</option>
          </select>

          {/* Shortfall toggle chip */}
          {(shortfallCount > 0 || shortfallOnly) && (
            <button
              type="button"
              onClick={() => setShortfallOnly((prev) => !prev)}
              className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                shortfallOnly
                  ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
              }`}
            >
              <AlertTriangle size={13} />
              Short on stock ({shortfallCount})
            </button>
          )}

          {/* Date range */}
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => {
                setLoading(true);
                setFromDate(e.target.value);
              }}
              className="px-3 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300 font-mono"
            />
            <span className="text-zinc-400 text-xs uppercase tracking-wider font-semibold">to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setLoading(true);
                setToDate(e.target.value);
              }}
              className="px-3 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-700 dark:text-zinc-300 font-mono"
            />
          </div>
        </div>
      </div>

      {/* Mobile Card Layout */}
      <div className="grid grid-cols-1 gap-4 md:hidden">
        {loading ? (
          <>
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm animate-pulse space-y-3">
                <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                <div className="h-3 w-40 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                <div className="h-10 bg-zinc-100 dark:bg-zinc-800/40 rounded-xl"></div>
              </div>
            ))}
          </>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center text-zinc-500 text-sm">No orders match your filter.</div>
        ) : (
          filteredOrders.map((order) => {
            const waUrl = customerWhatsappLink(
              customerPhone(order),
              `Hi ${customerRawName(order) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(order)}.`,
            );
            return (
              <div key={order._id} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-zinc-900 dark:text-white tabular-nums">
                      {displayOrderCode(order)}
                    </span>
                    <p className="font-semibold text-zinc-900 dark:text-white text-sm mt-0.5 truncate">
                      {customerName(order)}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">{customerEmail(order)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${statusBadge(order.status)}`}>
                      {formatOrderStatus(order.status)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${paymentBadge(order.paymentStatus || 'unpaid')}`}>
                      {order.paymentStatus || 'unpaid'}
                    </span>
                  </div>
                </div>

                {order.stockShortfall && order.status !== 'cancelled' && (
                  <div className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[11px] font-medium">
                    Short on stock — restock or issue refund
                  </div>
                )}

                <div className="flex justify-between items-center py-2.5 border-y border-zinc-100 dark:border-zinc-800/60">
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </span>
                  <span className="font-mono font-bold text-zinc-900 dark:text-white tabular-nums text-sm">
                    ₵{Number(order.totalAmount || 0).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Message on WhatsApp"
                      className="w-9 h-9 flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white active:scale-90 rounded-xl transition-all"
                    >
                      <MessageCircle size={15} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openOrderDrawer(order)}
                    aria-label="View Order"
                    className="w-9 h-9 flex items-center justify-center bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:text-[#C5A059] active:scale-90 rounded-xl transition-all"
                  >
                    <Eye size={16} />
                  </button>
                  {(order.status === 'pending' || order.status === 'processing') && (
                    <button
                      type="button"
                      onClick={() => setOrderToCancel(order)}
                      aria-label="Cancel Order"
                      className="w-9 h-9 flex items-center justify-center bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white active:scale-90 rounded-xl transition-all"
                    >
                      <Ban size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Orders Table (PC Layout) */}
      <div className="hidden md:block bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
              <tr>
                <th className="px-6 py-4">Order ID</th>
                <th className="px-6 py-4">Customer</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Total</th>
                <th className="px-6 py-4">Payment</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {loading ? (
                <>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-4"><div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                      <td className="px-6 py-4">
                        <div className="h-4 w-28 bg-zinc-200 dark:bg-zinc-800 rounded mb-1.5"></div>
                        <div className="h-3 w-36 bg-zinc-100 dark:bg-zinc-800/60 rounded"></div>
                      </td>
                      <td className="px-6 py-4"><div className="h-4 w-20 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                      <td className="px-6 py-4"><div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded"></div></td>
                      <td className="px-6 py-4"><div className="h-6 w-16 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                      <td className="px-6 py-4"><div className="h-7 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div></td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 ml-auto">
                          <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800"></div>
                          <div className="w-8 h-8 rounded-lg bg-zinc-200 dark:bg-zinc-800"></div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-zinc-500 text-sm">
                    No orders match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const waUrl = customerWhatsappLink(
                    customerPhone(order),
                    `Hi ${customerRawName(order) || 'there'}, this is Slay by Humu regarding your order ${displayOrderCode(order)}.`,
                  );
                  return (
                    <tr key={order._id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors group">
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => openOrderDrawer(order)}
                          className="font-mono font-medium text-xs text-zinc-900 dark:text-white hover:text-[#C5A059] transition-colors tabular-nums text-left"
                        >
                          {displayOrderCode(order)}
                        </button>
                        {order.fulfillment?.trackingNumber && (
                          <p className="text-[10px] font-mono text-zinc-400 mt-0.5 truncate max-w-[140px]">
                            {order.fulfillment.courierName ? `${order.fulfillment.courierName} · ` : ''}
                            {order.fulfillment.trackingNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-zinc-900 dark:text-white text-sm">{customerName(order)}</p>
                        <p className="text-xs text-zinc-500">{customerEmail(order)}</p>
                      </td>
                      <td className="px-6 py-4 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                        ₵{Number(order.totalAmount || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${paymentBadge(order.paymentStatus || 'unpaid')}`}>
                          {order.paymentStatus || 'unpaid'}
                        </span>
                        {order.stockShortfall && order.status !== 'cancelled' && (
                          <span className="mt-1.5 block w-fit px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            Short on stock
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {updatingId === order._id ? (
                          <span className="text-xs text-[#C5A059] font-medium flex items-center gap-1.5">
                            <span className="w-3 h-3 border-2 border-[#C5A059]/30 border-t-[#C5A059] rounded-full animate-spin"></span>
                            Updating...
                          </span>
                        ) : (
                          <select
                            aria-label={`Order status for ${displayOrderCode(order)}`}
                            value={order.status}
                            onChange={(e) => handleStatusChange(order._id, e.target.value)}
                            className={`text-xs font-medium rounded-full px-3 py-1.5 focus:outline-none cursor-pointer capitalize transition-all ${statusBadge(order.status)}`}
                          >
                            <option value="pending">Pending</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="picked_up">Picked Up</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {waUrl && (
                            <div className="relative group/tooltip flex items-center justify-center">
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Message customer on WhatsApp"
                                className="w-8 h-8 flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 active:scale-90 transition-all duration-150"
                              >
                                <MessageCircle size={15} />
                              </a>
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                                WhatsApp
                              </div>
                            </div>
                          )}

                          <div className="relative group/tooltip flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => openOrderDrawer(order)}
                              aria-label="View Order"
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:text-[#C5A059] hover:bg-[#C5A059]/10 active:scale-90 transition-all duration-150"
                            >
                              <Eye size={16} />
                            </button>
                            <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                              View
                            </div>
                          </div>

                          {(order.status === 'pending' || order.status === 'processing') && (
                            <div className="relative group/tooltip flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => setOrderToCancel(order)}
                                aria-label="Cancel Order"
                                className="w-8 h-8 flex items-center justify-center rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 active:scale-90 transition-all duration-150"
                              >
                                <Ban size={15} />
                              </button>
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-semibold uppercase tracking-wider rounded-md opacity-0 group-hover/tooltip:opacity-100 transition-all duration-150 pointer-events-none shadow-lg whitespace-nowrap z-30">
                                Cancel
                              </div>
                            </div>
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

      {/* Order Detail Slide-Out Drawer */}
      <AnimatePresence>
        {selectedOrder && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedOrder(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed right-0 top-0 h-full w-full max-w-lg bg-white dark:bg-[#121212] z-[101] shadow-2xl overflow-y-auto border-l border-zinc-200 dark:border-zinc-800"
            >
              <div className="sticky top-0 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md z-10 p-6 border-b border-zinc-100 dark:border-zinc-800/80 flex justify-between items-center gap-3">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-zinc-900 dark:text-white">Order Details</h2>
                  <p className="font-mono text-xs text-zinc-500 tabular-nums mt-0.5">{displayOrderCode(selectedOrder)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePrintSlip(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-[#C5A059] text-xs font-semibold transition-all active:scale-95"
                  >
                    <Printer size={14} /> Print Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    aria-label="Close order details"
                    className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl active:scale-95 transition-all text-zinc-500"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Customer Info + WhatsApp */}
                <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                      <User size={13} className="text-[#C5A059]" /> Client Profile
                    </h3>
                    <p className="font-medium text-zinc-900 dark:text-white text-sm">{customerName(selectedOrder, 'Guest')}</p>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{customerEmail(selectedOrder)}</p>
                    {customerPhone(selectedOrder) && (
                      <p className="text-xs text-zinc-500 font-mono mt-0.5 tabular-nums">{customerPhone(selectedOrder)}</p>
                    )}
                  </div>
                  {selectedWhatsappUrl && (
                    <a
                      href={selectedWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold active:scale-95 transition-all shrink-0 shadow-sm"
                    >
                      <MessageCircle size={14} />
                      WhatsApp
                    </a>
                  )}
                </div>

                {/* Products Ordered */}
                <div>
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Package size={13} className="text-[#C5A059]" /> Purchased Items ({selectedOrder.items?.length || 0})
                  </h3>
                  <div className="space-y-3">
                    {selectedOrder.items?.map((item, i) => (
                      <div key={i} className="flex items-center gap-3 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-3 border border-zinc-100 dark:border-zinc-800/60">
                        <ProductThumbnail
                          src={item.product?.images?.[0]}
                          name={item.product?.name}
                          size="md"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-zinc-900 dark:text-white text-sm truncate">{item.product?.name || 'Product'}</p>
                          <p className="text-xs text-zinc-500 font-mono tabular-nums mt-0.5">
                            Qty: {item.quantity} × ₵{item.price}
                          </p>
                        </div>
                        <p className="font-mono font-semibold text-zinc-900 dark:text-white text-sm tabular-nums">
                          ₵{(item.quantity * item.price).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    {(!!selectedOrder.deliveryFee || (!!selectedOrder.discountAmount && selectedOrder.discountAmount > 0)) && (
                      <>
                        <div className="flex justify-between items-center text-xs text-zinc-500">
                          <span>Items Subtotal</span>
                          <span className="font-mono tabular-nums">
                            ₵{Number(selectedOrder.subtotal ?? Math.max(0, selectedOrder.totalAmount + (selectedOrder.discountAmount ?? 0) - (selectedOrder.deliveryFee ?? 0))).toLocaleString()}
                          </span>
                        </div>
                        {!!selectedOrder.deliveryFee && (
                          <div className="flex justify-between items-center text-xs text-zinc-500">
                            <span>Delivery Fee</span>
                            <span className="font-mono tabular-nums">₵{Number(selectedOrder.deliveryFee).toLocaleString()}</span>
                          </div>
                        )}
                        {!!selectedOrder.discountAmount && selectedOrder.discountAmount > 0 && (
                          <div className="flex justify-between items-center text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                            <span>Promo{selectedOrder.couponCode ? ` (${selectedOrder.couponCode})` : ''}</span>
                            <span className="font-mono tabular-nums">-₵{Number(selectedOrder.discountAmount).toLocaleString()}</span>
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Order Total</span>
                      <span className="font-serif text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                        ₵{Number(selectedOrder.totalAmount || 0).toLocaleString()}
                      </span>
                    </div>
                    {!!selectedOrder.processingFee && (
                      <div className="flex justify-between items-center text-[11px] text-zinc-400 pt-1">
                        <span>Paystack Fee (1.95%)</span>
                        <span className="font-mono tabular-nums">+₵{Number(selectedOrder.processingFee).toFixed(2)} (Charged: ₵{Number(selectedOrder.chargedAmount || selectedOrder.totalAmount + selectedOrder.processingFee).toFixed(2)})</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Delivery Address */}
                <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                    <MapPin size={13} className="text-[#C5A059]" /> Delivery Destination
                  </h3>
                  <p className="text-sm text-zinc-800 dark:text-zinc-200 font-medium">{selectedOrder.shippingAddress?.address}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {[selectedOrder.shippingAddress?.city, selectedOrder.shippingAddress?.region, selectedOrder.shippingAddress?.country].filter(Boolean).join(', ')}
                  </p>
                  {selectedOrder.shippingAddress?.postalCode && (
                    <p className="text-xs text-zinc-500 font-mono tabular-nums">{selectedOrder.shippingAddress.postalCode}</p>
                  )}
                  {selectedOrder.shippingAddress?.deliveryInstructions && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 whitespace-pre-line">
                      <span className="font-semibold">Instructions:</span> {selectedOrder.shippingAddress.deliveryInstructions}
                    </p>
                  )}
                  {selectedOrder.shippingAddress?.phoneNumber && (
                    <p className="text-xs font-mono font-medium text-zinc-900 dark:text-zinc-300 mt-2 flex items-center gap-1.5 tabular-nums">
                      📞 {selectedOrder.shippingAddress.phoneNumber}
                    </p>
                  )}
                </div>

                {/* Payment & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                    <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <CreditCard size={13} className="text-[#C5A059]" /> Payment
                    </h3>
                    <p className="font-semibold text-zinc-900 dark:text-white text-xs">{selectedOrder.paymentMethod || 'Paystack'}</p>
                    <span className={`mt-2 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${paymentBadge(selectedOrder.paymentStatus || 'unpaid')}`}>
                      {selectedOrder.paymentStatus || 'unpaid'}
                    </span>
                    {selectedOrder.paystackReference && (
                      <div className="mt-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                        <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">Paystack Ref</p>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">
                            {selectedOrder.paystackReference}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyPaystackRef(selectedOrder.paystackReference!)}
                            className="text-zinc-400 hover:text-[#C5A059] transition-colors shrink-0"
                            title="Copy Paystack reference"
                          >
                            {copiedRef ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </div>
                    )}
                    {selectedOrder.stockShortfall && selectedOrder.status !== 'cancelled' && (
                      <p className="mt-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Some items sold out before payment arrived. Restock them or issue a refund below.
                      </p>
                    )}
                  </div>
                  <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60">
                    <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#C5A059]" /> Timestamp
                    </h3>
                    <p className="font-semibold text-zinc-900 dark:text-white text-xs tabular-nums">{new Date(selectedOrder.createdAt).toLocaleDateString()}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">{new Date(selectedOrder.createdAt).toLocaleTimeString()}</p>
                  </div>
                </div>

                {/* Courier / Tracking & Internal Staff Notes */}
                <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60 space-y-3.5">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                    <Truck size={13} className="text-[#C5A059]" /> Courier &amp; Tracking
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="order-courier-name" className="block text-[11px] font-medium text-zinc-500 mb-1">
                        Rider / Courier
                      </label>
                      <input
                        id="order-courier-name"
                        type="text"
                        maxLength={120}
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="e.g. Bolt Rider / DHL"
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                      />
                    </div>
                    <div>
                      <label htmlFor="order-courier-phone" className="block text-[11px] font-medium text-zinc-500 mb-1">
                        Rider Phone
                      </label>
                      <input
                        id="order-courier-phone"
                        type="tel"
                        maxLength={120}
                        value={courierPhone}
                        onChange={(e) => setCourierPhone(e.target.value)}
                        placeholder="e.g. 024 123 4567"
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="order-tracking-number" className="block text-[11px] font-medium text-zinc-500 mb-1">
                      Tracking Number / Dispatch Reference
                    </label>
                    <input
                      id="order-tracking-number"
                      type="text"
                      maxLength={120}
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="Optional tracking ID"
                      className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                    />
                  </div>
                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                    <label htmlFor="order-admin-notes" className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                      <StickyNote size={13} className="text-[#C5A059]" /> Private Staff Notes
                    </label>
                    <textarea
                      id="order-admin-notes"
                      rows={3}
                      maxLength={2000}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Internal notes only (e.g. lace customization, hold until Friday) — never shown to customers"
                      className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 resize-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveFulfillment()}
                    disabled={savingFulfillment || !isFulfillmentDirty}
                    className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-[#C5A059] dark:hover:bg-[#b08d4b] text-white dark:text-zinc-950 rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    <Save size={14} />
                    {savingFulfillment ? 'Saving...' : 'Save Delivery & Notes'}
                  </button>
                </div>

                {/* Admin Actions */}
                <div className="pt-2 space-y-3">
                  <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Update Order Status
                  </h3>
                  <select
                    aria-label="Update order status"
                    value={selectedOrder.status}
                    onChange={(e) => handleStatusChange(selectedOrder._id, e.target.value)}
                    className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="processing">Processing</option>
                    <option value="shipped">Shipped</option>
                    <option value="picked_up">Picked Up</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>

                  <div className="grid grid-cols-1 gap-2 pt-1">
                    {selectedOrder.paymentStatus === 'paid' && (
                      <button
                        type="button"
                        onClick={() => openRefundDialog(selectedOrder)}
                        className="w-full py-3 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-rose-100 dark:hover:bg-rose-500/20 active:scale-[0.98] transition-all border border-rose-200 dark:border-rose-500/20 flex items-center justify-center gap-2"
                      >
                        <RotateCcw size={14} /> Issue Refund
                      </button>
                    )}
                    {(selectedOrder.status === 'pending' || selectedOrder.status === 'processing') && (
                      <button
                        type="button"
                        onClick={() => setOrderToCancel(selectedOrder)}
                        className="w-full py-3 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-amber-100 dark:hover:bg-amber-500/20 active:scale-[0.98] transition-all border border-amber-200 dark:border-amber-500/20"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Refund Confirmation Dialog */}
      <AnimatePresence>
        {orderToRefund && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isRefunding && setOrderToRefund(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="refund-dialog-title"
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
                <RotateCcw size={22} />
              </div>
              <div className="text-center mb-5">
                <h3 id="refund-dialog-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                  Refund Order {displayOrderCode(orderToRefund)}?
                </h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                  Refund <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">₵{Number(orderToRefund.chargedAmount || orderToRefund.totalAmount || 0).toLocaleString()}</span> for{' '}
                  <span className="font-semibold text-zinc-900 dark:text-white">{customerName(orderToRefund, 'Guest')}</span>.
                </p>
                <p className="text-zinc-500 dark:text-zinc-400 text-[11px] mt-1.5">
                  {orderToRefund.paystackReference && !refundManualOnly
                    ? `This triggers a Paystack refund (${orderToRefund.paystackReference}), notifies the customer, and restores stock if unshipped.`
                    : 'This marks the order as refunded in your records, notifies the customer, and restores stock if unshipped.'}
                </p>
              </div>

              <div className="space-y-3 mb-5">
                <div>
                  <label htmlFor="refund-reason" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Reason / Note (optional)
                  </label>
                  <input
                    id="refund-reason"
                    type="text"
                    maxLength={300}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="e.g. Out of stock / customer requested refund"
                    className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
                  />
                </div>
                {orderToRefund.paystackReference && (
                  <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={refundManualOnly}
                      onChange={(e) => setRefundManualOnly(e.target.checked)}
                      className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 accent-[#C5A059]"
                    />
                    <span>Record manual refund only (I already refunded via Paystack dashboard or Mobile Money)</span>
                  </label>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleConfirmRefund()}
                  disabled={isRefunding}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {isRefunding ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      Processing Refund...
                    </>
                  ) : orderToRefund.paystackReference && !refundManualOnly ? (
                    'Yes, Refund via Paystack'
                  ) : (
                    'Yes, Mark as Refunded'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOrderToRefund(null)}
                  disabled={isRefunding}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Stale Unpaid Orders Cleanup Dialog */}
      <AnimatePresence>
        {showStaleCleanup && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isCleaningStale && setShowStaleCleanup(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="stale-cleanup-title"
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-4 mx-auto text-amber-600">
                <Clock size={22} />
              </div>
              <div className="text-center mb-5">
                <h3 id="stale-cleanup-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                  Cancel Abandoned Unpaid Orders?
                </h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                  Only <span className="font-semibold text-zinc-800 dark:text-zinc-200">unpaid pending</span> orders older than your selected window will be marked cancelled. Paid orders are never touched.
                </p>
              </div>

              <div className="mb-5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-center">
                  Cancel unpaid orders older than:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {([24, 48, 72] as const).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setStaleHours(h)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                        staleHours === h
                          ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-950 border-transparent'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-[#C5A059]/50'
                      }`}
                    >
                      {h} hours
                    </button>
                  ))}
                </div>
                <p className="text-center text-xs text-zinc-600 dark:text-zinc-400 pt-1">
                  Matches <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">{staleSelectedCount}</span> unpaid order{staleSelectedCount === 1 ? '' : 's'}
                </p>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleConfirmStaleCleanup()}
                  disabled={isCleaningStale || staleSelectedCount === 0}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {isCleaningStale ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      Cancelling...
                    </>
                  ) : (
                    `Cancel ${staleSelectedCount} Unpaid Order${staleSelectedCount === 1 ? '' : 's'}`
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowStaleCleanup(false)}
                  disabled={isCleaningStale}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cancellation Confirmation Dialog */}
      <AnimatePresence>
        {orderToCancel && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOrderToCancel(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center mb-4 mx-auto text-amber-600">
                <AlertTriangle size={22} />
              </div>
              <div className="text-center mb-6">
                <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">Cancel Transaction?</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs">
                  Are you sure you want to cancel order <span className="font-mono font-bold text-amber-500 tabular-nums">{displayOrderCode(orderToCancel)}</span>? The client will be notified.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCancelOrder(orderToCancel)}
                  disabled={!!updatingId}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  {updatingId === orderToCancel._id ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      Cancelling...
                    </>
                  ) : (
                    'Yes, Cancel Order'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOrderToCancel(null)}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all"
                >
                  No, Return
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Record Manual / WhatsApp / Walk-In Order Modal */}
      <RecordManualOrderModal<Order>
        open={showRecordManualOrder}
        onClose={() => setShowRecordManualOrder(false)}
        onCreated={({ order }) => {
          setOrders((prev) => [order, ...prev]);
          showToast('success', `Recorded manual order ${displayOrderCode(order)}.`);
        }}
      />
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={null}>
      <AdminOrdersContent />
    </Suspense>
  );
}
