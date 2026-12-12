// The product page itself (client side). page.tsx renders it after adding the
// page title, link preview and search engine data on the server.
'use client';

import { useEffect, useState, useRef, useSyncExternalStore } from 'react';
import { useCartStore } from '@/src/store/cartStore';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/src/context/AuthContext';
import { ThemeToggle } from '@/components/ThemeToggle';
import BrandLogo from '@/components/BrandLogo';
import { ShoppingBag, User, Menu, ArrowLeft, Bell, CheckCircle2, Loader2, MessageCircle, Truck, ShieldCheck } from 'lucide-react';
import ImageLoupe from '@/components/ImageLoupe';
import MagneticButton from '@/components/MagneticButton';
import ProductReviews from '@/components/ProductReviews';
import RelatedProducts from '@/components/RelatedProducts';
import WishlistButton from '@/components/WishlistButton';
import ShareProductButton from '@/components/ShareProductButton';
import { useNotification } from '@/src/context/NotificationContext';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { API_URL } from '@/src/lib/api';
import { SITE_URL } from '@/src/lib/site';
import { productInquiryMessage, whatsappLink } from '@/src/lib/contact';
import { formatDeliveryFeeSummary } from '@/src/lib/storeSettings';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import { getEffectivePrice } from '@/src/lib/pricing';
import { trackAddToCart, trackViewContent } from '@/src/lib/analytics';
import { useCartBump, triggerFlyToCart } from '@/components/CartFlyAnimation';

const emptySubscribe = () => () => {};

interface Product {
  _id: string;
  name: string;
  description: string;
  price: number;
  salePrice?: number | null;
  category: string | { name: string; _id: string };
  images: string[];
  stock?: number;
  texture?: string;
  lace?: string;
  longevity?: string;
  styling?: string;
  badge?: string;
  isSoldOut?: boolean;
}

