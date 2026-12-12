import type { Types } from 'mongoose';
import { Order, Product, type IOrder, type IOrderItem } from './models';
import { notifyAdmins } from './notifications';

// Stock is taken when an order is paid, not when it is placed, so abandoned
// checkouts never hold stock. Placing an order only checks that enough is left
// (see buildOrderItems in orders.ts). Cancelling returns the stock.
//
// Each order line carries a `stockDeducted` flag. A line's flag is always
// claimed on the order before the product's stock moves, so two requests
// handling the same order (Paystack's webhook and the verify call often arrive
// together) can never take or return the same line twice.

type Line = Pick<IOrderItem, 'product' | 'quantity'> & { _id: Types.ObjectId };

// The order should hold stock once it is paid, until it is cancelled
const shouldHoldStock = (order: Pick<IOrder, 'status' | 'paymentStatus'>) =>
  order.status !== 'cancelled' && order.paymentStatus !== 'unpaid';

const setLineFlag = (orderId: Types.ObjectId, lineId: Types.ObjectId, from: boolean, to: boolean) =>
  Order.updateOne(
    { _id: orderId, items: { $elemMatch: { _id: lineId, stockDeducted: from ? true : { $ne: true } } } },
    { $set: { 'items.$.stockDeducted': to } },
  );

// Takes a line out of stock. Returns false only when there isn't enough stock.
async function takeLine(orderId: Types.ObjectId, line: Line) {
  const claimed = await setLineFlag(orderId, line._id, false, true);
  if (claimed.modifiedCount === 0) return true; // already taken by another request

  let taken;
  try {
    taken = await Product.updateOne(
      { _id: line.product, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity } },
    );
  } catch (error) {
    // Give the claim back, so a retry takes this line instead of skipping it
    await setLineFlag(orderId, line._id, true, false);
    throw error;
  }
  if (taken.modifiedCount === 1) return true;

  await setLineFlag(orderId, line._id, true, false);
  return false;
}

async function returnLine(orderId: Types.ObjectId, line: Line) {
  const claimed = await setLineFlag(orderId, line._id, true, false);
  if (claimed.modifiedCount === 0) return; // already returned by another request
  // A product deleted since the order simply has nothing to return to
  await Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity } });
}

// Brings an order's stock in line with its current status: takes stock for a
// paid, active order and returns it for a cancelled one. Safe to call after any
// change to an order's status or payment, as often as you like.
export async function syncOrderStock(orderId: Types.ObjectId | string) {
  const order = await Order.findById(orderId).select('orderNumber status paymentStatus items stockTracked stockShortfall').lean();
  if (!order || !order.stockTracked) return;

  const holding = shouldHoldStock(order);
  let shortfall = false;

  for (const item of order.items as Line[] & IOrderItem[]) {
    if (holding && !item.stockDeducted) {
      if (!(await takeLine(order._id, item))) shortfall = true;
    } else if (!holding && item.stockDeducted) {
      await returnLine(order._id, item);
    }
  }

  if (shortfall !== !!order.stockShortfall) {
    await Order.updateOne({ _id: order._id }, { $set: { stockShortfall: shortfall } });
  }
  if (shortfall && !order.stockShortfall) {
    await notifyAdmins(
      'Paid order is short on stock ⚠️',
      `Order ${order.orderNumber || order._id} was paid, but some items sold out before the payment arrived. Restock them or arrange a refund.`,
    );
  }
}
