// app/checkout/page.tsx
'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useCartStore } from '@/src/store/cartStore';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '@/components/ThemeToggle';
import BrandLogo from '@/components/BrandLogo';
import { useNotification } from '@/src/context/NotificationContext';
import { useAuth } from '@/src/context/AuthContext';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { API_URL } from '@/src/lib/api';
import { SITE_NAME } from '@/src/lib/site';
import { whatsappLink } from '@/src/lib/contact';
import { DEFAULT_CLOSED_MESSAGE, computeDeliveryFee, findRegionRate } from '@/src/lib/storeSettings';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import FreeDeliveryProgress from '@/components/FreeDeliveryProgress';
import { saveGuestOrder } from '@/src/lib/guestOrders';
import { trackInitiateCheckout } from '@/src/lib/analytics';
import { getVisitorId } from '@/src/lib/visits';
import { computeCouponDiscount, normalizeCouponCode, type CouponType } from '@/src/lib/coupons';
import { Tag, X, Loader2 } from 'lucide-react';
import CheckoutDetailsForm, { type CheckoutFormValues } from '@/components/CheckoutDetailsForm';
import {
  CHECKOUT_COUNTRY,
  firstError,
  matchRegion,
  normalizeCheckout,
  validateCheckout,
  type CheckoutErrors,
  type CheckoutField,
} from '@/src/lib/checkout';

type SavedAddress = {
  _id: string;
  name: string;
  phone: string;
  region: string;
  city: string;
  street: string;
  gpsAddress?: string;
  isDefault: boolean;
};

type Profile = { name?: string; email?: string; phone?: string; hasOrders?: boolean };

type AppliedCoupon = {
  code: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  summary: string;
};

const EMPTY_FORM: CheckoutFormValues = { name: '', email: '', phone: '', region: '', city: '', address: '', instructions: '' };

// Field order on the page, for focusing the first problem
const FIELD_ORDER: CheckoutField[] = ['name', 'phone', 'email', 'region', 'city', 'address', 'instructions'];

const toDetails = (v: CheckoutFormValues) =>
  normalizeCheckout({
    contact: { name: v.name, email: v.email, phone: v.phone },
    delivery: { region: v.region, city: v.city, address: v.address, instructions: v.instructions },
  });

const addressFields = (a: SavedAddress): Partial<CheckoutFormValues> => ({
  region: matchRegion(a.region),
  city: a.city || '',
  address: a.street || '',
});

