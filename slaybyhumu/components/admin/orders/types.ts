export interface OrderItemProduct {
  _id?: string;
  name?: string;
  images?: string[];
}

export interface OrderFulfillment {
  courierName?: string;
  courierPhone?: string;
  trackingNumber?: string;
}

export interface Order {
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

export const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'picked_up', 'delivered', 'cancelled'] as const;
export type PaymentFilterValue = 'all' | 'paid' | 'unpaid' | 'refunded';
