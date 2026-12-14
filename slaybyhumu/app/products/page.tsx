'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';
import BrandLogo from '@/components/BrandLogo';
import { ShoppingBag, User, Menu, Filter, Plus } from 'lucide-react';
import QuickViewModal from '@/components/QuickViewModal';
import { useCartStore } from '@/src/store/cartStore';
import { API_URL } from '@/src/lib/api';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import WishlistButton from '@/components/WishlistButton';
import { useCartBump, triggerFlyToCart } from '@/components/CartFlyAnimation';
import { useMounted } from '@/src/lib/useMounted';

import { Suspense } from 'react';

interface Product {
  _id: string;
  name: string;
  description: string;
  price: number;
  salePrice?: number | null;
  category: string;
  stock: number;
  images: string[];
  isSoldOut?: boolean;
}

function ProductsContent() {
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState('');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') || '';
  const initialSearch = searchParams.get('search') || '';

  // Filter States
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [prevUrlCategory, setPrevUrlCategory] = useState(initialCategory);
  const [prevUrlSearch, setPrevUrlSearch] = useState(initialSearch);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);

  if (initialCategory !== prevUrlCategory) {
    setPrevUrlCategory(initialCategory);
    setCategory(initialCategory);
  }
  if (initialSearch !== prevUrlSearch) {
    setPrevUrlSearch(initialSearch);
    setSearch(initialSearch);
  }
  
  const cartItemsCount = useCartStore((state) => state.items.reduce((acc, item) => acc + item.quantity, 0));
  const isCartBumped = useCartBump();
  const mounted = useMounted();

  const params = new URLSearchParams();
  if (category) params.append('category', category);
  if (search) params.append('search', search);
  if (minPrice) params.append('minPrice', minPrice);
  if (maxPrice) params.append('maxPrice', maxPrice);
  if (sort) params.append('sort', sort);
  const query = params.toString();

  // Loading whenever the current filters haven't finished fetching yet. Only the
  // first load replaces the page with a spinner: later loads keep the filters
  // mounted, so typing a price doesn't lose focus after each keystroke.
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const loading = loadedQuery !== query;
  const firstLoad = loadedQuery === null;

  useEffect(() => {
    let ignore = false; // a newer filter set replaced this request
    fetch(`${API_URL}/products?${query}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch products');
        return res.json();
      })
      .then((data: Product[]) => {
        if (ignore) return;
        setProducts(data);
        setError('');
      })
      .catch((err) => {
        if (!ignore) setError(err instanceof Error ? err.message : '');
      })
      .finally(() => {
        if (!ignore) setLoadedQuery(query);
      });
    return () => {
      ignore = true;
    };
  }, [query]);

  if (firstLoad) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-text/10 border-t-brand-accent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center text-brand-text font-sans">
        <p>Error: {error}</p>
      </div>
    );
  }

  const openCart = () => window.dispatchEvent(new Event('open-mini-cart'));

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text pb-32">
      {/* Luxury Navbar */}
      <nav className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-2.5 md:py-3 flex justify-between items-center">
          <div className="flex items-center gap-3 md:gap-4">
            <button
              onClick={() => window.dispatchEvent(new Event('open-nav-menu'))}
              className="hidden md:flex p-2 -ml-2 rounded-full hover:bg-brand-panel hover:text-brand-accent transition-colors items-center justify-center text-brand-text"
              aria-label="Open menu"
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
          
          <div className="flex gap-6 items-center">
            <Link href="/account" aria-label="Account" className="hidden md:flex hover:text-brand-accent transition-colors items-center">
              <User className="w-6 h-6" />
            </Link>
            <button
              onClick={openCart}
              data-cart-target="true"
              className={`hidden md:flex hover:text-brand-accent transition-colors relative items-center ${
                isCartBumped ? 'animate-cart-landing text-brand-accent' : ''
              }`}
              aria-label="Cart"
            >
              <ShoppingBag className="w-6 h-6" />
              {mounted && cartItemsCount > 0 && (
                <span
                  className={`absolute -top-2 -right-2 bg-brand-accent text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-soft ${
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
      </nav>

      <main className="max-w-[1400px] mx-auto px-4 md:px-8 lg:px-12 pt-12">
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-serif tracking-tighter">
              {search ? `Search: "${search}"` : category ? `${category.charAt(0).toUpperCase() + category.slice(1)} Collection` : 'All Collection'}
            </h1>
            <p className="text-brand-muted font-sans text-sm mt-2">{products.length} pieces found</p>
          </div>
          
          <div className="flex items-center gap-4 w-full md:w-auto">
            <button
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              aria-controls="product-filters"
              className="flex items-center gap-2 px-4 py-2 bg-brand-panel border border-brand-text/10 rounded-full text-sm font-medium hover:bg-brand-text/5 transition-colors"
            >
              <Filter className="w-4 h-4" /> Filters
            </button>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="px-4 py-2 bg-brand-panel border border-brand-text/10 rounded-full text-sm font-medium focus:outline-none focus:border-brand-accent transition-colors cursor-pointer appearance-none"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Filter Menu */}
          {showFilters && (
            <aside id="product-filters" className="flex-shrink-0 lg:sticky lg:top-32 h-fit w-full lg:w-[280px]">
              <div className="bg-brand-panel border border-brand-text/5 rounded-3xl p-6 space-y-8">
                <div>
                  <h3 className="text-sm font-bold tracking-widest uppercase mb-4 text-brand-muted">Categories</h3>
                  <div className="space-y-3">
                    {['All', 'Straight', 'Curly', 'Wavy', 'Short', 'Long'].map(cat => (
                      <button
                        key={cat}
                        onClick={() => setCategory(cat === 'All' ? '' : cat)}
                        className={`block w-full text-left text-sm font-medium transition-colors ${
                          (category.toLowerCase() === cat.toLowerCase() || (cat === 'All' && !category))
                            ? 'text-brand-accent'
                            : 'hover:text-brand-accent text-brand-text'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold tracking-widest uppercase mb-4 text-brand-muted">Price Range</h3>
                  <div className="flex items-center gap-2">
                    <input 
                      type="number"
                      inputMode="decimal"
                      aria-label="Minimum price"
                      placeholder="Min"
                      value={minPrice}
                      onChange={e => setMinPrice(e.target.value)}
                      className="w-full bg-brand-bg border border-brand-text/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-accent"
                    />
                    <span>-</span>
                    <input 
                      type="number"
                      inputMode="decimal"
                      aria-label="Maximum price"
                      placeholder="Max"
                      value={maxPrice}
                      onChange={e => setMaxPrice(e.target.value)}
                      className="w-full bg-brand-bg border border-brand-text/10 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-brand-accent"
                    />
                  </div>
                </div>

                {(category || minPrice || maxPrice || search) && (
                  <button 
                    onClick={() => {
                      setCategory('');
                      setMinPrice('');
                      setMaxPrice('');
                      setSearch('');
                    }}
                    className="w-full py-2 bg-red-500/10 text-red-500 text-xs font-bold tracking-widest uppercase rounded-xl hover:bg-red-500/20 transition-colors"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </aside>
          )}

          {/* Product Grid */}
          <div
            className={`flex-1 transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}
            aria-busy={loading}
          >
            {products.length === 0 && !loading ? (
              <div className="py-20 text-center border border-brand-text/5 rounded-3xl bg-brand-panel">
                <p className="text-brand-muted font-sans">No products found matching your criteria.</p>
                <button 
                  onClick={() => { setCategory(''); setMinPrice(''); setMaxPrice(''); setSearch(''); }}
                  className="mt-4 text-brand-accent text-sm font-bold uppercase tracking-widest hover:underline"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6 lg:gap-8">
                {products.map((product) => {
                  const isSoldOut = Boolean(product.isSoldOut || (product.stock !== undefined && product.stock <= 0));
                  const hasSecondImage = Boolean(product.images && product.images.length > 1);
                  return (
                  <div 
                    key={product._id}
                    className="group cursor-pointer flex flex-col"
                  >
                    <Link href={`/products/${product._id}`} className="flex-1 relative overflow-hidden bg-brand-panel border border-brand-text/5 shadow-soft rounded-3xl mb-6 aspect-[3/4]">
                      {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl */}
                      <img 
                        src={getOptimizedImageUrl(product.images?.[0], 640) || 'https://via.placeholder.com/600'} 
                        alt={product.name} 
                        className={`w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal absolute inset-0 z-10 bg-brand-bg rounded-3xl ${
                          hasSecondImage
                            ? 'transition-opacity duration-[1.5s] group-hover:opacity-0'
                            : 'transition-transform duration-700 group-hover:scale-105'
                        }`}
                      />
                      
                      {hasSecondImage && (
                        // eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl
                        <img 
                          src={getOptimizedImageUrl(product.images[1], 640)} 
                          alt={`${product.name} lifestyle`}
                          className="w-full h-full object-cover transition-transform duration-[2s] scale-105 group-hover:scale-100 mix-blend-multiply dark:mix-blend-normal absolute inset-0 z-0 bg-brand-bg rounded-3xl"
                        />
                      )}

                      {/* Luxury Sold Out Floating Badge */}
                      {isSoldOut && (
                        <div className="absolute top-4 left-4 z-20 pointer-events-none">
                          <span className="bg-black/85 text-white border border-white/20 text-[10px] font-sans font-semibold uppercase tracking-[0.2em] px-3.5 py-1.5 rounded-full shadow-lg backdrop-blur-md">
                            Sold Out
                          </span>
                        </div>
                      )}

                      {/* Wishlist Heart */}
                      <div className="absolute top-3 right-3 z-20">
                        <WishlistButton product={product} variant="icon" />
                      </div>

                      {/* Desktop Hover Interaction Overlay (Keeps mobile photo 100% clean) */}
                      <div className="hidden md:flex absolute bottom-6 left-0 right-0 z-20 justify-center gap-3 opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-[400ms] px-4">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            setQuickViewProduct(product);
                          }}
                          className="flex-1 text-center bg-brand-bg border border-brand-text/10 px-0 py-3 rounded-2xl text-xs font-sans font-medium tracking-widest uppercase text-brand-text shadow-soft hover:bg-brand-text/5 transition-colors"
                        >
                          Quick View
                        </button>
                        {isSoldOut ? (
                          <button
                            disabled
                            className="flex-1 text-center bg-zinc-800/90 text-zinc-400 px-0 py-3 rounded-2xl text-xs font-sans font-medium tracking-widest uppercase shadow-none cursor-not-allowed border border-white/5"
                          >
                            Sold Out
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              useCartStore.getState().addItem({ ...product, quantity: 1 });
                              triggerFlyToCart(e, product.images?.[0] ? getOptimizedImageUrl(product.images[0], 200) : undefined);
                            }}
                            className="flex-1 text-center bg-brand-accent text-white px-0 py-3 rounded-2xl text-xs font-sans font-semibold tracking-widest uppercase shadow-md hover:bg-amber-600 transition-colors"
                          >
                            Add to Bag
                          </button>
                        )}
                      </div>
                    </Link>

                    <div className="flex flex-col font-sans tracking-tight px-1">
                      <span className="text-brand-muted text-[10px] uppercase font-semibold tracking-widest mb-1.5 block">{product.category}</span>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h2 className="text-base md:text-lg font-serif tracking-tight text-brand-text mb-1 group-hover:text-brand-accent transition-colors truncate">
                            {product.name}
                          </h2>
                          <PriceDisplay
                            price={product.price}
                            salePrice={product.salePrice}
                            size="sm"
                            priceClassName="text-brand-accent font-semibold tracking-tight text-sm"
                          />
                        </div>
                        {/* Mobile Quick-Add Button / Sold Out Indicator */}
                        {isSoldOut ? (
                          <span className="md:hidden flex-shrink-0 text-[10px] font-sans uppercase font-bold tracking-wider text-rose-500/90 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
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
                            className="md:hidden flex-shrink-0 w-8 h-8 rounded-full bg-brand-accent/10 hover:bg-brand-accent text-brand-accent hover:text-white flex items-center justify-center transition-colors shadow-sm"
                            aria-label={`Add ${product.name} to bag`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Quick View Modal */}
      <QuickViewModal 
        product={quickViewProduct} 
        isOpen={!!quickViewProduct} 
        onClose={() => setQuickViewProduct(null)} 
      />
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-text/10 border-t-brand-accent rounded-full animate-spin" />
      </div>
    }>
      <ProductsContent />
    </Suspense>
  );
}