export default function ProductDetail() {
  const { id } = useParams();
  const router = useRouter();
  const { showNotification } = useNotification();
  const { user } = useAuth();
  const { settings: storeSettings } = useStoreSettings();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImage, setActiveImage] = useState(0);

  const [showStickyBar, setShowStickyBar] = useState(false);
  const buyButtonRef = useRef<HTMLDivElement>(null);

  // Back-in-stock waitlist state
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifyEmailEdited, setNotifyEmailEdited] = useState(false);
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState('');
  const [notifyError, setNotifyError] = useState('');
  
  const addToCart = useCartStore((state) => state.addItem);
  const cartCount = useCartStore((state) => state.getTotalItems());
  const isCartBumped = useCartBump();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const displayedNotifyEmail = notifyEmailEdited ? notifyEmail : (notifyEmail || user?.email || '');

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || notifySubmitting) return;
    const email = displayedNotifyEmail.trim();
    if (!email) {
      setNotifyError('Please enter your email address.');
      return;
    }

    setNotifySubmitting(true);
    setNotifyError('');
    try {
      const res = await fetch(`${API_URL}/products/${product._id}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotifyError(data.message || 'Could not join the waitlist right now.');
        return;
      }
      setNotifySuccess(
        data.message || "You're on the waitlist! We'll email you as soon as this piece is restocked.",
      );
      showNotification('Added to restock waitlist', 'success');
    } catch {
      setNotifyError('Network error. Please try again.');
    } finally {
      setNotifySubmitting(false);
    }
  };

  const currentPrice = product ? getEffectivePrice(product) : 0;
  const isSoldOut = Boolean(product?.isSoldOut || (product?.stock !== undefined && product.stock <= 0));
  const lowStockCount =
    !isSoldOut && product?.stock !== undefined && product.stock > 0 && product.stock <= 3
      ? product.stock
      : null;
  const categoryName =
    product ? (typeof product.category === 'object' ? product.category.name : product.category) : '';
  const deliveryFeeSummary = formatDeliveryFeeSummary(storeSettings.deliveryRegions);
  const whatsappInquiryUrl = product
    ? whatsappLink(
        productInquiryMessage({
          productName: product.name,
          price: currentPrice,
          productUrl: `${SITE_URL}/products/${product._id}`,
          isSoldOut,
          storeName: storeSettings.storeName,
        }),
        storeSettings.contactPhone,
      )
    : '';

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const res = await fetch(`${API_URL}/products/${id}`);
        if (!res.ok) throw new Error('Failed to fetch product');
        const data = await res.json();
        setProduct(data);
        trackViewContent({
          id: data._id,
          name: data.name,
          price: getEffectivePrice(data),
          category: typeof data.category === 'object' ? data.category?.name : data.category,
        });
        
        // Save to recently viewed
        try {
          const key = `recent_products_${user ? user._id : 'guest'}`;
          const recent = JSON.parse(localStorage.getItem(key) || '[]');
          const productSummary = {
            _id: data._id,
            name: data.name,
            price: data.price,
            salePrice: data.salePrice ?? null,
            image: data.images?.[0] || '',
            category: typeof data.category === 'object' ? data.category.name : data.category
          };
          
          // Remove if already exists to put it at the top
          const filteredRecent = recent.filter((p: { _id?: string }) => p._id !== data._id);
          filteredRecent.unshift(productSummary);
          
          // Keep only last 12
          if (filteredRecent.length > 12) {
            filteredRecent.length = 12;
          }
          
          localStorage.setItem(key, JSON.stringify(filteredRecent));
        } catch (e) {
          console.error('Failed to save recently viewed', e);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load product');
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchProduct();
  }, [id, user]);

  // Observer for floating sticky mobile buy bar
  useEffect(() => {
    const target = buyButtonRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Show sticky bar when main button scrolls out above viewport
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [product]);

  if (loading) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-text/10 border-t-brand-accent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center text-center">
        <div>
          <h1 className="text-3xl font-serif mb-4">Piece Not Found</h1>
          <p className="text-brand-muted font-sans mb-8">{error || 'This item is no longer available.'}</p>
          <Link href="/products" className="btn-secondary">Return to Collection</Link>
        </div>
      </div>
    );
  }

  const handleAddToCart = async (e?: React.MouseEvent) => {
    if (!product || isSoldOut) return;
    const imgUrl = product.images?.[0] ? getOptimizedImageUrl(product.images[0], 200) : undefined;
    if (e) {
      triggerFlyToCart(e, imgUrl);
    } else {
      triggerFlyToCart(
        { x: window.innerWidth / 2, y: window.innerHeight / 2 },
        imgUrl
      );
    }

    await addToCart(product);
    trackAddToCart({
      id: product._id,
      name: product.name,
      price: currentPrice,
      quantity: 1,
      category: categoryName,
    });
    showNotification(`${product.name} added to your collection`, 'success');
  };

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/products');
    }
  };

  const handleOpenNav = () => {
    window.dispatchEvent(new Event('open-nav-menu'));
  };

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text flex flex-col">
      {/* Luxury Navbar */}
      <nav className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-2.5 md:py-3 flex justify-between items-center">
          <div className="flex items-center gap-3 md:gap-4">
            <button
              onClick={handleOpenNav}
              className="hidden md:flex p-1 -ml-1 rounded-full hover:text-brand-accent transition-colors items-center justify-center text-brand-text"
              aria-label="Open menu"
              title="Open menu"
            >
              <Menu className="w-6 h-6" />
            </button>
            <Link
              href="/"
              className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
            >
              <BrandLogo variant="compact" size="nav" highPriority />
            </Link>
          </div>
          
          <div className="flex gap-4 md:gap-6 items-center">
            <Link href="/account" aria-label="Account" className="hidden md:flex hover:text-brand-accent transition-colors items-center">
              <User className="w-6 h-6" />
            </Link>
            <button
              onClick={() => window.dispatchEvent(new Event('open-mini-cart'))}
              data-cart-target="true"
              className={`hidden md:flex relative hover:text-brand-accent transition-colors items-center ${
                isCartBumped ? 'animate-cart-landing text-brand-accent' : ''
              }`}
              aria-label="Cart"
            >
              <ShoppingBag className="w-6 h-6" />
              {mounted && cartCount > 0 && (
                <span
                  className={`absolute -top-2 -right-2 bg-brand-accent text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-soft ${
                    isCartBumped ? 'animate-badge-landing ring-2 ring-brand-accent/50' : ''
                  }`}
                >
                  {cartCount}
                </span>
              )}
            </button>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </nav>

      {/* Breadcrumb / Back Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 pt-6 md:pt-8 w-full">
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-xs font-sans font-semibold uppercase tracking-[0.2em] text-brand-muted hover:text-brand-accent transition-colors group py-1"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1 text-brand-accent" />
          <span>Back to previous page</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-8 md:py-16 grid grid-cols-1 lg:grid-cols-2 gap-12 md:gap-20 items-start w-full">
        
        {/* Left: Image Gallery */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          className="w-full space-y-6"
        >
          {/* Main Loupe View */}
          <div className="w-full bg-brand-panel rounded-[2rem] overflow-hidden shadow-soft border border-brand-text/5 relative">
            <AnimatePresence mode="popLayout">
              {product.images && product.images.length > 0 ? (
                <motion.div
                  key={activeImage}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <ImageLoupe src={product.images[activeImage]} alt={product.name} />
                </motion.div>
              ) : (
                <div className="w-full h-[60vh] flex items-center justify-center bg-brand-text/5 text-brand-muted font-sans">
                  No Image Available
                </div>
              )}
            </AnimatePresence>
            <div className="absolute top-6 left-6 flex flex-wrap gap-2 z-10">
              <span className="bg-brand-panel/80  px-4 py-1.5 rounded-full text-xs font-sans font-semibold uppercase tracking-widest border border-brand-text/10 shadow-soft">
                {product.badge || '100% Raw Hair'}
              </span>
              {isSoldOut && (
                <span className="bg-black/90 text-white border border-white/20 px-4 py-1.5 rounded-full text-xs font-sans font-bold uppercase tracking-widest shadow-soft backdrop-blur-md">
                  Sold Out
                </span>
              )}
            </div>
            {/* Instruction tooltip */}
            <div className="absolute bottom-6 right-6 flex items-center gap-2 bg-brand-panel/80  px-4 py-2 rounded-full border border-brand-text/10 pointer-events-none shadow-soft">
              <svg className="w-4 h-4 text-brand-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" /></svg>
              <span className="text-xs font-sans uppercase tracking-widest font-medium">Hover to Inspect Lace</span>
            </div>
          </div>

          {/* Thumbnails */}
          {product.images && product.images.length > 1 && (
            <div className="grid grid-cols-4 gap-4">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImage(idx)}
                  className={`relative aspect-[3/4] rounded-xl overflow-hidden border-2 transition-all ${
                    activeImage === idx ? 'border-brand-accent scale-95 shadow-soft ring-4 ring-brand-accent/20' : 'border-transparent hover:border-brand-text/20'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl */}
                  <img src={getOptimizedImageUrl(img, 256)} alt={`${product.name} view ${idx + 1}`} className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal" />
                </button>
              ))}
            </div>
          )}
        </motion.div>

        {/* Right: Product Info */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="flex flex-col lg:sticky lg:top-32"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="text-brand-muted text-xs uppercase tracking-[0.3em] font-sans font-semibold">
              {typeof product.category === 'object' ? product.category.name : product.category}
            </span>
            <div className="flex items-center gap-2">
              <WishlistButton product={product} variant="pill" />
              <ShareProductButton
                productId={product._id}
                productName={product.name}
                price={currentPrice}
                variant="pill"
              />
            </div>
          </div>

          <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif tracking-tighter leading-[1.1] mb-6">
            {product.name}
          </h1>
          
          <div className="text-3xl font-sans font-light tracking-tight mb-8 flex flex-wrap items-baseline gap-3">
            <PriceDisplay
              price={product.price}
              salePrice={product.salePrice}
              size="xl"
              priceClassName="text-brand-text font-medium"
            />
            {isSoldOut && (
              <span className="text-xs font-sans font-bold uppercase tracking-widest text-rose-500 bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">
                Currently Unavailable
              </span>
            )}
            {lowStockCount !== null && (
              <span className="inline-flex items-center gap-1.5 text-xs font-sans font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/25">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
                {lowStockCount === 1 ? 'Only 1 left — order soon' : `Only ${lowStockCount} left in stock`}
              </span>
            )}
          </div>

          <div className="prose prose-p:font-sans prose-p:font-light prose-p:text-brand-muted prose-p:leading-relaxed mb-8 border-t border-brand-text/10 pt-8">
            <p>{product.description}</p>
          </div>

          {/* Details Accents */}
          <div className="grid grid-cols-2 gap-6 mb-8 font-sans text-sm">
            <div>
              <p className="text-brand-muted uppercase tracking-widest text-[10px] font-semibold mb-2">Texture</p>
              <p className="font-medium">{product.texture || 'Raw, Unprocessed'}</p>
            </div>
            <div>
              <p className="text-brand-muted uppercase tracking-widest text-[10px] font-semibold mb-2">Lace</p>
              <p className="font-medium">{product.lace || 'Ultra-Thin HD'}</p>
            </div>
            <div>
              <p className="text-brand-muted uppercase tracking-widest text-[10px] font-semibold mb-2">Longevity</p>
              <p className="font-medium">{product.longevity || '2-3+ Years'}</p>
            </div>
            <div>
              <p className="text-brand-muted uppercase tracking-widest text-[10px] font-semibold mb-2">Styling</p>
              <p className="font-medium">{product.styling || 'Takes Bleach & Heat'}</p>
            </div>
          </div>

          <div ref={buyButtonRef} className="flex flex-col gap-4 font-sans mt-auto border-t border-brand-text/10 pt-8">
            {isSoldOut ? (
              <div className="w-full rounded-2xl bg-brand-panel border border-brand-accent/25 p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-accent/15 text-brand-accent flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-brand-text">
                      Sold Out — Get Notified First
                    </p>
                    <p className="text-xs text-brand-muted mt-0.5 leading-relaxed">
                      Leave your email and we&apos;ll send you an alert the moment this piece is back in stock.
                    </p>
                  </div>
                </div>

                {notifySuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notifySuccess}</span>
                  </div>
                ) : (
                  <form onSubmit={handleJoinWaitlist} className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="email"
                        required
                        value={displayedNotifyEmail}
                        onChange={(e) => {
                          setNotifyEmailEdited(true);
                          setNotifyEmail(e.target.value);
                          if (notifyError) setNotifyError('');
                        }}
                        placeholder="you@example.com"
                        aria-label="Email address for restock alert"
                        className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-brand-bg border border-brand-text/15 text-sm text-brand-text placeholder:text-brand-muted/70 focus:outline-none focus:border-brand-accent"
                      />
                      <button
                        type="submit"
                        disabled={notifySubmitting}
                        className="btn-gold px-6 py-3 rounded-xl text-xs uppercase tracking-widest font-semibold inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
                      >
                        {notifySubmitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" />
                        )}
                        {notifySubmitting ? 'Saving...' : 'Notify Me'}
                      </button>
                    </div>
                    {notifyError && (
                      <p role="alert" className="text-xs text-rose-500 font-medium">
                        {notifyError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            ) : (
              <MagneticButton className="flex-1 w-full block">
                <button
                  onClick={(e) => handleAddToCart(e)}
                  className="w-full btn-gold py-5 shadow-soft border-none hover:cursor-pointer text-xs uppercase tracking-widest font-semibold"
                >
                  Add To Bag — ₵{currentPrice.toFixed(2)}
                </button>
              </MagneticButton>
            )}

            {/* WhatsApp Direct Inquiry Button */}
            <a
              href={whatsappInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-5 rounded-2xl border border-brand-text/15 hover:border-emerald-500/50 bg-brand-panel/60 hover:bg-emerald-500/5 text-brand-text transition-all inline-flex items-center justify-center gap-2.5 text-xs font-semibold uppercase tracking-widest"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{isSoldOut ? 'Ask on WhatsApp About Restock' : 'Ask on WhatsApp About This Piece'}</span>
            </a>

            {/* Delivery Estimate & Checkout Trust Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="flex items-start gap-2.5 rounded-xl bg-brand-panel/60 border border-brand-text/5 px-3.5 py-3">
                <Truck className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
                <div className="text-xs leading-snug">
                  <p className="font-semibold text-brand-text">
                    {storeSettings.estimatedDeliveryTime || '3-5 business days'}
                  </p>
                  <p className="text-brand-muted text-[11px] mt-0.5">
                    Ghana delivery · {deliveryFeeSummary}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-brand-panel/60 border border-brand-text/5 px-3.5 py-3">
                <ShieldCheck className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
                <div className="text-xs leading-snug">
                  <p className="font-semibold text-brand-text">Secure Checkout</p>
                  <p className="text-brand-muted text-[11px] mt-0.5">
                    Mobile Money &amp; Card via Paystack
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Customer Reviews Section */}
      <ProductReviews productId={product._id} />

      {/* Related Products Section */}
      <RelatedProducts currentProductId={product._id} category={categoryName} />

      {/* Sticky Mobile Add To Bag Bar */}
      <AnimatePresence>
        {showStickyBar && product && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed bottom-16 left-0 right-0 z-[75] md:hidden bg-brand-panel/95 backdrop-blur-lg border-t border-brand-text/10 px-4 py-3 shadow-2xl safe-area-bottom flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-11 h-11 rounded-lg overflow-hidden bg-brand-bg flex-shrink-0 border border-brand-text/10">
                {product.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl
                  <img src={getOptimizedImageUrl(product.images[0], 128)} alt={product.name} className="w-full h-full object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-brand-text truncate">{product.name}</p>
                <div className="flex items-center gap-1 text-[11px] text-brand-muted">
                  <span className="text-brand-accent font-semibold">₵{currentPrice.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {isSoldOut ? (
              <button
                type="button"
                onClick={() => buyButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="btn-gold py-2.5 px-5 rounded-full text-[11px] font-sans font-semibold tracking-wider whitespace-nowrap shadow-md flex-shrink-0 inline-flex items-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5" />
                {notifySuccess ? 'On Waitlist' : 'Notify Me'}
              </button>
            ) : (
              <button
                onClick={(e) => handleAddToCart(e)}
                className="btn-gold py-2.5 px-5 rounded-full text-[11px] font-sans font-semibold tracking-wider whitespace-nowrap shadow-md flex-shrink-0"
              >
                Add To Bag
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}