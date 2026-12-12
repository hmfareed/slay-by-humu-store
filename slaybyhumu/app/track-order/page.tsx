'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { API_URL } from '@/src/lib/api';
import OrderTrackingView, { TrackedOrder } from '@/components/OrderTrackingView';
import BrandLogo from '@/components/BrandLogo';

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(() => (searchParams.get('order') || '').trim().toUpperCase());
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/orders/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber: orderNumber.trim(), contact: email.trim() }),
      });
      const data = await res.json();
      if (res.ok) setOrder(data);
      else setError(data.message || 'No order matches those details');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none';

  return (
    <div className="min-h-screen bg-brand-bg px-4 py-20 md:py-28">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center mb-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
        >
          <BrandLogo variant="compact" size="drawer" highPriority />
        </Link>

        {order ? (
          <>
            <OrderTrackingView order={order} />
            <button
              type="button"
              onClick={() => setOrder(null)}
              className="mt-6 text-sm font-sans text-brand-muted hover:text-brand-text transition-colors"
            >
              ← Look up another order
            </button>
          </>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-brand-panel border border-brand-text/5 rounded-3xl p-8 md:p-12 shadow-soft font-sans space-y-8"
          >
            <div>
              <h1 className="text-3xl font-serif font-bold tracking-tight mb-2">Track your order</h1>
              <p className="text-sm text-brand-muted">
                Enter the order number from your confirmation and the email or phone number you used at checkout.
                You can also <Link href="/login?redirect=/account/orders" className="text-brand-accent hover:underline">log in</Link> to see your full order history.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="order-number" className="text-xs font-medium tracking-widest uppercase text-brand-muted">Order number</label>
              <input
                id="order-number"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className={`${inputClass} font-mono uppercase`}
                placeholder="SBH-XXXXXXXX"
                autoComplete="off"
                required
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="order-email" className="text-xs font-medium tracking-widest uppercase text-brand-muted">Email or phone number</label>
              <input
                id="order-email"
                type="text"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@example.com or 024 123 4567"
                required
              />
            </div>

            {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}

            <button type="submit" disabled={loading} className="btn-gold w-full shadow-soft disabled:opacity-60">
              {loading ? 'Looking up…' : 'Find my order'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-bg flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-brand-text/10 border-t-brand-accent rounded-full animate-spin" />
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
