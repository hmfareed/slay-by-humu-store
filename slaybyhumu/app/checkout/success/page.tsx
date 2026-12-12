'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, XCircle, Loader2, Receipt } from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { findGuestOrder } from '@/src/lib/guestOrders';
import { trackPurchase } from '@/src/lib/analytics';
import { openCustomerReceipt, type CustomerReceiptData } from '@/src/lib/customerReceipt';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { useCartStore } from '@/src/store/cartStore';
import { motion } from 'framer-motion';

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const reference = searchParams.get('reference') || searchParams.get('trxref');

  const [verifyStatus, setStatus] = useState<'verifying' | 'success' | 'failed'>('verifying');
  const [verifyMessage, setMessage] = useState('');
  // Without a reference there is nothing to verify
  const status = reference ? verifyStatus : 'failed';
  const message = reference ? verifyMessage : 'No payment reference found.';
  const [orderId, setOrderId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [guestToken, setGuestToken] = useState('');
  const [isGuestOrder, setIsGuestOrder] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<CustomerReceiptData | null>(null);
  const clearCart = useCartStore((s) => s.clearCart);
  const { settings } = useStoreSettings();

  useEffect(() => {
    if (!reference) return;

    const verify = async () => {
      try {
        const res = await fetch(`${API_URL}/payments/verify/${encodeURIComponent(reference)}`);

        const data = await res.json();

        if (res.ok) {
          setStatus('success');
          const id = data.order?._id || '';
          setOrderId(id);
          setOrderNumber(data.order?.orderNumber || '');
          setIsGuestOrder(!!data.order?.isGuest);
          if (data.order?.isGuest && id) {
            setGuestToken(findGuestOrder(id)?.token || '');
          }
          if (data.order) {
            const rawItems: Array<{ name?: string; quantity?: number; price?: number }> = Array.isArray(data.order.items)
              ? data.order.items
              : [];
            setReceiptOrder({
              orderId: id,
              orderNumber: data.order.orderNumber || '',
              createdAt: data.order.createdAt,
              status: data.order.status || 'processing',
              paymentStatus: data.order.paymentStatus || 'paid',
              paymentMethod: data.order.paymentMethod || 'Paystack',
              paymentReference: reference,
              shippingAddress: data.order.deliveryLocation
                ? {
                    city: data.order.deliveryLocation.city,
                    region: data.order.deliveryLocation.region,
                    country: data.order.deliveryLocation.country,
                  }
                : undefined,
              items: rawItems.map((item) => ({
                name: item.name || 'Item',
                quantity: Number(item.quantity) || 1,
                price: Number(item.price) || 0,
              })),
              subtotal: data.order.subtotal,
              deliveryFee: data.order.deliveryFee,
              discountAmount: data.order.discountAmount,
              couponCode: data.order.couponCode,
              processingFee: data.order.processingFee,
              chargedAmount: data.order.chargedAmount,
              totalAmount: Number(data.order.totalAmount) || 0,
            });
          }
          if (id) {
            trackPurchase({
              orderId: id,
              orderNumber: data.order?.orderNumber || '',
              value: Number(data.order?.totalAmount) || 0,
            });
          }
          clearCart();
          setMessage('Your payment was received successfully. Your order is now being processed.');
        } else {
          setStatus('failed');
          setMessage(data.message || 'Payment verification failed.');
        }
      } catch {
        setStatus('failed');
        setMessage('Network error while verifying payment.');
      }
    };

    verify();
  }, [reference, clearCart]);

  return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="bg-brand-panel border border-brand-text/5 rounded-3xl p-12 max-w-lg w-full text-center shadow-soft"
      >
        {status === 'verifying' && (
          <>
            <Loader2 className="w-16 h-16 text-brand-accent mx-auto mb-6 animate-spin" />
            <h1 className="text-2xl font-serif font-bold mb-2">Verifying Payment...</h1>
            <p className="text-brand-muted font-sans text-sm">Please wait while we confirm your transaction.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', delay: 0.2 }}
            >
              <CheckCircle2 className="w-20 h-20 text-emerald-500 mx-auto mb-6" />
            </motion.div>
            <h1 className="text-3xl font-serif font-bold mb-3 tracking-tight">Payment Successful!</h1>
            <p className="text-brand-muted font-sans text-sm mb-2">{message}</p>
            {orderNumber && (
              <p className="font-sans text-sm mb-1">
                Order number: <span className="font-mono font-semibold tracking-wide">{orderNumber}</span>
              </p>
            )}
            {reference && (
              <p className="text-xs font-mono text-brand-muted mb-8">Ref: {reference}</p>
            )}
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              {orderId && (
                <Link
                  href={guestToken ? `/track-order/${guestToken}` : isGuestOrder ? '/track-order' : '/account/orders'}
                  className="btn-gold px-8 py-3 text-sm shadow-soft"
                >
                  Track Order
                </Link>
              )}
              <Link
                href="/products"
                className="px-8 py-3 bg-brand-text/5 hover:bg-brand-text/10 rounded-full text-sm font-sans font-medium transition-colors"
              >
                Continue Shopping
              </Link>
            </div>
            {receiptOrder && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    openCustomerReceipt(receiptOrder, {
                      storeName: settings.storeName,
                      contactEmail: settings.contactEmail,
                      contactPhone: settings.contactPhone,
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-brand-text/15 hover:border-brand-accent hover:text-brand-accent text-xs font-sans font-medium uppercase tracking-widest transition-colors"
                >
                  <Receipt className="w-4 h-4" />
                  Print / Save Receipt
                </button>
              </div>
            )}
            {guestToken && (
              <div className="mt-8 pt-6 border-t border-brand-text/10 font-sans text-sm">
                <p className="text-brand-muted mb-3">
                  Save your order number. Create an account or log in to keep this order in your order history.
                </p>
                <Link
                  href={`/login?claim=${orderId}&redirect=/account/orders`}
                  className="text-brand-accent font-medium hover:underline"
                >
                  Save this order to an account →
                </Link>
              </div>
            )}
          </>
        )}

        {status === 'failed' && (
          <>
            <XCircle className="w-20 h-20 text-rose-500 mx-auto mb-6" />
            <h1 className="text-3xl font-serif font-bold mb-3 tracking-tight">Payment Failed</h1>
            <p className="text-brand-muted font-sans text-sm mb-8">{message}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/checkout" className="btn-gold px-8 py-3 text-sm shadow-soft">
                Try Again
              </Link>
              <Link
                href="/"
                className="px-8 py-3 bg-brand-text/5 hover:bg-brand-text/10 rounded-full text-sm font-sans font-medium transition-colors"
              >
                Go Home
              </Link>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-brand-accent animate-spin" />
      </div>
    }>
      <PaymentSuccessContent />
    </Suspense>
  );
}