export default function CheckoutPage() {
  const { showNotification } = useNotification();
  const { isLoggedIn, user } = useAuth();
  const { settings: storeSettings } = useStoreSettings();
  const brand = storeSettings.storeName || SITE_NAME;
  const isStoreClosed = !storeSettings.storeOpen;

  const [form, setForm] = useState<CheckoutFormValues>(EMPTY_FORM);
  // Fields the customer has typed in; prefilled values never overwrite these
  const edited = useRef<Set<CheckoutField>>(new Set());
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<CheckoutErrors>({});

  // Registered customers: what was filled in from their account
  // The account whose saved details have been loaded; until then the form waits
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null);
  const [contactPrefilled, setContactPrefilled] = useState(false);
  const [isReturningCustomer, setIsReturningCustomer] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [saveToProfile, setSaveToProfile] = useState(false);

  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string;
    orderNumber?: string;
    guestToken?: string;
    fingerprint: string;
  } | null>(null);

  const cartItems = useCartStore((state) => state.items);
  const totalPrice = useCartStore((state) => state.getTotalPrice());
  const checkoutTracked = useRef(false);

  useEffect(() => {
    if (checkoutTracked.current || cartItems.length === 0) return;
    checkoutTracked.current = true;
    const itemCount = cartItems.reduce((acc, i) => acc + i.quantity, 0);
    trackInitiateCheckout({ value: totalPrice, itemCount });
  }, [cartItems, totalPrice]);

  // Fill in values the customer hasn't typed over yet
  const prefill = useCallback((values: Partial<CheckoutFormValues>) => {
    setForm((prev) => {
      const next = { ...prev };
      for (const [key, value] of Object.entries(values) as [CheckoutField, string | undefined][]) {
        if (value && !edited.current.has(key)) next[key] = value;
      }
      return next;
    });
  }, []);

  // The name and email this device already knows show up straight away
  const cachedName = user?.name;
  const cachedEmail = user?.email;
  useEffect(() => {
    prefill({ name: cachedName, email: cachedEmail });
  }, [cachedName, cachedEmail, prefill]);

  // Then the full profile (phone) and saved delivery addresses
  useEffect(() => {
    const accountId = user?._id;
    if (!accountId) return;
    let cancelled = false;
    (async () => {
      try {
        const [meRes, addrRes] = await Promise.all([
          fetch(`${API_URL}/users/me`, { cache: 'no-store' }),
          fetch(`${API_URL}/addresses`, { cache: 'no-store' }),
        ]);
        const me: Profile | null = meRes.ok ? await meRes.json() : null;
        const addrs: SavedAddress[] = addrRes.ok ? await addrRes.json() : [];
        if (cancelled) return;

        const list = Array.isArray(addrs) ? addrs : [];
        const chosen = list.find((a) => a.isDefault) || list[0];
        setSavedAddresses(list);

        prefill({ name: me?.name, email: me?.email, phone: me?.phone || chosen?.phone });
        setContactPrefilled(!!me);
        setIsReturningCustomer(Boolean(me?.hasOrders));
        if (chosen) {
          setSelectedAddressId(chosen._id);
          prefill(addressFields(chosen));
        }
        // Offer to remember details the profile doesn't have yet
        setSaveToProfile(!chosen || !me?.phone);
      } catch {
        // Not fatal: the customer can still fill the form in
        if (!cancelled) setIsReturningCustomer(false);
      } finally {
        if (!cancelled) setProfileLoadedFor(accountId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?._id, prefill]);
  const loadingProfile = !!user?._id && profileLoadedFor !== user._id;

  const details = useMemo(() => toDetails(form), [form]);
  const selectedRegionRate = useMemo(
    () => findRegionRate(storeSettings.deliveryRegions, details.delivery.region),
    [storeSettings.deliveryRegions, details.delivery.region],
  );
  const rawRegionFee = selectedRegionRate ? selectedRegionRate.fee : 0;
  const deliveryFee = computeDeliveryFee(rawRegionFee, totalPrice, storeSettings.freeDeliveryThreshold);
  const deliveryWaivedByThreshold = Boolean(selectedRegionRate && rawRegionFee > 0 && deliveryFee === 0);

  // Promo code discount: recomputes live if cart subtotal or selected region changes
  const activeCoupon =
    appliedCoupon && totalPrice >= appliedCoupon.minOrderAmount ? appliedCoupon : null;
  const discountAmount = activeCoupon
    ? computeCouponDiscount(
        {
          type: activeCoupon.type,
          value: activeCoupon.value,
          maxDiscount: activeCoupon.maxDiscount,
        },
        totalPrice,
        deliveryFee,
      )
    : 0;

  // Paystack Ghana fee: 1.95% (no flat fee for GHS).
  // Matches server formula in /api/payments/initialize: chargedAmount = orderTotal / (1 - 0.0195)
  const PAYSTACK_RATE = 0.0195;
  const orderTotal = parseFloat(Math.max(0, totalPrice + deliveryFee - discountAmount).toFixed(2));
  const grandTotal = parseFloat((orderTotal / (1 - PAYSTACK_RATE)).toFixed(2));
  const paystackFee = parseFloat((grandTotal - orderTotal).toFixed(2));

  const handleApplyCoupon = async () => {
    const normalized = normalizeCouponCode(couponInput);
    if (!normalized) {
      setCouponError('Enter a promo code');
      return;
    }
    setApplyingCoupon(true);
    setCouponError('');
    try {
      const res = await fetch(`${API_URL}/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: normalized,
          subtotal: totalPrice,
          deliveryFee,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCouponError(data.message || 'Promo code could not be applied');
        return;
      }
      setAppliedCoupon({
        code: data.code,
        type: data.type,
        value: data.value,
        maxDiscount: data.maxDiscount ?? null,
        minOrderAmount: data.minOrderAmount ?? 0,
        summary: data.summary,
      });
      setCouponInput(data.code);
      showNotification(`Promo code ${data.code} applied (${data.summary})`, 'success');
    } catch {
      setCouponError('Network error while checking promo code');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
  };

  const clientErrors = useMemo(() => {
    const base = validateCheckout(details);
    if (!base.region && details.delivery.region && !selectedRegionRate) {
      base.region = `Delivery is not currently available in ${details.delivery.region}. Please choose an available region.`;
    }
    return base;
  }, [details, selectedRegionRate]);
  const errors: CheckoutErrors = showErrors ? { ...serverErrors, ...clientErrors } : {};

  const handleChange = (field: CheckoutField, value: string) => {
    edited.current.add(field);
    setServerErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handlePatch = (patch: Partial<CheckoutFormValues>) => {
    for (const key of Object.keys(patch) as CheckoutField[]) edited.current.add(key);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  // Choosing a saved address (or "a new address") replaces the delivery fields
  const handleSelectAddress = (id: string) => {
    setSelectedAddressId(id);
    const chosen = savedAddresses.find((a) => a._id === id);
    for (const key of ['region', 'city', 'address'] as const) edited.current.delete(key);
    setForm((prev) => ({ ...prev, ...(chosen ? addressFields(chosen) : { region: '', city: '', address: '' }) }));
  };

  const selectedAddress = savedAddresses.find((a) => a._id === selectedAddressId);
  // The saved address's GPS code still applies only while its location is unchanged
  const gpsCode =
    selectedAddress?.gpsAddress &&
    details.delivery.address === selectedAddress.street.trim() &&
    details.delivery.city === selectedAddress.city.trim() &&
    details.delivery.region === matchRegion(selectedAddress.region)
      ? selectedAddress.gpsAddress
      : '';

  const focusFirstError = (errs: CheckoutErrors) => {
    const field = FIELD_ORDER.find((f) => errs[f]);
    if (field) document.getElementById(`checkout-${field}`)?.focus();
  };

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0 || loading) return;
    if (isStoreClosed) {
      showNotification(storeSettings.closedMessage || DEFAULT_CLOSED_MESSAGE, 'error');
      return;
    }

    const isGuest = !isLoggedIn;

    if (Object.keys(clientErrors).length > 0) {
      setShowErrors(true);
      showNotification(firstError(clientErrors) || 'Please check your details', 'error');
      focusFirstError(clientErrors);
      return;
    }

    setLoading(true);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    try {
      const { contact, delivery } = details;
      const orderItemsPayload = cartItems.map(item => ({ product: item.product._id, quantity: item.quantity }));
      const shippingAddress = {
        address: delivery.address,
        city: delivery.city,
        region: delivery.region,
        country: CHECKOUT_COUNTRY,
        postalCode: gpsCode,
        phoneNumber: contact.phone,
        deliveryInstructions: delivery.instructions,
      };
      const profileOptions = isGuest ? {} : { saveToProfile, addressId: selectedAddressId || undefined };
      const appliedCode = activeCoupon?.code || undefined;
      const fingerprint = JSON.stringify({ isGuest, contact, shippingAddress, deliveryFee, couponCode: appliedCode, items: orderItemsPayload, ...profileOptions });

      let activeOrderId = pendingOrder?.fingerprint === fingerprint ? pendingOrder.orderId : '';
      let activeGuestToken = pendingOrder?.fingerprint === fingerprint ? pendingOrder.guestToken : undefined;

      // 1. Create the order (server prices items from the database) unless retrying the exact same checkout
      if (!activeOrderId) {
        const orderRes = await fetch(`${API_URL}/orders`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contact,
            shippingAddress,
            paymentMethod: 'Paystack',
            items: orderItemsPayload,
            ...(appliedCode ? { couponCode: appliedCode } : {}),
            ...profileOptions,
            visitorId: getVisitorId(),
          }),
        });

        const orderData = await orderRes.json();

        if (!orderRes.ok) {
          if (orderData.errors) {
            setServerErrors(orderData.errors);
            setShowErrors(true);
            focusFirstError(orderData.errors);
          }
          showNotification(orderData.message || 'Failed to create order', 'error');
          setLoading(false);
          return;
        }

        activeOrderId = orderData.order._id;
        activeGuestToken = orderData.guestToken;

        setPendingOrder({
          orderId: activeOrderId,
          orderNumber: orderData.order.orderNumber,
          guestToken: activeGuestToken,
          fingerprint,
        });

        // Keep the guest's order access token on this device for payment + tracking
        if (isGuest && activeGuestToken) {
          saveGuestOrder({
            orderId: activeOrderId,
            orderNumber: orderData.order.orderNumber,
            token: activeGuestToken,
          });
        }

        if (orderData.profile?.message) {
          showNotification(orderData.profile.message, orderData.profile.saved ? 'info' : 'error');
        } else if (orderData.profile?.saved) {
          showNotification('Your profile has been updated', 'success');
        }
      }

      // 2. Initialize Paystack payment
      const paystackRes = await fetch(`${API_URL}/payments/initialize`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: activeOrderId,
          ...(isGuest ? { guestToken: activeGuestToken } : {}),
        }),
      });

      const paystackData = await paystackRes.json();

      if (!paystackRes.ok) {
        showNotification(paystackData.message || 'Failed to initialize payment', 'error');
        setLoading(false);
        return;
      }

      // 3. Show premium loading screen, then redirect to Paystack
      setRedirecting(true);
      setTimeout(() => {
        window.location.href = paystackData.authorization_url;
      }, 2200);

    } catch (error) {
      console.error('Order error:', error);
      showNotification('Network error. Please try again.', 'error');
      setLoading(false);
    }
  };

  // ── Premium Payment Loading Overlay ──────────────────────────────────
  if (redirecting) {
    return (
      <AnimatePresence>
        <motion.div
          key="payment-loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[999] bg-brand-bg flex flex-col items-center justify-center px-6"
        >
          {/* Background glow */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand-accent/10 rounded-full blur-[120px]" />
          </div>

          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="relative z-10 flex flex-col items-center text-center max-w-sm"
          >
            {/* Animated lock icon */}
            <div className="relative mb-10">
              <motion.div
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                className="w-24 h-24 rounded-full bg-brand-accent flex items-center justify-center shadow-2xl shadow-brand-accent/40"
              >
                <svg className="w-11 h-11 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </motion.div>
              {/* Ripple rings */}
              {[0, 1].map((i) => (
                <motion.div
                  key={i}
                  className="absolute inset-0 rounded-full border-2 border-brand-accent/30"
                  animate={{ scale: [1, 1.8], opacity: [0.6, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.9, ease: 'easeOut' }}
                />
              ))}
            </div>

            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter mb-3 text-brand-text">
              Preparing your payment
            </h2>
            <p className="text-brand-muted font-sans font-light text-base mb-12">
              You&apos;re being securely redirected to complete your order.
            </p>

            {/* Step indicators */}
            <div className="w-full space-y-4 mb-12">
              {[
                { label: 'Order secured', delay: 0 },
                { label: 'Details encrypted', delay: 0.5 },
                { label: 'Connecting to payment gateway', delay: 1.0 },
              ].map((step) => (
                <motion.div
                  key={step.label}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: step.delay, duration: 0.4 }}
                  className="flex items-center gap-4"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: step.delay + 0.2, type: 'spring', stiffness: 300 }}
                    className="w-6 h-6 rounded-full bg-brand-accent/15 border border-brand-accent/40 flex items-center justify-center flex-shrink-0"
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: step.delay + 0.4 }}
                      className="w-2 h-2 rounded-full bg-brand-accent"
                    />
                  </motion.div>
                  <span className="text-sm font-sans text-brand-muted font-light tracking-wide">{step.label}</span>
                </motion.div>
              ))}
            </div>

            {/* Order total pill */}
            <div className="bg-brand-panel border border-brand-text/10 rounded-2xl px-8 py-4 flex items-center gap-4 shadow-soft">
              <span className="text-brand-muted text-xs font-sans uppercase tracking-widest">Order Total</span>
              <span className="text-brand-accent font-bold text-xl font-sans">₵{grandTotal.toFixed(2)}</span>
            </div>

            {/* Powered by Paystack */}
            <p className="mt-8 text-[11px] text-brand-muted/60 font-sans tracking-wide">
              Secured by Paystack · 256-bit SSL Encryption
            </p>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-md"
        >
          {/* Bag icon */}
          <div className="w-24 h-24 rounded-full bg-brand-panel border border-brand-text/10 flex items-center justify-center mx-auto mb-8 shadow-soft">
            <svg className="w-10 h-10 text-brand-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </div>

          <h2 className="text-3xl font-bold tracking-tight mb-3 text-brand-text">Your bag is empty</h2>
          <p className="text-brand-muted font-sans font-light text-base mb-10 leading-relaxed">
            Looks like you haven&apos;t added anything yet.<br />
            Browse our collection and find your perfect piece.
          </p>

          <Link href="/products" className="btn-gold inline-flex items-center gap-3 px-10 py-4 shadow-soft text-sm">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16l-4-4m0 0l4-4m-4 4h18" />
            </svg>
            Continue Shopping
          </Link>
        </motion.div>
      </div>
    );
  }

  const firstName = (user?.name || '').trim().split(/\s+/)[0];

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* Luxury Navbar */}
      <nav className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-2.5 md:py-3 flex justify-between items-center">
          <Link
            href="/"
            className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
          >
            <BrandLogo variant="compact" size="nav" alt={brand} highPriority />
          </Link>
          
          <div className="flex gap-6 md:gap-10 text-[15px] font-sans font-medium tracking-wide items-center">
            <Link href="/" className="hover:text-brand-accent transition-colors hidden md:block">Home</Link>
            <Link href="/products" className="hover:text-brand-accent transition-colors">Shop</Link>
            <Link href="/cart" className="hover:text-brand-accent transition-colors hidden md:block">Cart</Link>
            <Link href={isLoggedIn ? '/account' : '/login?redirect=/checkout'} className="hover:text-brand-accent transition-colors hidden md:block">Account</Link>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-10 md:py-16 relative">
        <div className="absolute top-0 right-0 w-[30rem] h-[30rem] bg-brand-accent/5 rounded-full blur-[150px] -z-10 pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 md:mb-12"
        >
          <h1 className="text-4xl md:text-5xl font-bold tracking-tighter mb-2">Checkout</h1>
          <p className="text-brand-muted font-sans">Just a few details and you&apos;re done.</p>
        </motion.div>

        {isStoreClosed && (
          <div
            role="alert"
            className="mb-8 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-5 font-sans flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="font-semibold text-brand-text text-base">Checkout is temporarily paused</p>
              <p className="text-sm text-brand-muted mt-1">{storeSettings.closedMessage || DEFAULT_CLOSED_MESSAGE}</p>
            </div>
            <a
              href={whatsappLink(undefined, storeSettings.contactPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-accent text-white text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition-opacity"
            >
              Contact us on WhatsApp
            </a>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-16 gap-y-10">
          {/* Contact + delivery details */}
          <div className="lg:col-span-7">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="bg-brand-panel p-5 sm:p-8 md:p-10 border border-brand-text/5 shadow-soft rounded-3xl"
            >
              {isLoggedIn ? (
                <div className="mb-8 rounded-2xl bg-brand-accent/10 border border-brand-accent/20 px-4 py-3 font-sans text-sm" role="status">
                  {loadingProfile ? (
                    <span className="flex items-center gap-2 text-brand-muted">
                      <span className="w-4 h-4 border-2 border-brand-accent/30 border-t-brand-accent rounded-full animate-spin" />
                      Loading your saved details…
                    </span>
                  ) : (
                    <span className="text-brand-text">
                      {firstName ? (
                        <>
                          {isReturningCustomer ? 'Welcome back' : 'Welcome'}, <strong>{firstName}</strong>.{' '}
                        </>
                      ) : null}
                      We&apos;ve filled in your saved details. Check them and change anything you need.
                    </span>
                  )}
                </div>
              ) : (
                <div className="mb-8 rounded-2xl bg-brand-text/5 border border-brand-text/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-sans">
                  <p className="text-sm text-brand-muted">
                    <span className="font-medium text-brand-text">Checking out as a guest.</span> No account needed.
                  </p>
                  <Link href="/login?redirect=/checkout" className="text-sm font-medium text-brand-accent hover:underline whitespace-nowrap">
                    Have an account? Log in
                  </Link>
                </div>
              )}

              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  handlePlaceOrder();
                }}
              >
                <CheckoutDetailsForm
                  values={form}
                  errors={errors}
                  onChange={handleChange}
                  onPatch={handlePatch}
                  isLoggedIn={isLoggedIn}
                  loadingProfile={loadingProfile}
                  contactPrefilled={contactPrefilled}
                  deliveryPrefilled={savedAddresses.length > 0}
                  savedAddresses={savedAddresses.map((a) => ({
                    _id: a._id,
                    label: `${a.street}, ${a.city}${a.isDefault ? ' (default)' : ''}`,
                  }))}
                  selectedAddressId={selectedAddressId}
                  onSelectAddress={handleSelectAddress}
                  saveToProfile={saveToProfile}
                  onSaveToProfileChange={setSaveToProfile}
                  allowedRegions={storeSettings.deliveryRegions}
                />
                {/* Lets the keyboard's Go/Enter key place the order */}
                <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
                  Proceed to Payment
                </button>
              </form>
            </motion.div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-5">
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="bg-brand-panel text-brand-text p-10 md:p-14 sticky top-32 rounded-3xl shadow-soft border border-brand-text/5"
            >
              <h2 className="text-3xl font-bold mb-10 tracking-tight">Order Summary</h2>

              <div className="space-y-8 mb-10 max-h-[35vh] overflow-y-auto pr-2 custom-scrollbar">
                {cartItems.map((item) => (
                  <div key={item.product._id} className="flex justify-between items-center text-sm font-sans font-light">
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-20 bg-brand-text/5 overflow-hidden rounded-xl flex-shrink-0">
                        {item.product.images?.[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl
                          <img src={getOptimizedImageUrl(item.product.images[0], 256)} alt={item.product.name} className="w-full h-full object-cover dark:mix-blend-normal mix-blend-multiply" />
                        ) : null}
                      </div>
                      <span className="max-w-[140px] truncate text-base leading-snug">
                        <span className="font-medium text-lg block truncate mb-1">{item.product.name}</span>
                        <span className="text-brand-accent font-medium">× {item.quantity}</span>
                      </span>
                    </div>
                    <PriceDisplay
                      price={item.product.price}
                      salePrice={item.product.salePrice}
                      quantity={item.quantity}
                      size="sm"
                      showBadge={false}
                      className="justify-end"
                      priceClassName="text-lg"
                    />
                  </div>
                ))}
              </div>

              {/* Free Delivery Threshold Progress */}
              <FreeDeliveryProgress subtotal={totalPrice} className="mb-6" />

              {/* Promo Code Box */}
              <div className="border-t border-brand-text/10 pt-6 mb-6 font-sans">
                {activeCoupon ? (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate">
                          {activeCoupon.code}
                        </p>
                        <p className="text-[11px] text-brand-muted truncate">{activeCoupon.summary}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="p-1.5 rounded-full text-brand-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                      aria-label="Remove promo code"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label htmlFor="checkout-promo-code" className="block text-xs uppercase tracking-widest text-brand-muted font-medium">
                      Promo Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="checkout-promo-code"
                        type="text"
                        maxLength={32}
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          if (couponError) setCouponError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleApplyCoupon();
                          }
                        }}
                        placeholder="Enter code (e.g. SLAY10)"
                        className="flex-1 min-w-0 px-4 py-2.5 bg-brand-bg border border-brand-text/15 rounded-xl text-sm font-mono uppercase tracking-wider text-brand-text placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-brand-muted/70 focus:outline-none focus:border-brand-accent"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyCoupon()}
                        disabled={applyingCoupon || !couponInput.trim()}
                        className="px-5 py-2.5 rounded-xl bg-brand-text text-brand-bg text-xs font-semibold uppercase tracking-widest hover:opacity-90 transition-opacity disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0"
                      >
                        {applyingCoupon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        {applyingCoupon ? 'Checking' : 'Apply'}
                      </button>
                    </div>
                    {couponError && (
                      <p role="alert" className="text-xs text-rose-500 font-medium">
                        {couponError}
                      </p>
                    )}
                    {appliedCoupon && !activeCoupon && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {appliedCoupon.code} requires a minimum subtotal of ₵{appliedCoupon.minOrderAmount.toFixed(2)}.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="border-t border-brand-text/10 pt-8 mb-10 space-y-4">
                {/* Subtotal */}
                <div className="flex justify-between text-base font-sans text-brand-muted">
                  <span>Subtotal</span>
                  <span>₵{totalPrice.toFixed(2)}</span>
                </div>
                {/* Region delivery fee */}
                <div className="flex justify-between text-base font-sans text-brand-muted">
                  <span>
                    Delivery
                    {selectedRegionRate ? (
                      <span className="text-xs ml-1.5 opacity-80">({selectedRegionRate.region})</span>
                    ) : null}
                  </span>
                  <span>
                    {selectedRegionRate ? (
                      deliveryWaivedByThreshold ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="line-through opacity-50 text-xs">₵{rawRegionFee.toFixed(2)}</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Free</span>
                        </span>
                      ) : deliveryFee > 0 ? (
                        `₵${deliveryFee.toFixed(2)}`
                      ) : (
                        'Free'
                      )
                    ) : (
                      'Select region'
                    )}
                  </span>
                </div>
                {/* Promo discount */}
                {activeCoupon && discountAmount > 0 && (
                  <div className="flex justify-between text-base font-sans text-emerald-600 dark:text-emerald-400 font-medium">
                    <span>Promo ({activeCoupon.code})</span>
                    <span>-₵{discountAmount.toFixed(2)}</span>
                  </div>
                )}
                {/* Paystack processing fee — paid by customer */}
                <div className="flex justify-between text-sm font-sans text-brand-muted">
                  <span className="flex items-center gap-1.5">
                    Processing Fee
                    <span
                      title="Paystack charges a 1.95% transaction fee which is added to your order total."
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-brand-muted/40 text-[10px] cursor-help"
                    >
                      ?
                    </span>
                  </span>
                  <span>₵{paystackFee.toFixed(2)}</span>
                </div>
                {/* Grand total */}
                <div className="flex justify-between text-3xl font-sans font-medium tracking-tight border-t border-brand-text/10 pt-4">
                  <span>Total</span>
                  <span>₵{grandTotal.toFixed(2)}</span>
                </div>
                {storeSettings.estimatedDeliveryTime && (
                  <p className="text-xs font-sans text-brand-muted pt-1">
                    Estimated delivery: {storeSettings.estimatedDeliveryTime}
                  </p>
                )}
              </div>

              {/* Combined Payment Button */}
              <button
                onClick={handlePlaceOrder}
                disabled={loading || loadingProfile || isStoreClosed}
                className="w-full btn-gold py-5 text-xl tracking-wide disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
              >
                {isStoreClosed ? (
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    Store Temporarily Closed
                  </span>
                ) : loading ? (
                  <span className="relative z-10 flex items-center justify-center gap-3">
                    <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    Processing...
                  </span>
                ) : (
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                    Proceed to Payment
                  </span>
                )}
                <div className="absolute inset-0 bg-white/20 transform -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out" />
              </button>

              <div className="mt-8 flex justify-center items-center gap-3 text-brand-muted text-xs font-sans">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                <span>Secure SSL Encrypted Checkout</span>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
