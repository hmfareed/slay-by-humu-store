import { Schema, model, models, type Model, type Types } from 'mongoose';

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'picked_up', 'delivered', 'cancelled'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded'] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface IOrderItem {
  _id?: Types.ObjectId;
  product: Types.ObjectId;
  quantity: number;
  price: number;
  // Whether this line's quantity is currently taken out of the product's stock
  // (see src/server/stock.ts)
  stockDeducted?: boolean;
}

export interface IShippingAddress {
  address: string;
  city: string;
  region?: string;
  country: string;
  // Ghana Post GPS code, when known. Older orders always have one.
  postalCode?: string;
  phoneNumber?: string;
  deliveryInstructions?: string;
}

// The customer's details as they were when the order was placed. Orders keep
// this copy so that later profile edits never change a past order.
export interface IOrderContact {
  name: string;
  email?: string;
  phone: string;
}

export interface IOrderFulfillment {
  courierName?: string;
  courierPhone?: string;
  trackingNumber?: string;
}

export interface IOrder {
  _id: Types.ObjectId;
  user?: Types.ObjectId | null;
  items: IOrderItem[];
  // Product items subtotal before delivery fee (optional for older orders)
  subtotal?: number;
  // Server-computed delivery fee for the order's region at checkout time
  deliveryFee?: number;
  // Server-computed promo code discount (snapshot at order creation)
  discountAmount?: number;
  couponCode?: string;
  couponId?: Types.ObjectId | null;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  shippingAddress: IShippingAddress;
  contact?: IOrderContact;
  paystackReference?: string | null;
  // The Paystack processing fee (1.95%) added on top and paid by the customer
  processingFee: number;
  // The gross amount charged to the customer (totalAmount + processingFee)
  chargedAmount: number;
  // Human-friendly order number shown to customers (e.g. SBH-7K3F9QXM)
  orderNumber?: string;
  // Contact details for guest (no-account) orders
  guest?: { name?: string; email?: string; phone?: string };
  isGuest: boolean;
  // SHA-256 hash of the guest's order access token (raw token is never stored)
  accessTokenHash?: string;
  // The random visitor ID of the browser the order was placed from, so the
  // admin Visitors page can name a guest buyer's visits (see src/server/visits.ts)
  visitorId?: string;
  // Orders placed since stock tracking began. Older orders never touch stock,
  // because the stock counts already reflect them.
  stockTracked?: boolean;
  // Paid, but at least one line could not be taken from stock because it sold
  // out between checkout and payment. An admin has to restock or refund.
  stockShortfall?: boolean;
  // Set when Paystack confirms payment and cleared once the customer and admins
  // have been told, so a retried webhook finishes the job without repeating it.
  paymentConfirmationPending?: boolean;
  // Courier/rider details entered by an admin when dispatching the order
  fulfillment?: IOrderFulfillment;
  // Private internal staff notes (never exposed to customers; select: false)
  adminNotes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        stockDeducted: { type: Boolean, default: false },
      },
    ],
    subtotal: { type: Number },
    deliveryFee: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, trim: true, uppercase: true, index: true },
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
    totalAmount: { type: Number, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid' },
    paymentMethod: { type: String, default: 'Paystack' },
    shippingAddress: {
      address: { type: String, required: true },
      city: { type: String, required: true },
      region: { type: String, trim: true },
      country: { type: String, required: true },
      postalCode: { type: String, default: '' },
      phoneNumber: { type: String, required: false },
      deliveryInstructions: { type: String, trim: true },
    },
    contact: {
      name: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      phone: { type: String, trim: true },
    },
    paystackReference: { type: String, sparse: true },
    processingFee: { type: Number, default: 0 },
    chargedAmount: { type: Number, default: 0 },
    orderNumber: { type: String, unique: true, sparse: true },
    guest: {
      name: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      phone: { type: String, trim: true },
    },
    isGuest: { type: Boolean, default: false },
    accessTokenHash: { type: String, select: false, index: true },
    visitorId: { type: String, select: false, index: { sparse: true } },
    stockTracked: { type: Boolean, default: false },
    stockShortfall: { type: Boolean, default: false },
    paymentConfirmationPending: { type: Boolean },
    fulfillment: {
      courierName: { type: String, trim: true, default: '' },
      courierPhone: { type: String, trim: true, default: '' },
      trackingNumber: { type: String, trim: true, default: '' },
    },
    adminNotes: { type: String, trim: true, select: false, default: '' },
  },
  { timestamps: true },
);

// Every order must belong to either a registered user or a guest we can reach
// (by email or phone)
orderSchema.pre('validate', function () {
  if (this.paystackReference === null) {
    this.paystackReference = undefined;
  }
  if (!this.user && !(this.guest && (this.guest.email || this.guest.phone))) {
    this.invalidate('guest', 'Guest orders require an email address or phone number');
  }
});

export const Order: Model<IOrder> = (models.Order as Model<IOrder>) || model<IOrder>('Order', orderSchema);
