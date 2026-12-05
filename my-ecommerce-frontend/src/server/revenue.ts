// What counts as revenue: money the store actually received and keeps.
// An order counts when it is paid and not cancelled. Refunded orders have
// paymentStatus 'refunded', and a cancelled order that was paid is owed a
// refund, so neither counts.

type OrderLike = { paymentStatus?: string; status?: string };

export const isRevenueOrder = (order: OrderLike | null | undefined): boolean =>
  !!order && order.paymentStatus === 'paid' && order.status !== 'cancelled';

// For Order.find / $match on order documents
export const REVENUE_MATCH = { paymentStatus: 'paid', status: { $ne: 'cancelled' } };

// Aggregation condition for an order referenced as `prefix` ('$' for the
// current document, '$$o.' for a $filter variable named o)
export const revenueCond = (prefix = '$') => ({
  $and: [
    { $eq: [`${prefix}paymentStatus`, 'paid'] },
    { $ne: [`${prefix}status`, 'cancelled'] },
  ],
});
