// app/page.tsx
'use client';

import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ShoppingBag, User, Search, ChevronLeft, ChevronRight, ArrowRight, Package, Sparkles, ShieldCheck, Menu, Plus, X } from 'lucide-react';
import { useCartStore } from '@/src/store/cartStore';
import { API_URL } from '@/src/lib/api';
import { useEffect, useState, useCallback } from 'react';
import SearchBar from '@/components/SearchBar';
import QuickViewModal from '@/components/QuickViewModal';
import Footer from '@/components/Footer';
import HomePageSkeleton from '@/components/HomePageSkeleton';
import BrandLogo from '@/components/BrandLogo';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import WishlistButton from '@/components/WishlistButton';
import { useCartBump, triggerFlyToCart } from '@/components/CartFlyAnimation';
import { useMounted } from '@/src/lib/useMounted';

interface Product {
  _id: string;
  name: string;
  description: string;
  price: number;
  salePrice?: number | null;
  category: string | { name: string; _id: string };
  images: string[];
  stock?: number;
  isFeatured?: boolean;
  isSoldOut?: boolean;
}

type ProductsResult = { products: Product[]; error: null } | { products: null; error: string };

async function requestProducts(): Promise<ProductsResult> {
  try {
    const res = await fetch(`${API_URL}/products`);
    if (res.ok) {
      const data: Product[] = await res.json();
      // Filter to only products with images (real wigs, not test data)
      const realProducts = data.filter(
        (p) => p.images && p.images.length > 0 && p.images[0].startsWith('http')
      );
      return { products: realProducts, error: null };
    } else {
      throw new Error(`Server returned status ${res.status}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    console.warn('Backend connection notice:', message || err);
    return { products: null, error: message || 'Failed to connect to backend server' };
  }
}

// Hair categories with icons/descriptions
const HAIR_CATEGORIES = [
  { name: 'Straight', slug: 'straight', tagline: 'Sleek & Refined' },
  { name: 'Curly', slug: 'curly', tagline: 'Bold & Bouncy' },
  { name: 'Wavy', slug: 'wavy', tagline: 'Effortless Flow' },
  { name: 'Short', slug: 'short', tagline: 'Chic & Modern' },
  { name: 'Long', slug: 'long', tagline: 'Regal Length' },
];

export default function HomePage() {
  const cartItemsCount = useCartStore((state) => state.items.reduce((acc, item) => acc + item.quantity, 0));
  const isCartBumped = useCartBump();
  const mounted = useMounted();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const [error, setError] = useState<string | null>(null);

  const applyProducts = useCallback((result: ProductsResult) => {
    if (result.products) setProducts(result.products);
    else setError(result.error);
    setLoading(false);
  }, []);

  // Retry: show the loading state again while re-fetching
  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    applyProducts(await requestProducts());
  };

  // Fetch products from API (`loading` starts true and `error` null)
  useEffect(() => {
    requestProducts().then(applyProducts);
  }, [applyProducts]);

  const featuredHeroProducts = products.filter((p) => Boolean(p.isFeatured));
  const heroProducts = featuredHeroProducts.length > 0 ? featuredHeroProducts : products;

  // Auto-rotate hero every 6.5s, pause on hover/touch, smooth progress tracking
  useEffect(() => {
    if (heroProducts.length <= 1 || isPaused) return;

    const intervalTime = 6500;
    const stepTime = 50;
    const stepIncrement = (stepTime / intervalTime) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setHeroIndex((idx) => (idx + 1) % heroProducts.length);
          return 0;
        }
        return prev + stepIncrement;
      });
    }, stepTime);

    return () => clearInterval(timer);
  }, [heroProducts.length, isPaused]);

  const goToSlide = useCallback((direction: 'prev' | 'next') => {
    if (heroProducts.length === 0) return;
    setProgress(0);
    setHeroIndex((prev) =>
      direction === 'next'
        ? (prev + 1) % heroProducts.length
        : (prev - 1 + heroProducts.length) % heroProducts.length
    );
  }, [heroProducts.length]);

  const openCart = () => {
    window.dispatchEvent(new Event('open-mini-cart'));
  };

  // Helper to safely get category name
  const getCategoryName = (category: string | { name: string; _id: string }) => {
    if (!category) return '';
    if (typeof category === 'object' && category.name) return category.name.toLowerCase();
    if (typeof category === 'string') return category.toLowerCase();
    return '';
  };

  // Get unique categories that actually have products
  const activeCategories = HAIR_CATEGORIES.filter((cat) =>
    products.some((p) => getCategoryName(p.category) === cat.slug)
  );

  // Get products by category
  const getProductsByCategory = (slug: string) =>
    products.filter((p) => getCategoryName(p.category) === slug);

  const currentHeroProduct = heroProducts.length > 0 ? heroProducts[heroIndex % heroProducts.length] : undefined;

  if (!mounted || loading) return <HomePageSkeleton />;

  return (
    <div className="relative font-sans bg-brand-bg text-brand-text min-h-screen">
      {/* ─── HEADER: Logo + Icons ─── */}
      <header className="sticky top-0 z-50 bg-brand-bg/95 backdrop-blur-md border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12">
          {/* Top bar */}
          <div className="flex items-center justify-between py-2.5 md:py-3 gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => window.dispatchEvent(new Event('open-nav-menu'))}
                className="hidden md:flex p-2 -ml-2 rounded-full hover:bg-brand-panel hover:text-brand-accent transition-colors items-center justify-center text-brand-text"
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

            {/* Desktop Center/Right Search */}
            <div className="hidden lg:block flex-1 max-w-md mx-4 xl:mx-8">
              <SearchBar onSearch={(q) => (window.location.href = `/products?search=${encodeURIComponent(q)}`)} />
            </div>

            <div className="flex items-center gap-4 sm:gap-6">
              {/* Search Toggle for Mobile/Tablet */}
              <button
                onClick={() => setShowSearch((prev) => !prev)}
                className="lg:hidden p-1.5 rounded-full hover:text-brand-accent transition-colors text-brand-text"
                aria-label={showSearch ? 'Close search' : 'Open search'}
              >
                {showSearch ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
              </button>

              <Link href="/account" className="hidden md:flex hover:text-brand-accent transition-colors text-brand-text items-center" aria-label="Account">
                <User className="w-5 h-5" />
              </Link>
              <button
                onClick={openCart}
                data-cart-target="true"
                className={`hidden md:flex relative hover:text-brand-accent text-brand-text transition-colors items-center ${
                  isCartBumped ? 'animate-cart-landing text-brand-accent' : ''
                }`}
                aria-label="Cart"
              >
                <ShoppingBag className="w-5 h-5" />
                {mounted && cartItemsCount > 0 && (
                  <span
                    className={`absolute -top-2 -right-2 bg-brand-accent text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold ${
                      isCartBumped ? 'animate-badge-landing ring-2 ring-brand-accent/50' : ''
                    }`}
                  >
                    {cartItemsCount}
                  </span>
                )}
              </button>
              <ThemeToggle variant="icon" />
            </div>
          </div>

          {/* Collapsible Mobile/Tablet Search */}
          {showSearch && (
            <div className="lg:hidden pb-4 pt-1 animate-in slide-in-from-top-2 duration-200">
              <SearchBar
                autoFocus
                onSearch={(q) => {
                  setShowSearch(false);
                  window.location.href = `/products?search=${encodeURIComponent(q)}`;
                }}
              />
            </div>
          )}
        </div>
      </header>

      {/* ─── ERROR BANNER (if backend is offline) ─── */}
      {error && (
        <div className="max-w-4xl mx-auto my-6 px-4">
          <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div>
              <p className="text-red-400 font-semibold text-sm mb-1">Cannot reach backend API ({API_URL})</p>
              <p className="text-brand-muted text-xs">
                Ensure the backend server is running (<code className="bg-black/30 text-brand-text px-1.5 py-0.5 rounded text-[11px]">npm run dev</code> from root directory).
              </p>
            </div>
            <button
              onClick={fetchProducts}
              className="px-5 py-2.5 bg-brand-accent text-white rounded-full text-xs font-semibold uppercase tracking-wider hover:bg-amber-600 transition-colors whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* ─── HERO SLIDESHOW: Auto-rotating product images every 6.5s ─── */}
      {currentHeroProduct ? (
        <section 
          className="relative w-full overflow-hidden bg-brand-panel" 
          style={{ height: 'clamp(340px, 62vh, 620px)' }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <div key={currentHeroProduct._id} className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl */}
            <img
              src={getOptimizedImageUrl(currentHeroProduct.images[0], 1200)}
              alt={currentHeroProduct.name}
              className="w-full h-full object-cover object-center"
              loading="eager"
            />
            {/* Gradient overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

            {/* Hero text overlay */}
            <div className="absolute bottom-0 left-0 right-0 p-6 md:p-12 lg:p-16">
              <div>
                <span className="inline-block text-white/70 text-xs font-sans uppercase tracking-[0.3em] mb-3">
                  {getCategoryName(currentHeroProduct.category)}
                </span>
                <h2 className="text-3xl md:text-5xl lg:text-6xl font-serif text-white tracking-tighter leading-[1.1] mb-4 max-w-lg">
                  {currentHeroProduct.name}
                </h2>
                <div className="flex items-center gap-6">
                  <PriceDisplay
                    price={currentHeroProduct.price}
                    salePrice={currentHeroProduct.salePrice}
                    size="lg"
                    priceClassName="text-white/90 text-2xl font-sans font-light"
                    originalClassName="text-white/60"
                  />
                  <Link
                    href={`/products/${currentHeroProduct._id}`}
                    className="inline-flex items-center gap-2 bg-white text-black font-sans text-xs font-semibold uppercase tracking-[0.15em] px-8 py-3.5 rounded-full hover:bg-brand-accent hover:text-white transition-all duration-300"
                  >
                    Shop Now
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Slide controls */}
          {heroProducts.length > 1 && (
            <>
              <button
                onClick={() => goToSlide('prev')}
                className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-12 md:h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white hover:bg-white/20 transition-all"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => goToSlide('next')}
                className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-12 md:h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white hover:bg-white/20 transition-all"
                aria-label="Next slide"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {/* Dot indicators with animated progress */}
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10">
                {heroProducts.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setProgress(0);
                      setHeroIndex(i);
                    }}
                    aria-label={`Go to slide ${i + 1}`}
                    className="relative h-2 rounded-full overflow-hidden transition-all duration-300"
                    style={{ width: i === heroIndex % heroProducts.length ? '32px' : '8px' }}
                  >
                    <div className={`w-full h-full ${i === heroIndex % heroProducts.length ? 'bg-white/30' : 'bg-white/40 hover:bg-white/70'}`} />
                    {i === heroIndex % heroProducts.length && (
                      <div
                        className="absolute inset-y-0 left-0 bg-brand-accent transition-all ease-linear"
                        style={{ width: `${progress}%` }}
                      />
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="relative w-full py-20 md:py-28 px-4 md:px-8 text-center bg-brand-panel border-b border-brand-text/5 flex flex-col items-center justify-center">
          <span className="text-brand-accent text-xs font-sans uppercase tracking-[0.3em] mb-4">Exquisite Luxury</span>
          <h2 className="sr-only">SLAY BY HUMU</h2>
          <BrandLogo variant="full" size="banner" className="mb-6" />
          <p className="text-brand-muted max-w-md mx-auto mb-8 font-light text-sm">
            Curated raw hair collections crafted for unmatched beauty and elegance.
          </p>
          <Link href="/products" className="btn-gold px-8 py-3.5 rounded-full text-xs font-semibold uppercase tracking-widest inline-flex items-center gap-2">
            Explore All Products
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      )}

      {/* ─── CATEGORY PILLS ─── */}
      <section className="py-10 md:py-14 px-4 md:px-8 lg:px-12 max-w-7xl mx-auto">
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-serif tracking-tighter mb-3">Shop by Category</h2>
          <p className="text-brand-muted font-sans font-light text-sm max-w-md mx-auto">
            Browse our curated collections, each crafted with premium raw hair
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-4 md:gap-6">
          {activeCategories.map((cat) => {
            const count = getProductsByCategory(cat.slug).length;
            return (
              <div key={cat.slug}>
                <Link
                  href={`/products?category=${cat.slug}`}
                  className="group flex flex-col items-center gap-3 p-6 md:p-8 bg-brand-panel border border-brand-text/5 rounded-2xl hover:border-brand-accent/30 hover:shadow-soft transition-all duration-300 min-w-[140px]"
                >

                  <span className="font-sans font-semibold text-sm uppercase tracking-widest text-brand-text">
                    {cat.name}
                  </span>
                  <span className="text-brand-muted text-[11px] font-sans">{cat.tagline}</span>
                  <span className="text-brand-accent text-[10px] font-sans font-semibold uppercase tracking-widest">
                    {count} {count === 1 ? 'piece' : 'pieces'}
                  </span>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── FEATURED PRODUCTS GRID: By Category ─── */}
      {activeCategories.map((cat, catIdx) => {
        const catProducts = getProductsByCategory(cat.slug);
        if (catProducts.length === 0) return null;

        return (
          <section
            key={cat.slug}
            className="py-12 md:py-16 px-4 md:px-8 lg:px-12 max-w-7xl mx-auto"
          >
            <div className="flex items-end justify-between mb-10">
              <div>
                <span className="text-brand-accent text-xs font-sans font-semibold uppercase tracking-[0.3em] mb-2 block">
                  {cat.tagline}
                </span>
                <h2 className="text-3xl md:text-4xl font-serif tracking-tighter">{cat.name} Collection</h2>
              </div>
              <Link
                href={`/products?category=${cat.slug}`}
                className="hidden md:inline-flex items-center gap-2 text-brand-muted hover:text-brand-accent text-xs font-sans font-medium uppercase tracking-widest transition-colors"
              >
                View All
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {catProducts.map((product) => {
                const isSoldOut = Boolean(product.isSoldOut || (product.stock !== undefined && product.stock <= 0));
                return (
                <div key={product._id}>
                  <Link
                    href={`/products/${product._id}`}
                    className="group block"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-brand-panel border border-brand-text/5 mb-4">
                      {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl */}
                      <img
                        src={getOptimizedImageUrl(product.images[0], 640)}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-105"
                      />
                      {/* Hover overlay */}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-500" />
                      
                      {/* Luxury Sold Out Floating Badge */}
                      {isSoldOut && (
                        <div className="absolute top-3 left-3 z-20 pointer-events-none">
                          <span className="bg-black/85 text-white border border-white/20 text-[9px] font-sans font-semibold uppercase tracking-[0.2em] px-2.5 py-1 rounded-full shadow-lg backdrop-blur-md">
                            Sold Out
                          </span>
                        </div>
                      )}

                      {/* Wishlist Heart */}
                      <div className="absolute top-3 right-3 z-20">
                        <WishlistButton product={product} variant="icon" />
                      </div>

                      {/* Desktop Hover Interaction Overlay (Keeps mobile photo 100% clean) */}
                      <div className="hidden md:flex absolute bottom-3 left-3 right-3 gap-2 opacity-0 translate-y-3 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
                        <span className="flex-1 text-center bg-white/90 dark:bg-brand-panel/90 text-brand-text text-[10px] font-sans font-semibold uppercase tracking-[0.2em] py-2.5 rounded-full shadow-sm hover:bg-white transition-colors">
                          View
                        </span>
                        {isSoldOut ? (
                          <span className="flex-1 text-center bg-zinc-800/90 text-zinc-400 text-[10px] font-sans font-semibold uppercase tracking-[0.2em] py-2.5 rounded-full shadow-sm border border-white/5">
                            Sold Out
                          </span>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              useCartStore.getState().addItem({ ...product, quantity: 1 });
                              triggerFlyToCart(e, product.images?.[0] ? getOptimizedImageUrl(product.images[0], 200) : undefined);
                            }}
                            className="flex-1 text-center bg-brand-accent text-white text-[10px] font-sans font-semibold uppercase tracking-[0.2em] py-2.5 rounded-full shadow-md hover:bg-amber-600 transition-colors"
                          >
                            Add To Bag
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="font-sans px-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-medium text-sm md:text-base tracking-tight text-brand-text group-hover:text-brand-accent transition-colors mb-1 truncate">
                            {product.name}
                          </h3>
                          <PriceDisplay
                            price={product.price}
                            salePrice={product.salePrice}
                            size="sm"
                            priceClassName="text-brand-accent font-semibold text-sm"
                          />
                        </div>
                        {/* Mobile Quick-Add Button / Sold Out Indicator */}
                        {isSoldOut ? (
                          <span className="md:hidden flex-shrink-0 text-[9px] font-sans uppercase font-bold tracking-wider text-rose-500/90 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                            Sold Out
                          </span>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              useCartStore.getState().addItem({ ...product, quantity: 1 });
                              triggerFlyToCart(e, product.images?.[0] ? getOptimizedImageUrl(product.images[0], 200) : undefined);
                            }}
                            className="md:hidden flex-shrink-0 w-8 h-8 mt-0.5 rounded-full bg-brand-accent/10 hover:bg-brand-accent text-brand-accent hover:text-white flex items-center justify-center transition-colors shadow-sm"
                            aria-label={`Add ${product.name} to bag`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </Link>
                </div>
                );
              })}
            </div>

            {/* Mobile: View All link */}
            <div className="mt-8 text-center md:hidden">
              <Link
                href={`/products?category=${cat.slug}`}
                className="inline-flex items-center gap-2 text-brand-accent text-xs font-sans font-semibold uppercase tracking-widest"
              >
                View All {cat.name}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Divider between categories */}
            {catIdx < activeCategories.length - 1 && (
              <div className="mt-12 md:mt-16 border-t border-brand-text/5" />
            )}
          </section>
        );
      })}

      {/* ─── FOOTER BANNER ─── */}
      <section className="py-20 md:py-28 px-4 md:px-8 text-center bg-brand-panel border-t border-brand-text/5 mb-16 md:mb-0">
        <div className="flex flex-col items-center">
          <h2 className="sr-only">Slay By Humu</h2>
          <BrandLogo variant="full" size="banner" className="mb-6" />
          <p className="text-brand-muted font-sans font-light text-lg max-w-lg mx-auto mb-10">
            Premium raw hair collections masterfully crafted for flawless presentation and commanding elegance.
          </p>
          <Link
            href="/products"
            className="btn-gold inline-flex items-center gap-3 px-12 py-4 shadow-soft text-sm"
          >
            Explore Full Collection
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Trust Badges */}
        <div className="max-w-3xl mx-auto mt-16 grid grid-cols-3 gap-6 md:gap-12">
          <div className="flex flex-col items-center gap-2">
            <Package className="w-8 h-8 text-brand-accent mb-1" strokeWidth={1.5} />
            <span className="text-[10px] md:text-xs font-sans font-semibold uppercase tracking-widest text-brand-text">Nationwide Shipping</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Sparkles className="w-8 h-8 text-brand-accent mb-1" strokeWidth={1.5} />
            <span className="text-[10px] md:text-xs font-sans font-semibold uppercase tracking-widest text-brand-text">100% Raw Hair</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <ShieldCheck className="w-8 h-8 text-brand-accent mb-1" strokeWidth={1.5} />
            <span className="text-[10px] md:text-xs font-sans font-semibold uppercase tracking-widest text-brand-text">Secure Checkout</span>
          </div>
        </div>
      </section>

      {/* QUICK VIEW MODAL */}
      <QuickViewModal
        product={quickViewProduct}
        isOpen={!!quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      <Footer />
    </div>
  );
}
