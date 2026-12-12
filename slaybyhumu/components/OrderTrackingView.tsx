'use client';

import Link from 'next/link';
import { CreditCard, Loader2, Truck, Phone, Receipt } from 'lucide-react';
import { getOptimizedImageUrl } from '@/src/lib/images';
import { openCustomerReceipt } from '@/src/lib/customerReceipt';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';

export type TrackedOrder = {
  _id: string;
  orderNumber?: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  subtotal?: number;
  deliveryFee?: number;
  discountAmount?: number;
  couponCode?: string;
  totalAmount: number;
  processingFee?: number;
  chargedAmount?: number;
  customerName?: string;
  guest?: { name?: string };
  isClaimed?: boolean;
  createdAt: string;
  shippingAddress?: { address: string; city: string; region?: string; country: string; postalCode?: string; deliveryInstructions?: string };
  fulfillment?: { courierName?: string; courierPhone?: string; trackingNumber?: string };
  items: { quantity: number; price: number; product: { _id: string; name: string; images?: string[] } | null }[];
};

const STEPS = ['pending', 'processing', 'shipped', 'delivered'];

const formatGHS = (n: number) => `₵${Number(n || 0).toFixed(2)}`;

export default function OrderTrackingView({
  order,
  claimHref,
  onRetryPayment,
  retryingPayment = false,
  paymentError,
}: {
  order: TrackedOrder;
  claimHref?: string;
  onRetryPayment?: () => void;
  retryingPayment?: boolean;
  paymentError?: string;
}) {
  const { settings } = useStoreSettings();
  const cancelled = order.status === 'cancelled';
  const currentStep = Math.max(0, STEPS.indexOf(order.status === 'picked_up' ? 'delivered' : order.status));
  const showPayNow = Boolean(onRetryPayment && order.paymentStatus === 'unpaid' && !cancelled);

  const handlePrintReceipt = () => {
    openCustomerReceipt(
      {
        orderId: order._id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod || 'Paystack',
        customerName: order.customerName || order.guest?.name,
        shippingAddress: order.shippingAddress,
        fulfillment: order.fulfillment,
        items: order.items.map((item) => ({
          name: item.product?.name || 'Item no longer available',
          quantity: item.quantity,
          price: item.price,
        })),
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        discountAmount: order.discountAmount,
        couponCode: order.couponCode,
        processingFee: order.processingFee,
        chargedAmount: order.chargedAmount,
        totalAmount: order.totalAmount,
      },
      {
        storeName: settings.storeName,
        contactEmail: settings.contactEmail,
        contactPhone: settings.contactPhone,
      },
    );
  };

  return (
    <div className="bg-brand-panel border border-brand-text/5 rounded-3xl p-8 md:p-12 shadow-soft font-sans">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-xs tracking-widest uppercase text-brand-muted mb-2">Order</p>
          <h1 className="text-3xl font-serif font-bold tracking-tight font-mono">{order.orderNumber || order._id}</h1>
          <p className="text-sm text-brand-muted mt-1">
            Placed {new Date(order.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
          <button
            type="button"
            onClick={handlePrintReceipt}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-brand-text/15 hover:border-brand-accent hover:text-brand-accent text-xs font-medium uppercase tracking-wider text-brand-text transition-colors"
          >
            <Receipt className="w-3.5 h-3.5" />
            Print / Save Receipt
          </button>
          <span
            className={`px-4 py-1.5 rounded-full text-xs font-medium uppercase tracking-wider ${
              order.paymentStatus === 'paid'
                ? 'bg-emerald-500/10 text-emerald-600'
                : order.paymentStatus === 'refunded'
                ? 'bg-sky-500/10 text-sky-600'
                : 'bg-amber-500/10 text-amber-600'
            }`}
          >
            {order.paymentStatus}
          </span>
        </div>
      </div>

      {showPayNow && (
        <div className="mb-8 p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm">
            <p className="font-semibold text-amber-700 dark:text-amber-400">Payment not completed yet</p>
            <p className="text-xs text-brand-muted mt-1">
              Complete your Paystack payment to confirm your order and reserve your pieces.
            </p>
            {paymentError && <p className="text-xs text-rose-600 mt-1.5">{paymentError}</p>}
          </div>
          <button
            type="button"
            onClick={onRetryPayment}
            disabled={retryingPayment}
            className="btn-gold px-6 py-3 text-xs inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
          >
            {retryingPayment ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Redirecting...
              </>
            ) : (
              <>
                <CreditCard className="w-4 h-4" /> Complete Payment
              </>
            )}
          </button>
        </div>
      )}

      {cancelled ? (
        <p className="mb-10 p-4 rounded-2xl bg-rose-500/10 text-rose-600 text-sm">This order was cancelled.</p>
      ) : (
        <ol className="grid grid-cols-4 gap-2 mb-12" aria-label="Order progress">
          {STEPS.map((step, i) => (
            <li key={step} className="flex flex-col gap-2">
              <span className={`h-1.5 rounded-full ${i <= currentStep ? 'bg-brand-accent' : 'bg-brand-text/10'}`} />
              <span className={`text-xs capitalize ${i <= currentStep ? 'text-brand-text font-medium' : 'text-brand-muted'}`}>
                {step}
              </span>
            </li>
          ))}
        </ol>
      )}

      <ul className="divide-y divide-brand-text/5 mb-8">
        {order.items.map((item, idx) => (
          <li key={item.product?._id || idx} className="flex items-center gap-4 py-4">
            <div className="w-16 h-16 rounded-xl bg-brand-text/5 overflow-hidden shrink-0">
              {item.product?.images?.[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={getOptimizedImageUrl(item.product.images[0], 128)} alt="" className="w-full h-full object-cover" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{item.product?.name || 'Item no longer available'}</p>
              <p className="text-sm text-brand-muted tabular-nums">Qty {item.quantity}</p>
            </div>
            <p className="tabular-nums font-medium">{formatGHS(item.price * item.quantity)}</p>
          </li>
        ))}
      </ul>

      <dl className="space-y-2 text-sm mb-8">
        <div className="flex justify-between">
          <dt className="text-brand-muted">Subtotal</dt>
          <dd className="tabular-nums">
            {formatGHS(order.subtotal ?? Math.max(0, order.totalAmount + (order.discountAmount ?? 0) - (order.deliveryFee ?? 0)))}
          </dd>
        </div>
        {!!order.deliveryFee && (
          <div className="flex justify-between">
            <dt className="text-brand-muted">Delivery</dt>
            <dd className="tabular-nums">{formatGHS(order.deliveryFee)}</dd>
          </div>
        )}
        {!!order.discountAmount && order.discountAmount > 0 && (
          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
            <dt>Promo{order.couponCode ? ` (${order.couponCode})` : ''}</dt>
            <dd className="tabular-nums">-{formatGHS(order.discountAmount)}</dd>
          </div>
        )}
        {!!order.processingFee && (
          <div className="flex justify-between"><dt className="text-brand-muted">Processing fee</dt><dd className="tabular-nums">{formatGHS(order.processingFee)}</dd></div>
        )}
        <div className="flex justify-between font-semibold text-base pt-2 border-t border-brand-text/5">
          <dt>Total</dt><dd className="tabular-nums">{formatGHS(order.chargedAmount || order.totalAmount)}</dd>
        </div>
      </dl>

      {order.fulfillment &&
        (order.fulfillment.courierName || order.fulfillment.courierPhone || order.fulfillment.trackingNumber) && (
          <div className="mb-8 p-4 rounded-2xl bg-brand-bg border border-brand-text/10 text-sm space-y-1.5">
            <p className="text-xs tracking-widest uppercase text-brand-accent font-semibold flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" /> Dispatch &amp; Rider Details
            </p>
            {order.fulfillment.courierName && (
              <p className="font-medium text-brand-text">Courier: {order.fulfillment.courierName}</p>
            )}
            {order.fulfillment.courierPhone && (
              <p className="text-brand-muted flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-brand-accent" />
                <a href={`tel:${order.fulfillment.courierPhone.replace(/\s+/g, '')}`} className="font-mono hover:text-brand-accent underline">
                  {order.fulfillment.courierPhone}
                </a>
              </p>
            )}
            {order.fulfillment.trackingNumber && (
              <p className="text-xs text-brand-muted">
                Tracking Ref: <span className="font-mono font-semibold text-brand-text">{order.fulfillment.trackingNumber}</span>
              </p>
            )}
          </div>
        )}

      {order.shippingAddress && (
        <div className="text-sm mb-8">
          <p className="text-xs tracking-widest uppercase text-brand-muted mb-2">Delivering to</p>
          <p>{order.shippingAddress.address}</p>
          <p>{[order.shippingAddress.city, order.shippingAddress.region, order.shippingAddress.country].filter(Boolean).join(', ')}</p>
          {order.shippingAddress.deliveryInstructions && (
            <p className="text-brand-muted mt-1 whitespace-pre-line">{order.shippingAddress.deliveryInstructions}</p>
          )}
        </div>
      )}

      {claimHref && !order.isClaimed && (
        <div className="pt-6 border-t border-brand-text/10 text-sm">
          <Link href={claimHref} className="text-brand-accent font-medium hover:underline">
            Save this order to an account →
          </Link>
        </div>
      )}
    </div>
  );
}
