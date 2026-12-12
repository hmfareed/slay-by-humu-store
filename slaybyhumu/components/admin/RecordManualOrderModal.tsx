'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Search,
  Truck,
  Store,
  Loader2,
  CheckCircle2,
  Copy,
  Check,
  MessageCircle,
  Receipt,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { GHANA_REGIONS } from '@/src/lib/checkout';
import { findRegionRate } from '@/src/lib/storeSettings';
import { getEffectivePrice } from '@/src/lib/pricing';
import { customerWhatsappLink } from '@/src/lib/contact';
import ProductThumbnail from '@/components/admin/ProductThumbnail';

interface CatalogProduct {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  stock: number;
  isSoldOut?: boolean;
  images?: string[];
  category?: string | { name: string };
}

interface SelectedLine {
  product: CatalogProduct;
  quantity: number;
}

export interface CreatedManualOrderResult<TOrder = unknown> {
  order: TOrder;
  trackingPath: string;
}

interface RecordManualOrderModalProps<TOrder> {
  open: boolean;
  onClose: () => void;
  onCreated: (result: CreatedManualOrderResult<TOrder>) => void;
}

const PAYMENT_METHODS = ['Mobile Money', 'Cash', 'Bank Transfer', 'WhatsApp Order'] as const;

export default function RecordManualOrderModal<TOrder extends { _id: string; orderNumber?: string; totalAmount: number }>({
  open,
  onClose,
  onCreated,
}: RecordManualOrderModalProps<TOrder>) {
  const { settings: storeSettings } = useStoreSettings();

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const [lines, setLines] = useState<SelectedLine[]>([]);

  // Customer & fulfillment fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [region, setRegion] = useState('Greater Accra');
  const [city, setCity] = useState('Accra');
  const [address, setAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState('');
  const [deliveryFeeTouched, setDeliveryFeeTouched] = useState(false);

  // Payment & notes
  const [paymentMethod, setPaymentMethod] = useState<string>('Mobile Money');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'unpaid'>('paid');
  const [status, setStatus] = useState<'pending' | 'processing' | 'shipped' | 'picked_up' | 'delivered'>('processing');
  const [discountInput, setDiscountInput] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Post-save success state
  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
    customerName: string;
    customerPhone: string;
    trackingPath: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Load products whenever modal opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      setLoadingProducts(true);
      try {
        const res = await fetch(`${API_URL}/products`, { cache: 'no-store' });
        if (!active || !res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data)) {
          setProducts(data);
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoadingProducts(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  const handleResetAndClose = useCallback(() => {
    setLines([]);
    setProductQuery('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setFulfillmentType('delivery');
    setRegion('Greater Accra');
    setCity('Accra');
    setAddress('');
    setDeliveryInstructions('');
    setDeliveryFeeInput('');
    setDeliveryFeeTouched(false);
    setPaymentMethod('Mobile Money');
    setPaymentStatus('paid');
    setStatus('processing');
    setDiscountInput('');
    setAdminNotes('');
    setErrorMsg('');
    setCreatedOrder(null);
    setCopiedLink(false);
    onClose();
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) handleResetAndClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, handleResetAndClose]);

  const availableProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products
      .filter((p) => !p.isSoldOut && p.stock > 0)
      .filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [products, productQuery]);

  const addProductLine = (product: CatalogProduct) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product._id === product._id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((l) =>
          l.product._id === product._id ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    if (errorMsg) setErrorMsg('');
  };

  const updateLineQty = (productId: string, delta: number) => {
    setLines((prev) =>
      prev
        .map((l) => {
          if (l.product._id !== productId) return l;
          const next = l.quantity + delta;
          if (next <= 0) return null;
          return { ...l, quantity: Math.min(next, l.product.stock) };
        })
        .filter((l): l is SelectedLine => l !== null),
    );
  };

  const removeLine = (productId: string) => {
    setLines((prev) => prev.filter((l) => l.product._id !== productId));
  };

  const suggestedDeliveryFee = useMemo(() => {
    if (fulfillmentType === 'pickup') return 0;
    const rate = findRegionRate(storeSettings.deliveryRegions, region);
    return rate ? Number(rate.fee) || 0 : 0;
  }, [fulfillmentType, storeSettings.deliveryRegions, region]);

  const effectiveDeliveryFee = useMemo(() => {
    if (!deliveryFeeTouched) return suggestedDeliveryFee;
    const parsed = Number(deliveryFeeInput);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [deliveryFeeTouched, deliveryFeeInput, suggestedDeliveryFee]);

  const subtotal = useMemo(
    () =>
      parseFloat(
        lines
          .reduce((sum, l) => sum + getEffectivePrice(l.product) * l.quantity, 0)
          .toFixed(2),
      ),
    [lines],
  );

  const discountAmount = useMemo(() => {
    const parsed = Number(discountInput);
    if (!discountInput.trim() || !Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(Math.round(parsed * 100) / 100, subtotal + effectiveDeliveryFee);
  }, [discountInput, subtotal, effectiveDeliveryFee]);

  const grandTotal = parseFloat(Math.max(0, subtotal + effectiveDeliveryFee - discountAmount).toFixed(2));

  const handleSwitchFulfillment = (next: 'delivery' | 'pickup') => {
    setFulfillmentType(next);
    setDeliveryFeeTouched(false);
    setDeliveryFeeInput('');
    if (paymentStatus === 'paid') {
      setStatus(next === 'pickup' ? 'picked_up' : 'processing');
    }
  };

  const handleSwitchPaymentStatus = (next: 'paid' | 'unpaid') => {
    setPaymentStatus(next);
    if (next === 'unpaid') {
      setStatus('pending');
    } else {
      setStatus(fulfillmentType === 'pickup' ? 'picked_up' : 'processing');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      setErrorMsg('Select at least one wig or product to record.');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Enter the customer name.');
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg('Enter the customer phone number.');
      return;
    }
    if (fulfillmentType === 'delivery' && (!city.trim() || !address.trim())) {
      setErrorMsg('Enter the delivery city and street/landmark address.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_URL}/admin/orders/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: lines.map((l) => ({ product: l.product._id, quantity: l.quantity })),
          customer: {
            name: customerName.trim(),
            phone: customerPhone.trim(),
            email: customerEmail.trim() || undefined,
          },
          fulfillmentType,
          shippingAddress:
            fulfillmentType === 'delivery'
              ? {
                  region,
                  city: city.trim(),
                  address: address.trim(),
                  deliveryInstructions: deliveryInstructions.trim() || undefined,
                }
              : undefined,
          deliveryInstructions:
            fulfillmentType === 'pickup' ? deliveryInstructions.trim() || undefined : undefined,
          deliveryFee: effectiveDeliveryFee,
          discountAmount,
          paymentMethod,
          paymentStatus,
          status,
          adminNotes: adminNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Could not record manual order.');
        return;
      }

      const order = data.order as TOrder;
      const trackingPath = String(data.trackingPath || '');
      onCreated({ order, trackingPath });
      setCreatedOrder({
        orderNumber: order.orderNumber || `#${order._id.slice(-8).toUpperCase()}`,
        totalAmount: order.totalAmount,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        trackingPath,
      });
    } catch {
      setErrorMsg('Network error while saving manual order.');
    } finally {
      setSubmitting(false);
    }
  };

  const fullTrackingUrl =
    createdOrder && typeof window !== 'undefined'
      ? `${window.location.origin}${createdOrder.trackingPath}`
      : createdOrder?.trackingPath || '';

  const handleCopyTracking = async () => {
    if (!fullTrackingUrl) return;
    try {
      await navigator.clipboard.writeText(fullTrackingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const whatsappReceiptUrl = createdOrder
    ? customerWhatsappLink(
        createdOrder.customerPhone,
        `Hi ${createdOrder.customerName}, thank you for shopping with ${storeSettings.storeName}! Your order ${createdOrder.orderNumber} (₵${createdOrder.totalAmount.toFixed(2)}) has been recorded.\n\nTrack your order here:\n${fullTrackingUrl}`,
      )
    : null;

  const inputClass =
    'w-full px-3.5 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 text-zinc-900 dark:text-white text-sm transition-all';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !submitting && handleResetAndClose()}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 12 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-manual-order-title"
            className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#121212] rounded-2xl p-6 sm:p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#C5A059]/15 text-[#C5A059] flex items-center justify-center">
                  <Receipt size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <h2 id="record-manual-order-title" className="font-serif text-xl font-bold text-zinc-900 dark:text-white">
                    {createdOrder ? 'Order Recorded' : 'Record Manual Order'}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {createdOrder
                      ? 'Stock and revenue have been updated automatically.'
                      : 'Log WhatsApp, Instagram DM, or walk-in sales and auto-deduct stock.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && handleResetAndClose()}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {createdOrder ? (
              <div className="space-y-5 py-2">
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-5 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="font-mono text-lg font-bold text-zinc-900 dark:text-white">
                    {createdOrder.orderNumber}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    Recorded for <span className="font-semibold">{createdOrder.customerName}</span> · Total{' '}
                    <span className="font-mono font-semibold">₵{createdOrder.totalAmount.toFixed(2)}</span>
                  </p>
                </div>

                <div className="space-y-2">
                  <label className={labelClass}>Customer Tracking Link</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={fullTrackingUrl}
                      className={inputClass + ' font-mono text-xs'}
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyTracking()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold uppercase tracking-wider shrink-0 hover:opacity-90"
                    >
                      {copiedLink ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      {copiedLink ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  {whatsappReceiptUrl && (
                    <a
                      href={whatsappReceiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold uppercase tracking-wider transition-colors"
                    >
                      <MessageCircle size={15} />
                      Send Receipt on WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#C5A059] hover:bg-[#b08d4b] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {errorMsg && (
                  <div role="alert" className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {errorMsg}
                  </div>
                )}

                {/* 1. Pick Products */}
                <div className="space-y-3">
                  <label className={labelClass}>1. Select Products</label>
                  <div className="relative">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder="Search in-stock wigs to add..."
                      className={inputClass + ' pl-9'}
                    />
                  </div>

                  {/* Quick product picker list */}
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/70 bg-zinc-50/40 dark:bg-zinc-900/40">
                    {loadingProducts ? (
                      <div className="p-4 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
                        <Loader2 size={14} className="animate-spin text-[#C5A059]" /> Loading catalog...
                      </div>
                    ) : availableProducts.length === 0 ? (
                      <p className="p-4 text-center text-xs text-zinc-500">No matching in-stock products found.</p>
                    ) : (
                      availableProducts.slice(0, 20).map((p) => {
                        const unitPrice = getEffectivePrice(p);
                        const inOrder = lines.find((l) => l.product._id === p._id);
                        return (
                          <div
                            key={p._id}
                            className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ProductThumbnail src={p.images?.[0]} name={p.name} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{p.name}</p>
                                <p className="text-[11px] text-zinc-500 font-mono">
                                  ₵{unitPrice.toFixed(2)} · Stock: {p.stock}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(inOrder && inOrder.quantity >= p.stock)}
                              onClick={() => addProductLine(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C5A059]/15 text-[#A8853F] dark:text-[#C5A059] hover:bg-[#C5A059] hover:text-white text-[11px] font-semibold transition-colors disabled:opacity-40 shrink-0"
                            >
                              <Plus size={12} /> {inOrder ? `Added (${inOrder.quantity})` : 'Add'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Selected items */}
                  {lines.length > 0 && (
                    <div className="rounded-xl border border-[#C5A059]/30 bg-[#C5A059]/5 p-3 space-y-2">
                      {lines.map((line) => {
                        const unitPrice = getEffectivePrice(line.product);
                        return (
                          <div key={line.product._id} className="flex items-center justify-between gap-3 text-xs">
                            <span className="font-medium text-zinc-900 dark:text-white truncate flex-1">
                              {line.product.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateLineQty(line.product._id, -1)}
                                className="w-6 h-6 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center"
                                aria-label="Decrease quantity"
                              >
                                <Minus size={11} />
                              </button>
                              <span className="w-6 text-center font-mono font-semibold">{line.quantity}</span>
                              <button
                                type="button"
                                disabled={line.quantity >= line.product.stock}
                                onClick={() => updateLineQty(line.product._id, 1)}
                                className="w-6 h-6 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center disabled:opacity-40"
                                aria-label="Increase quantity"
                              >
                                <Plus size={11} />
                              </button>
                            </div>
                            <span className="font-mono font-semibold w-20 text-right tabular-nums text-zinc-900 dark:text-white">
                              ₵{(unitPrice * line.quantity).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeLine(line.product._id)}
                              className="p-1 text-zinc-400 hover:text-rose-500"
                              aria-label="Remove item"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. Customer Info */}
                <div className="space-y-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <label className={labelClass}>2. Customer Details</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Customer full name *"
                      className={inputClass}
                    />
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Phone / WhatsApp (e.g. 024 123 4567) *"
                      className={inputClass + ' font-mono'}
                    />
                  </div>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email (optional — links to account & sends receipt)"
                    className={inputClass}
                  />
                </div>

                {/* 3. Fulfillment Type */}
                <div className="space-y-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <label className={labelClass}>3. Delivery or Walk-In Pickup</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchFulfillment('delivery')}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border transition-all ${
                        fulfillmentType === 'delivery'
                          ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-950 border-transparent'
                          : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <Truck size={14} /> Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchFulfillment('pickup')}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border transition-all ${
                        fulfillmentType === 'pickup'
                          ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-950 border-transparent'
                          : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <Store size={14} /> Walk-In / Pickup
                    </button>
                  </div>

                  {fulfillmentType === 'delivery' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        aria-label="Delivery region"
                        value={region}
                        onChange={(e) => {
                          setRegion(e.target.value);
                          setDeliveryFeeTouched(false);
                          setDeliveryFeeInput('');
                        }}
                        className={inputClass}
                      >
                        {GHANA_REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City / Town *"
                        className={inputClass}
                      />
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street address / Landmark *"
                        className={inputClass + ' sm:col-span-2'}
                      />
                    </div>
                  )}

                  <input
                    type="text"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder={
                      fulfillmentType === 'pickup'
                        ? 'Pickup note (optional)'
                        : 'Delivery instructions (optional)'
                    }
                    className={inputClass}
                  />
                </div>

                {/* 4. Payment, Discount & Status */}
                <div className="space-y-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <label className={labelClass}>4. Payment &amp; Status</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <span className="block text-[11px] text-zinc-500 mb-1">Payment Method</span>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className={inputClass}
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500 mb-1">Payment Status</span>
                      <select
                        value={paymentStatus}
                        onChange={(e) => handleSwitchPaymentStatus(e.target.value as 'paid' | 'unpaid')}
                        className={inputClass}
                      >
                        <option value="paid">Paid (Deducts Stock)</option>
                        <option value="unpaid">Unpaid (Reserve Later)</option>
                      </select>
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500 mb-1">Order Status</span>
                      <select
                        value={status}
                        onChange={(e) =>
                          setStatus(e.target.value as 'pending' | 'processing' | 'shipped' | 'picked_up' | 'delivered')
                        }
                        className={inputClass}
                      >
                        <option value="pending">Pending</option>
                        <option value="processing">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="picked_up">Picked Up</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] text-zinc-500 mb-1">Delivery Fee (₵)</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={deliveryFeeTouched ? deliveryFeeInput : String(suggestedDeliveryFee)}
                        onChange={(e) => {
                          setDeliveryFeeTouched(true);
                          setDeliveryFeeInput(e.target.value);
                        }}
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500 mb-1">Discount (₵, optional)</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                        placeholder="0.00"
                        className={inputClass + ' font-mono'}
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    maxLength={500}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Private staff note (e.g. MTN MoMo Ref #88421, Instagram DM)"
                    className={inputClass}
                  />
                </div>

                {/* Live Total Summary */}
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between text-zinc-500">
                    <span>Items Subtotal</span>
                    <span className="font-mono">₵{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500">
                    <span>Delivery Fee</span>
                    <span className="font-mono">₵{effectiveDeliveryFee.toFixed(2)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Discount</span>
                      <span className="font-mono">-₵{discountAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-zinc-900 dark:text-white pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <span>Order Total</span>
                    <span className="font-mono text-[#C5A059]">₵{grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    disabled={submitting}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || lines.length === 0}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#C5A059] hover:bg-[#b08d4b] text-white rounded-xl text-xs font-semibold uppercase tracking-wider disabled:opacity-50"
                  >
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
                    {submitting ? 'Recording...' : 'Record Order'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
