'use client';

import { Suspense } from 'react';
import RecordManualOrderModal from '@/components/admin/RecordManualOrderModal';
import type { Order } from '@/components/admin/orders/types';
import { displayOrderCode } from '@/components/admin/orders/orderHelpers';
import { useAdminOrders } from '@/components/admin/orders/useAdminOrders';
import OrdersToast from '@/components/admin/orders/OrdersToast';
import OrdersHeader, { OrdersErrorBanner } from '@/components/admin/orders/OrdersHeader';
import { OrdersStatusTabs, OrdersToolbar } from '@/components/admin/orders/OrdersFilters';
import OrdersMobileList from '@/components/admin/orders/OrdersMobileList';
import OrdersTable from '@/components/admin/orders/OrdersTable';
import OrderDetailDrawer from '@/components/admin/orders/OrderDetailDrawer';
import RefundOrderDialog from '@/components/admin/orders/RefundOrderDialog';
import StaleCleanupDialog from '@/components/admin/orders/StaleCleanupDialog';
import CancelOrderDialog from '@/components/admin/orders/CancelOrderDialog';

function AdminOrdersContent() {
  const o = useAdminOrders();

  return (
    <div className="space-y-6 pb-12 relative">
      {/* In-App Floating Toast Notification */}
      <OrdersToast notification={o.notification} setNotification={o.setNotification} />

      {/* Header */}
      <OrdersHeader
        filteredOrders={o.filteredOrders}
        loading={o.loading}
        stale24Count={o.stale24Count}
        setShowRecordManualOrder={o.setShowRecordManualOrder}
        setShowStaleCleanup={o.setShowStaleCleanup}
        triggerRefresh={o.triggerRefresh}
      />

      {/* Error Alert Banner */}
      <OrdersErrorBanner errorMessage={o.errorMessage} triggerRefresh={o.triggerRefresh} />

      {/* Status Tabs */}
      <OrdersStatusTabs orders={o.orders} statusFilter={o.statusFilter} setStatusFilter={o.setStatusFilter} />

      {/* Toolbar */}
      <OrdersToolbar
        orders={o.orders}
        search={o.search}
        setSearch={o.setSearch}
        paymentFilter={o.paymentFilter}
        setPaymentFilter={o.setPaymentFilter}
        paidCount={o.paidCount}
        unpaidCount={o.unpaidCount}
        refundedCount={o.refundedCount}
        shortfallCount={o.shortfallCount}
        shortfallOnly={o.shortfallOnly}
        setShortfallOnly={o.setShortfallOnly}
        fromDate={o.fromDate}
        setFromDate={o.setFromDate}
        toDate={o.toDate}
        setToDate={o.setToDate}
        setLoading={o.setLoading}
      />

      {/* Mobile Card Layout */}
      <OrdersMobileList
        loading={o.loading}
        filteredOrders={o.filteredOrders}
        openOrderDrawer={o.openOrderDrawer}
        setOrderToCancel={o.setOrderToCancel}
      />

      {/* Orders Table (PC Layout) */}
      <OrdersTable
        loading={o.loading}
        filteredOrders={o.filteredOrders}
        updatingId={o.updatingId}
        openOrderDrawer={o.openOrderDrawer}
        setOrderToCancel={o.setOrderToCancel}
        handleStatusChange={o.handleStatusChange}
      />

      {/* Order Detail Slide-Out Drawer */}
      <OrderDetailDrawer
        selectedOrder={o.selectedOrder}
        setSelectedOrder={o.setSelectedOrder}
        copiedRef={o.copiedRef}
        handleCopyPaystackRef={o.handleCopyPaystackRef}
        handlePrintSlip={o.handlePrintSlip}
        handleStatusChange={o.handleStatusChange}
        openRefundDialog={o.openRefundDialog}
        setOrderToCancel={o.setOrderToCancel}
        courierName={o.courierName}
        setCourierName={o.setCourierName}
        courierPhone={o.courierPhone}
        setCourierPhone={o.setCourierPhone}
        trackingNumber={o.trackingNumber}
        setTrackingNumber={o.setTrackingNumber}
        adminNotes={o.adminNotes}
        setAdminNotes={o.setAdminNotes}
        savingFulfillment={o.savingFulfillment}
        handleSaveFulfillment={o.handleSaveFulfillment}
      />

      {/* Refund Confirmation Dialog */}
      <RefundOrderDialog
        orderToRefund={o.orderToRefund}
        setOrderToRefund={o.setOrderToRefund}
        refundReason={o.refundReason}
        setRefundReason={o.setRefundReason}
        refundManualOnly={o.refundManualOnly}
        setRefundManualOnly={o.setRefundManualOnly}
        isRefunding={o.isRefunding}
        handleConfirmRefund={o.handleConfirmRefund}
      />

      {/* Stale Unpaid Orders Cleanup Dialog */}
      <StaleCleanupDialog
        showStaleCleanup={o.showStaleCleanup}
        setShowStaleCleanup={o.setShowStaleCleanup}
        staleHours={o.staleHours}
        setStaleHours={o.setStaleHours}
        staleSelectedCount={o.staleSelectedCount}
        isCleaningStale={o.isCleaningStale}
        handleConfirmStaleCleanup={o.handleConfirmStaleCleanup}
      />

      {/* Cancellation Confirmation Dialog */}
      <CancelOrderDialog
        orderToCancel={o.orderToCancel}
        setOrderToCancel={o.setOrderToCancel}
        updatingId={o.updatingId}
        handleCancelOrder={o.handleCancelOrder}
      />

      {/* Record Manual / WhatsApp / Walk-In Order Modal */}
      <RecordManualOrderModal<Order>
        open={o.showRecordManualOrder}
        onClose={() => o.setShowRecordManualOrder(false)}
        onCreated={({ order }) => {
          o.setOrders((prev) => [order, ...prev]);
          o.showToast('success', `Recorded manual order ${displayOrderCode(order)}.`);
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
