// What counts as revenue: money the store actually received and keeps.
// An order counts when it is paid and not cancelled. Refunded orders have
// paymentStatus 'refunded', and a cancelled order that was paid is owed a
// refund, so neither counts.

const isRevenueOrder = (order) =>
  !!order && order.paymentStatus === 'paid' && order.status !== 'cancelled';

// For Order.find / $match on order documents
const REVENUE_MATCH = { paymentStatus: 'paid', status: { $ne: 'cancelled' } };

// Aggregation condition for an order referenced as `prefix` ('$' for the
// current document, '$$o.' for a $filter variable named o)
const revenueCond = (prefix = '$') => ({
  $and: [
    { $eq: [`${prefix}paymentStatus`, 'paid'] },
    { $ne: [`${prefix}status`, 'cancelled'] },
  ],
});

module.exports = { isRevenueOrder, REVENUE_MATCH, revenueCond };
