// app/checkout/page.tsx
'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useCartStore } from '@/src/store/cartStore';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useNotification } from '@/src/context/NotificationContext';
import { useAuth } from '@/src/context/AuthContext';
import { API_URL } from '@/src/lib/api';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import { saveGuestOrder } from '@/src/lib/guestOrders';

export default function CheckoutPage() {
  const { showNotification } = useNotification();
  const { token } = useAuth();
  const [guestContact, setGuestContact] = useState({ name: '', email: '' });
  const [shippingAddress, setShippingAddress] = useState({
    address: '',
    city: '',
    country: 'Ghana',
    postalCode: '',
    phoneNumber: '',
  });
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string;
    orderNumber?: string;
    guestToken?: string;
    fingerprint: string;
  } | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);

  // (Removed manual Mobile Money state)

  // Address Autocomplete state
  const [addressSuggestions, setAddressSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const cartItems = useCartStore((state) => state.items);
  const clearCart = useCartStore((state) => state.clearCart);
  const totalPrice = useCartStore((state) => state.getTotalPrice());

  // Paystack Ghana fee: 1.95% (no flat fee for GHS).
  // We pass the fee to the customer so the store always nets the full product total.
  // Formula: grossTotal = productTotal / (1 - 0.0195)
  const PAYSTACK_RATE = 0.0195;
  const paystackFee = parseFloat((totalPrice * PAYSTACK_RATE / (1 - PAYSTACK_RATE)).toFixed(2));
  const grandTotal = parseFloat((totalPrice + paystackFee).toFixed(2));

  // Fetch saved addresses and auto-fill default
  useEffect(() => {
    if (!token) return;
    const fetchDefault = async () => {
      try {
        const res = await fetch(`${API_URL}/addresses`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const addrs = await res.json();
          setSavedAddresses(addrs);
          const defaultAddr = addrs.find((a: any) => a.isDefault) || addrs[0];
          if (defaultAddr) {
            setShippingAddress({
              address: `${defaultAddr.street}, ${defaultAddr.region}`,
              city: defaultAddr.city,
              country: 'Ghana',
              postalCode: defaultAddr.gpsAddress || '',
              phoneNumber: '',
            });
          }
        }
      } catch { /* silent */ }
    };
    fetchDefault();
  }, [token]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setShippingAddress({
      ...shippingAddress,
      [name]: value,
    });

    if (name === 'address') {
      setIsTyping(true);
      if (value.length > 2) {
        debouncedFetchSuggestions(value);
      } else {
        setAddressSuggestions([]);
        setShowSuggestions(false);
      }
    }
  };

  // Debounced address search
  const debouncedFetchSuggestions = (() => {
    let timeoutId: NodeJS.Timeout;
    return (query: string) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(async () => {
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&countrycodes=gh&limit=5`);
          const data = await res.json();
          setAddressSuggestions(data);
          setShowSuggestions(true);
        } catch (error) {
          console.error("Failed to fetch address suggestions:", error);
        } finally {
          setIsTyping(false);
        }
      }, 500);
    };
  })();

  const selectSuggestion = (suggestion: any) => {
    const city = suggestion.address?.city || suggestion.address?.town || suggestion.address?.village || suggestion.address?.state_district || '';
    setShippingAddress(prev => ({
      ...prev,
      address: suggestion.display_name,
      city: city
    }));
    setShowSuggestions(false);
    setAddressSuggestions([]);
  };

  // Handle address input and autocomplete...
  // (Manual Mobile Money handler removed)

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) return;

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const isGuest = !token;

    if (isGuest) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(guestContact.email.trim());
      if (!guestContact.name.trim() || !emailOk) {
        showNotification('Please enter your full name and a valid email address', 'error');
        return;
      }
    }

    if (!shippingAddress.address || !shippingAddress.city || !shippingAddress.postalCode || !shippingAddress.phoneNumber) {
      showNotification('Please fill in all shipping details, including your phone number', 'error');
      return;
    }

    setLoading(true);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const orderItemsPayload = cartItems.map(item => ({ product: item.product._id, quantity: item.quantity }));
      const guestPayload = isGuest
        ? { name: guestContact.name.trim(), email: guestContact.email.trim(), phone: shippingAddress.phoneNumber }
        : undefined;
      const fingerprint = JSON.stringify({
        isGuest,
        guest: guestPayload ? { ...guestPayload, email: guestPayload.email.toLowerCase() } : null,
        shippingAddress,
        items: orderItemsPayload,
      });

      let activeOrderId = pendingOrder?.fingerprint === fingerprint ? pendingOrder.orderId : '';
      let activeGuestToken = pendingOrder?.fingerprint === fingerprint ? pendingOrder.guestToken : undefined;

      // 1. Create the order (server prices items from the database) unless retrying the exact same checkout
      if (!activeOrderId) {
        const orderRes = await fetch(`${API_URL}/orders`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            shippingAddress,
            paymentMethod: 'Paystack',
            items: orderItemsPayload,
            ...(isGuest ? { guest: guestPayload } : {}),
          }),
        });

        const orderData = await orderRes.json();

        if (!orderRes.ok) {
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
            createdAt: Date.now(),
          });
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

  if (orderSuccess) {
    return (
      <div className="min-h-screen bg-brand-bg text-brand-text flex items-center justify-center p-6 overflow-hidden relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-[80%] bg-brand-accent/5 blur-[150px] pointer-events-none -z-10" />

        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="bg-brand-panel  p-16 rounded-3xl shadow-soft border border-brand-text/5 text-center max-w-xl mx-auto relative z-10"
        >
          {/* Subtle Confetti/Glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1/2 bg-brand-accent/10 blur-[100px] pointer-events-none" />

          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
            className="w-24 h-24 bg-brand-accent text-white rounded-full flex items-center justify-center mx-auto mb-10 shadow-xl shadow-brand-accent/30"
          >
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </motion.div>

          <h1 className="text-5xl font-bold mb-4 tracking-tighter">Order Confirmed.</h1>
          <p className="text-brand-muted text-xl mb-8 font-sans font-light">Your bespoke items are being prepared for dispatch.</p>
          
          <div className="bg-brand-bg/50 py-4 px-6 rounded-2xl mb-12 flex items-center justify-between border border-brand-text/5 font-sans">
            <span className="text-sm text-brand-muted uppercase tracking-widest font-medium">Order Ref</span>
            <span className="font-mono text-brand-text font-medium tracking-wider text-xl">{orderId.slice(-8).toUpperCase()}</span>
          </div>
          
          <Link 
            href="/"
            className="btn-primary w-full block text-lg py-5 tracking-wide shadow-soft"
          >
            Return to Collection
          </Link>
        </motion.div>
      </div>
    );
  }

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
              ].map((step, i) => (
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

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* Luxury Navbar */}
      <nav className="sticky top-0 z-50 bg-brand-bg  border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-5 flex justify-between items-center">
          <Link href="/" className="text-3xl font-bold tracking-tighter">
            Slay by Humu
            <span className="text-brand-accent">.</span>
          </Link>
          
          <div className="flex gap-6 md:gap-10 text-[15px] font-sans font-medium tracking-wide items-center">
            <Link href="/" className="hover:text-brand-accent transition-colors hidden md:block">Home</Link>
            <Link href="/products" className="hover:text-brand-accent transition-colors">Shop</Link>
            <Link href="/cart" className="hover:text-brand-accent transition-colors hidden md:block">Cart</Link>
            <Link href={token ? '/account' : '/login?redirect=/checkout'} className="hover:text-brand-accent transition-colors hidden md:block">Account</Link>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-24 md:py-32 relative">
        <div className="absolute top-0 right-0 w-[30rem] h-[30rem] bg-brand-accent/5 rounded-full blur-[150px] -z-10 pointer-events-none" />

        <motion.h1 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-5xl md:text-6xl font-bold mb-16 tracking-tighter"
        >
          Checkout
        </motion.h1>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-16 gap-y-16">
          {/* Shipping Form */}
          <div className="lg:col-span-7">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="bg-brand-panel p-10 md:p-14 border border-brand-text/5 shadow-soft rounded-3xl"
            >
              <h2 className="text-3xl font-bold mb-12 tracking-tight">Delivery Details</h2>
              
              {!token && (
                <div className="mb-12 space-y-8">
                  <div className="bg-brand-text/5 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 border border-brand-text/10">
                    <div>
                      <h3 className="font-serif font-bold text-lg mb-1 text-brand-text">Checking out as a guest</h3>
                      <p className="text-brand-muted text-sm font-sans">Have an account? Log in to use your saved addresses.</p>
                    </div>
                    <Link href="/login?redirect=/checkout" className="btn-secondary py-3 px-6 whitespace-nowrap text-xs">
                      Log In
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-12 font-sans">
                    <div className="flex flex-col gap-2">
                      <label htmlFor="guest-name" className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                        Full Name
                      </label>
                      <input
                        id="guest-name"
                        type="text"
                        name="name"
                        autoComplete="name"
                        value={guestContact.name}
                        onChange={(e) => setGuestContact({ ...guestContact, name: e.target.value })}
                        className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                        placeholder="e.g. Ama Mensah"
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label htmlFor="guest-email" className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                        Email
                      </label>
                      <input
                        id="guest-email"
                        type="email"
                        name="email"
                        autoComplete="email"
                        inputMode="email"
                        value={guestContact.email}
                        onChange={(e) => setGuestContact({ ...guestContact, email: e.target.value })}
                        className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                        placeholder="you@example.com"
                        required
                      />
                      <p className="text-xs text-brand-muted">For your Paystack receipt and to look up your order later.</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-12 font-sans">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                    Street Address
                  </label>
                  <input
                    type="text"
                    name="address"
                    value={shippingAddress.address}
                    onChange={handleInputChange}
                    className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                    placeholder="e.g. 123 Main St"
                    required
                  />

                  {/* Autocomplete Dropdown */}
                  <AnimatePresence>
                    {showSuggestions && addressSuggestions.length > 0 && (
                      <motion.ul 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute z-50 w-full bg-brand-panel border border-brand-text/10 shadow-soft rounded-2xl mt-2 overflow-hidden max-h-60 overflow-y-auto"
                      >
                        {addressSuggestions.map((suggestion, idx) => (
                          <li 
                            key={idx}
                            onClick={() => selectSuggestion(suggestion)}
                            className="px-4 py-3 hover:bg-brand-text/5 cursor-pointer border-b border-brand-text/5 last:border-0 text-sm font-sans"
                          >
                            {suggestion.display_name}
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                      City
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={shippingAddress.city}
                      onChange={handleInputChange}
                      className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                      placeholder="e.g. Accra"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                      Postal Code / GPS
                    </label>
                    <input
                      type="text"
                      name="postalCode"
                      value={shippingAddress.postalCode}
                      onChange={handleInputChange}
                      className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                      placeholder="e.g. GA-123-4567"
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-sans font-medium tracking-widest uppercase text-brand-muted">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    name="phoneNumber"
                    value={shippingAddress.phoneNumber}
                    onChange={handleInputChange}
                    className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                    placeholder="+233 24 000 0000"
                    required
                  />
                </div>

                <div className="pt-4">
                  <label className="block text-xs font-medium mb-3 tracking-widest uppercase text-brand-muted">Country</label>
                  <div className="relative">
                    <select
                      name="country"
                      value={shippingAddress.country}
                      onChange={handleInputChange}
                      className="w-full px-6 py-5 bg-brand-bg border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-lg font-light rounded-2xl appearance-none"
                    >
                      <option value="Ghana">Ghana</option>
                      <option value="Nigeria">Nigeria</option>
                      <option value="Kenya">Kenya</option>
                      <option value="South Africa">South Africa</option>
                      <option value="Egypt">Egypt</option>
                      <option value="Morocco">Morocco</option>
                      <option value="Ethiopia">Ethiopia</option>
                      <option value="Tanzania">Tanzania</option>
                      <option value="Uganda">Uganda</option>
                      <option value="Rwanda">Rwanda</option>
                      <option value="Senegal">Senegal</option>
                      <option value="Ivory Coast">Ivory Coast</option>
                      <option value="Cameroon">Cameroon</option>
                      <option value="Zambia">Zambia</option>
                      <option value="Zimbabwe">Zimbabwe</option>
                      <option value="Botswana">Botswana</option>
                      <option value="Namibia">Namibia</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center px-6 pointer-events-none text-brand-muted">
                      ▼
                    </div>
                  </div>
                </div>

                {/* Manual Payment Section Removed */}
              </div>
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

              <div className="border-t border-brand-text/10 pt-8 mb-10 space-y-4">
                {/* Subtotal */}
                <div className="flex justify-between text-base font-sans text-brand-muted">
                  <span>Subtotal</span>
                  <span>₵{totalPrice.toFixed(2)}</span>
                </div>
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
              </div>

              {/* Combined Payment Button */}
              <button
                onClick={handlePlaceOrder}
                disabled={loading}
                className="w-full btn-gold py-5 text-xl tracking-wide disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
              >
                {loading ? (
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
