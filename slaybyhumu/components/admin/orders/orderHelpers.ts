import type { Order, PaymentFilterValue } from '@/components/admin/orders/types';

// The customer as they were at checkout. Orders placed before checkout kept a
// copy fall back to the account (as it is now) or the guest contact.
export const customerRawName = (o: Order) => o.contact?.name || o.user?.name || o.guest?.name || '';
export const customerName = (o: Order, guestFallback = 'Guest Checkout') => {
  const name = customerRawName(o);
  if (!name) return guestFallback;
  return o.user ? name : `${name} (Guest)`;
};
export const customerEmail = (o: Order) => o.contact?.email || o.user?.email || o.guest?.email || 'N/A';
export const customerPhone = (o: Order) =>
  o.contact?.phone || o.shippingAddress?.phoneNumber || o.user?.phone || o.guest?.phone || '';
export const displayOrderCode = (o: Pick<Order, '_id' | 'orderNumber'>) => o.orderNumber || `#${o._id.substring(0, 8)}`;
export const formatOrderStatus = (status: string) => (status || 'pending').replace(/_/g, ' ');

export const statusBadge = (status: string) => {
  const s = (status || '').toLowerCase();
  if (s === 'delivered') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
  if (s === 'picked_up') return 'bg-emerald-600 text-white border border-emerald-700';
  if (s === 'shipped') return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20';
  if (s === 'processing') return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20';
  if (s === 'cancelled') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
  return 'bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30';
};

export const paymentBadge = (ps: string) => {
  const s = (ps || '').toLowerCase();
  if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
  if (s === 'refunded') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
  return 'bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700';
};

export const countStaleUnpaid = (orders: Order[], loadedAtMs: number, hours: number) => {
  if (!loadedAtMs) return 0;
  const cutoffMs = loadedAtMs - hours * 60 * 60 * 1000;
  return orders.filter(
    (o) =>
      o.status === 'pending' &&
      (o.paymentStatus || 'unpaid') === 'unpaid' &&
      new Date(o.createdAt).getTime() <= cutoffMs,
  ).length;
};

export interface OrderFilterCriteria {
  search: string;
  statusFilter: string;
  paymentFilter: PaymentFilterValue;
  shortfallOnly: boolean;
}

export const filterOrders = (
  orders: Order[],
  { search, statusFilter, paymentFilter, shortfallOnly }: OrderFilterCriteria,
) => {
  const normalizedSearch = search.trim().toLowerCase();
  const normalizedIdSearch = normalizedSearch.replace(/^#/, '');
  return orders.filter((o) => {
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
};
