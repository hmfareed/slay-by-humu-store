import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { API_URL } from '@/src/lib/api';
import { setCachedUser } from '@/src/lib/session';
import { printOrderPackingSlip } from '@/src/lib/adminOrderExport';
import type { Order, PaymentFilterValue } from '@/components/admin/orders/types';
import {
  countStaleUnpaid,
  displayOrderCode,
  filterOrders,
  formatOrderStatus,
} from '@/components/admin/orders/orderHelpers';
import { useOrdersFeed } from '@/components/admin/orders/useOrdersFeed';
import { useOrdersToast } from '@/components/admin/orders/useOrdersToast';

/**
 * All state, URL syncing and server actions for the admin orders ledger.
 * The page and its components are presentational on top of this.
 */
export function useAdminOrders() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const urlOrderId = searchParams.get('order');
  const urlShortfall = searchParams.get('shortfall') === '1';

  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);
  const [prevUrlOrderId, setPrevUrlOrderId] = useState<string | null>(urlOrderId);
  const [prevUrlShortfall, setPrevUrlShortfall] = useState<boolean>(urlShortfall);
  const [autoOpenedOrderId, setAutoOpenedOrderId] = useState<string | null>(null);

  const feed = useOrdersFeed();
  const { orders, setOrders, loadedAtMs, triggerRefresh } = feed;

  const [search, setSearch] = useState(urlSearch ?? '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilterValue>('all');
  const [shortfallOnly, setShortfallOnly] = useState(urlShortfall);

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
  const { notification, setNotification, showToast } = useOrdersToast();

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

  const stale24Count = countStaleUnpaid(orders, loadedAtMs, 24);
  const staleSelectedCount = countStaleUnpaid(orders, loadedAtMs, staleHours);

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

  const filteredOrders = filterOrders(orders, { search, statusFilter, paymentFilter, shortfallOnly });

  return {
    ...feed,
    // Filters
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    paymentFilter,
    setPaymentFilter,
    shortfallOnly,
    setShortfallOnly,
    filteredOrders,
    shortfallCount,
    paidCount,
    unpaidCount,
    refundedCount,
    // Drawer + fulfillment form
    updatingId,
    selectedOrder,
    setSelectedOrder,
    openOrderDrawer,
    courierName,
    setCourierName,
    courierPhone,
    setCourierPhone,
    trackingNumber,
    setTrackingNumber,
    adminNotes,
    setAdminNotes,
    savingFulfillment,
    copiedRef,
    // Dialogs
    orderToCancel,
    setOrderToCancel,
    orderToRefund,
    setOrderToRefund,
    refundReason,
    setRefundReason,
    refundManualOnly,
    setRefundManualOnly,
    isRefunding,
    showStaleCleanup,
    setShowStaleCleanup,
    staleHours,
    setStaleHours,
    isCleaningStale,
    stale24Count,
    staleSelectedCount,
    showRecordManualOrder,
    setShowRecordManualOrder,
    // Toast
    notification,
    setNotification,
    showToast,
    // Actions
    handleStatusChange,
    handleCancelOrder,
    handleSaveFulfillment,
    openRefundDialog,
    handleConfirmRefund,
    handleCopyPaystackRef,
    handlePrintSlip,
    handleConfirmStaleCleanup,
  };
}
