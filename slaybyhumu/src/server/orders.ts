import type { Types } from 'mongoose';
import { HttpError, isObjectId } from './http';
import { Product, type IOrder, type IOrderItem } from './models';
import { getEffectivePrice } from './pricing';

export const MAX_QTY_PER_ITEM = 50;

type RequestedItem = { product?: unknown; quantity?: unknown };

// Build order line items from product IDs + quantities, ALWAYS pricing from the DB.
// Client-supplied prices are ignored to prevent price tampering.
export const buildOrderItems = async (requested: RequestedItem[]) => {
  // Merge duplicate product lines
  const qtyById = new Map<string, number>();
  for (const item of requested) {
    const id = String(item?.product ?? '');
    const qty = Number(item?.quantity);
    if (!isObjectId(id)) throw new HttpError(400, 'Invalid product in order');
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      throw new HttpError(400, 'Invalid quantity in order');
    }
    qtyById.set(id, (qtyById.get(id) || 0) + qty);
  }

  const products = await Product.find({ _id: { $in: [...qtyById.keys()] } }).select('name price salePrice isSoldOut stock');
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  const orderItems: IOrderItem[] = [];
  let totalAmount = 0;
  for (const [id, quantity] of qtyById) {
    const product = byId.get(id);
    if (!product) throw new HttpError(400, 'One or more products are no longer available');
    if (product.isSoldOut || product.stock <= 0) throw new HttpError(400, `${product.name} is sold out`);
    // Checked here so customers hear about it before paying. Stock is only
    // taken once the order is paid (see stock.ts).
    if (quantity > product.stock) {
      throw new HttpError(400, `Only ${product.stock} of ${product.name} left. Please lower the quantity.`);
    }
    // Charge the active sale price when there is one
    const unitPrice = getEffectivePrice(product);
    totalAmount += unitPrice * quantity;
    orderItems.push({ product: product._id, quantity, price: unitPrice });
  }

  return { orderItems, totalAmount: parseFloat(totalAmount.toFixed(2)) };
};

type PopulatedProduct = { _id: Types.ObjectId; name?: string; images?: string[] } | null;

// Public-safe view of an order for guest tracking (no internal fields)
export const toTrackingView = (order: IOrder) => {
  const hasFulfillment = Boolean(
    order.fulfillment?.courierName ||
      order.fulfillment?.courierPhone ||
      order.fulfillment?.trackingNumber,
  );
  return {
    _id: order._id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee ?? 0,
    discountAmount: order.discountAmount ?? 0,
    couponCode: order.couponCode || undefined,
    totalAmount: order.totalAmount,
    processingFee: order.processingFee,
    chargedAmount: order.chargedAmount,
    shippingAddress: order.shippingAddress,
    fulfillment: hasFulfillment
      ? {
          courierName: order.fulfillment?.courierName || '',
          courierPhone: order.fulfillment?.courierPhone || '',
          trackingNumber: order.fulfillment?.trackingNumber || '',
        }
      : undefined,
    guest: order.guest ? { name: order.guest.name } : undefined,
    customerName: order.contact?.name || order.guest?.name || undefined,
    isClaimed: !!order.user,
    createdAt: order.createdAt,
    items: order.items.map((i) => {
      const product = i.product as unknown as PopulatedProduct;
      return {
        quantity: i.quantity,
        price: i.price,
        product: product ? { _id: product._id, name: product.name, images: (product.images || []).slice(0, 1) } : null,
      };
    }),
  };
};

export const TOKEN_REGEX = /^[a-f\d]{64}$/i;
