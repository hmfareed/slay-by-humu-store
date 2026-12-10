'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Star,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { setCachedUser } from '@/src/lib/session';
import { isOnSale } from '@/src/lib/pricing';
import ProductThumbnail from '@/components/admin/ProductThumbnail';

interface SearchProduct {
  _id: string;
  name: string;
  category: string;
  price: number;
  salePrice: number | null;
  stock: number;
  isSoldOut: boolean;
  image: string | null;
}

interface SearchOrder {
  _id: string;
  orderNumber: string | null;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  createdAt: string;
  isGuest: boolean;
  customerName: string;
  customerEmail: string | null;
  itemCount: number;
}

interface SearchCustomer {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isActive: boolean;
  avatar: string;
  createdAt: string;
}

interface SearchReview {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  userName: string;
  userEmail: string | null;
  productId: string | null;
  productName: string;
}

interface AdminSearchResponse {
  query: string;
  products: SearchProduct[];
  orders: SearchOrder[];
  customers: SearchCustomer[];
  reviews: SearchReview[];
}

interface NavShortcut {
  id: string;
  name: string;
  description: string;
  href: string;
  keywords: string[];
  icon: typeof LayoutDashboard;
}

const ADMIN_PAGES: NavShortcut[] = [
  {
    id: 'page-dashboard',
    name: 'Dashboard',
    description: 'Revenue overview, order trends, and recent transactions',
    href: '/admin',
    keywords: ['overview', 'stats', 'analytics', 'revenue', 'charts', 'home'],
    icon: LayoutDashboard,
  },
  {
    id: 'page-products',
    name: 'Products',
    description: 'Catalog, inventory, pricing, and stock levels',
    href: '/admin/products',
    keywords: ['catalog', 'inventory', 'stock', 'wigs', 'hair', 'items', 'add product'],
    icon: ShoppingBag,
  },
  {
    id: 'page-orders',
    name: 'Orders',
    description: 'Client orders ledger, fulfillment, and payment status',
    href: '/admin/orders',
    keywords: ['transactions', 'sales', 'shipping', 'delivery', 'payments', 'ledger'],
    icon: ShoppingCart,
  },
  {
    id: 'page-customers',
    name: 'Customers',
    description: 'Registered client directory and account permissions',
    href: '/admin/customers',
    keywords: ['clients', 'users', 'accounts', 'directory', 'members'],
    icon: Users,
  },
  {
    id: 'page-reviews',
    name: 'Reviews',
    description: 'Customer ratings, testimonials, and moderation',
    href: '/admin/reviews',
    keywords: ['ratings', 'feedback', 'stars', 'testimonials'],
    icon: Star,
  },
  {
    id: 'page-messages',
    name: 'Messages',
    description: 'Send broadcast or targeted client notifications',
    href: '/admin/messages',
    keywords: ['notifications', 'broadcast', 'announcements', 'inbox'],
    icon: MessageSquare,
  },
  {
    id: 'page-errors',
    name: 'Errors',
    description: 'Recorded server, API, and browser error events',
    href: '/admin/errors',
    keywords: ['logs', 'bugs', 'issues', 'monitoring', 'crashes', 'alerts'],
    icon: TriangleAlert,
  },
  {
    id: 'page-settings',
    name: 'Settings',
    description: 'Store preferences, delivery fees, and notifications',
    href: '/admin/settings',
    keywords: ['store', 'delivery fee', 'currency', 'config', 'preferences'],
    icon: Settings,
  },
];

const EMPTY_RESULTS: AdminSearchResponse = {
  query: '',
  products: [],
  orders: [],
  customers: [],
  reviews: [],
};

const statusPillClass = (status: string) => {
  const s = (status || '').toLowerCase();
  if (s === 'delivered' || s === 'picked_up' || s === 'completed') {
    return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
  }
  if (s === 'shipped' || s === 'processing') {
    return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
  }
  if (s === 'cancelled') {
    return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
  }
  return 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30';
};

const formatCurrency = (amount: number) =>
  `₵${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default function AdminSearchBar() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AdminSearchResponse>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retryCount, setRetryCount] = useState(0);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
    setIsMobileOpen(false);
    setActiveIndex(-1);
  }

  const containerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();

  // Instant client-side navigation matches for admin pages
  const matchedPages = useMemo(() => {
    if (!trimmedQuery) return [];
    const lower = trimmedQuery.toLowerCase();
    return ADMIN_PAGES.filter(
      (page) =>
        page.name.toLowerCase().includes(lower) ||
        page.description.toLowerCase().includes(lower) ||
        page.keywords.some((kw) => kw.toLowerCase().includes(lower)),
    ).slice(0, 3);
  }, [trimmedQuery]);

  // Flat list of navigable destinations for keyboard arrow + Enter navigation
  const flatItems = useMemo(() => {
    const items: { id: string; href: string }[] = [];
    for (const page of matchedPages) {
      items.push({ id: page.id, href: page.href });
    }
    for (const product of results.products) {
      items.push({
        id: `product-${product._id}`,
        href: `/admin/products?search=${encodeURIComponent(product.name)}`,
      });
    }
    for (const order of results.orders) {
      const searchVal = order.orderNumber || order._id;
      items.push({
        id: `order-${order._id}`,
        href: `/admin/orders?search=${encodeURIComponent(searchVal)}&order=${encodeURIComponent(order._id)}`,
      });
    }
    for (const customer of results.customers) {
      items.push({
        id: `customer-${customer._id}`,
        href: `/admin/customers/${customer._id}`,
      });
    }
    for (const review of results.reviews) {
      const term = review.productName !== 'Deleted Product' ? review.productName : review.userName;
      items.push({
        id: `review-${review._id}`,
        href: `/admin/reviews?search=${encodeURIComponent(term)}`,
      });
    }
    return items;
  }, [matchedPages, results]);

  const itemIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    flatItems.forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, [flatItems]);

  const totalResults = flatItems.length;

  const closeSearch = useCallback(() => {
    setIsOpen(false);
    setIsMobileOpen(false);
    setActiveIndex(-1);
  }, []);

  const navigateTo = useCallback(
    (href: string) => {
      closeSearch();
      router.push(href);
    },
    [closeSearch, router],
  );

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [closeSearch]);

  // Global Cmd+K / Ctrl+K shortcut to focus search
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (window.matchMedia('(max-width: 767px)').matches) {
          setIsMobileOpen(true);
          setIsOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 0);
        } else {
          desktopInputRef.current?.focus();
          if (trimmedQuery) setIsOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [trimmedQuery]);

  // Debounced server search with AbortController so stale responses never overwrite newer queries
  useEffect(() => {
    if (!trimmedQuery) return;
    const controller = new AbortController();

    const debounce = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_URL}/admin/search?q=${encodeURIComponent(trimmedQuery)}&limit=5`,
          { signal: controller.signal },
        );

        if (res.status === 401) {
          setCachedUser(null);
          setError('Your session has expired. Redirecting to login...');
          setTimeout(() => {
            window.location.href = '/login?expired=true';
          }, 1200);
          return;
        }

        if (res.status === 403) {
          setError('You are not authorized to search admin records.');
          setResults(EMPTY_RESULTS);
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          setError(data?.message || 'Search failed. Please try again.');
          setResults(EMPTY_RESULTS);
          return;
        }

        setResults({
          query: data.query ?? trimmedQuery,
          products: Array.isArray(data.products) ? data.products : [],
          orders: Array.isArray(data.orders) ? data.orders : [],
          customers: Array.isArray(data.customers) ? data.customers : [],
          reviews: Array.isArray(data.reviews) ? data.reviews : [],
        });
        setActiveIndex(-1);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Admin search error:', err);
        setError('Unable to reach the server. Please try again.');
        setResults(EMPTY_RESULTS);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(debounce);
      controller.abort();
    };
  }, [trimmedQuery, retryCount]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setError(null);
    setActiveIndex(-1);
    if (value.trim()) {
      setIsOpen(true);
      setLoading(true);
    } else {
      setIsOpen(false);
      setLoading(false);
      setResults(EMPTY_RESULTS);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
      (event.currentTarget as HTMLInputElement).blur();
      return;
    }

    if (!isOpen && trimmedQuery && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (totalResults === 0) return;
      setActiveIndex((prev) => (prev + 1) % totalResults);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (totalResults === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? totalResults - 1 : prev - 1));
    } else if (event.key === 'Enter') {
      if (totalResults === 0) return;
      event.preventDefault();
      const target = flatItems[activeIndex >= 0 ? activeIndex : 0];
      if (target) navigateTo(target.href);
    }
  };

  const handleClear = () => {
    setQuery('');
    setResults(EMPTY_RESULTS);
    setLoading(false);
    setError(null);
    setIsOpen(false);
    setActiveIndex(-1);
    if (isMobileOpen) {
      mobileInputRef.current?.focus();
    } else {
      desktopInputRef.current?.focus();
    }
  };

  const resultsDropdown = isOpen && trimmedQuery.length > 0 && (
    <div
      id="admin-search-listbox"
      role="listbox"
      aria-label="Admin search results"
      className="absolute top-full left-0 right-0 md:right-auto md:w-[30rem] lg:w-[34rem] mt-2 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-50"
    >
      {error ? (
        <div className="p-5 flex items-center justify-between gap-3 text-rose-600 dark:text-rose-400">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setLoading(true);
              setRetryCount((c) => c + 1);
            }}
            className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      ) : loading && totalResults === 0 ? (
        <div className="p-6 flex items-center justify-center gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
          <Loader2 size={16} className="animate-spin text-[#C5A059]" />
          <span>Searching atelier for &ldquo;{trimmedQuery}&rdquo;...</span>
        </div>
      ) : totalResults === 0 ? (
        <div className="p-6 text-center">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No results found for &ldquo;{trimmedQuery}&rdquo;
          </p>
          <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
            Try searching by product name, order number, customer name, email, or phone.
          </p>
        </div>
      ) : (
        <div className="max-h-[70vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {/* Pages / Quick Navigation */}
          {matchedPages.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Pages
              </div>
              {matchedPages.map((page) => {
                const Icon = page.icon;
                const idx = itemIndexMap.get(page.id) ?? -1;
                const isActive = idx === activeIndex;
                return (
                  <Link
                    key={page.id}
                    href={page.href}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={closeSearch}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#C5A059]/10 text-zinc-900 dark:text-white'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-[#C5A059] shrink-0">
                      <Icon size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">{page.name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{page.description}</p>
                    </div>
                    <ArrowRight size={14} className="text-zinc-400 shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}

          {/* Products */}
          {results.products.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Products ({results.products.length})
                </span>
                <Link
                  href={`/admin/products?search=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeSearch}
                  className="text-[11px] font-medium text-[#C5A059] hover:underline"
                >
                  Filter in Products
                </Link>
              </div>
              {results.products.map((product) => {
                const id = `product-${product._id}`;
                const idx = itemIndexMap.get(id) ?? -1;
                const isActive = idx === activeIndex;
                const onSale = isOnSale(product);
                return (
                  <Link
                    key={product._id}
                    href={`/admin/products?search=${encodeURIComponent(product.name)}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={closeSearch}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#C5A059]/10'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <ProductThumbnail
                      src={product.image}
                      name={product.name}
                      size="sm"
                      className="!w-9 !h-9 !rounded-lg"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">{product.name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {product.category} &middot;{' '}
                        {product.isSoldOut || product.stock <= 0 ? (
                          <span className="text-rose-500 font-medium">Sold out</span>
                        ) : (
                          <span>{product.stock} in stock</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {formatCurrency(onSale && product.salePrice != null ? product.salePrice : product.price)}
                      </p>
                      {onSale && (
                        <p className="font-mono text-[10px] text-zinc-400 line-through tabular-nums">
                          {formatCurrency(product.price)}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Orders */}
          {results.orders.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Orders ({results.orders.length})
                </span>
                <Link
                  href={`/admin/orders?search=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeSearch}
                  className="text-[11px] font-medium text-[#C5A059] hover:underline"
                >
                  Filter in Orders
                </Link>
              </div>
              {results.orders.map((order) => {
                const id = `order-${order._id}`;
                const idx = itemIndexMap.get(id) ?? -1;
                const isActive = idx === activeIndex;
                const displayCode = order.orderNumber || `#${order._id.slice(0, 8)}`;
                const searchVal = order.orderNumber || order._id;
                return (
                  <Link
                    key={order._id}
                    href={`/admin/orders?search=${encodeURIComponent(searchVal)}&order=${encodeURIComponent(order._id)}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={closeSearch}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#C5A059]/10'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400 shrink-0">
                      <ShoppingCart size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-white truncate">
                          {displayCode}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize border ${statusPillClass(order.status)}`}
                        >
                          {order.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {order.customerName}
                        {order.itemCount > 0 ? ` · ${order.itemCount} item${order.itemCount === 1 ? '' : 's'}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-white tabular-nums">
                        {formatCurrency(order.totalAmount)}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-400">
                        {order.paymentStatus}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Customers */}
          {results.customers.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Customers ({results.customers.length})
                </span>
                <Link
                  href={`/admin/customers?search=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeSearch}
                  className="text-[11px] font-medium text-[#C5A059] hover:underline"
                >
                  Filter in Customers
                </Link>
              </div>
              {results.customers.map((customer) => {
                const id = `customer-${customer._id}`;
                const idx = itemIndexMap.get(id) ?? -1;
                const isActive = idx === activeIndex;
                const initials = (customer.name || '?')
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <Link
                    key={customer._id}
                    href={`/admin/customers/${customer._id}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={closeSearch}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#C5A059]/10'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-zinc-900 dark:bg-zinc-800 text-[#C5A059] flex items-center justify-center text-xs font-serif font-semibold shrink-0">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">{customer.name}</p>
                        {customer.role === 'admin' && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-[#C5A059]/15 text-[#C5A059]">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {customer.email}
                        {customer.phone ? ` · ${customer.phone}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                        customer.isActive
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {customer.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Reviews */}
          {results.reviews.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Reviews ({results.reviews.length})
                </span>
                <Link
                  href={`/admin/reviews?search=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeSearch}
                  className="text-[11px] font-medium text-[#C5A059] hover:underline"
                >
                  Filter in Reviews
                </Link>
              </div>
              {results.reviews.map((review) => {
                const id = `review-${review._id}`;
                const idx = itemIndexMap.get(id) ?? -1;
                const isActive = idx === activeIndex;
                const term = review.productName !== 'Deleted Product' ? review.productName : review.userName;
                return (
                  <Link
                    key={review._id}
                    href={`/admin/reviews?search=${encodeURIComponent(term)}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={closeSearch}
                    className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                      isActive
                        ? 'bg-[#C5A059]/10'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#C5A059]/10 text-[#C5A059] flex items-center justify-center gap-0.5 text-xs font-bold shrink-0">
                      <span>{review.rating}</span>
                      <Star size={11} className="fill-current" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                        {review.productName}{' '}
                        <span className="font-normal text-zinc-400">by {review.userName}</span>
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        &ldquo;{review.comment}&rdquo;
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Footer hint */}
          <div className="px-4 py-2 bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>
              {loading ? 'Updating results...' : `${totalResults} match${totalResults === 1 ? '' : 'es'}`}
            </span>
            <span className="hidden sm:inline">↑↓ to navigate · Enter to open · Esc to close</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      {/* Desktop Search Input */}
      <div className="hidden md:flex items-center bg-zinc-100/80 dark:bg-zinc-900/80 rounded-xl px-3.5 py-2 border border-zinc-200 dark:border-zinc-800 focus-within:ring-2 focus-within:ring-[#C5A059]/40 focus-within:border-[#C5A059]/60 transition-all w-72 lg:w-96">
        <Search size={16} className="text-zinc-400 shrink-0" />
        <input
          ref={desktopInputRef}
          type="text"
          role="combobox"
          aria-label="Quick search across atelier"
          aria-expanded={isOpen && trimmedQuery.length > 0}
          aria-controls="admin-search-listbox"
          aria-autocomplete="list"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => {
            if (trimmedQuery) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Quick search across atelier..."
          className="bg-transparent border-none focus:outline-none text-sm ml-2.5 flex-1 min-w-0 text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 font-sans"
        />
        {loading ? (
          <Loader2 size={15} className="text-[#C5A059] animate-spin shrink-0 ml-2" />
        ) : query ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 rounded transition-colors shrink-0 ml-1"
          >
            <X size={15} />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-zinc-400 bg-white/80 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded shrink-0 ml-2">
            Ctrl K
          </kbd>
        )}
      </div>

      {/* Desktop Results Dropdown */}
      <div className="hidden md:block">{resultsDropdown}</div>

      {/* Mobile Search Trigger */}
      <button
        type="button"
        onClick={() => {
          setIsMobileOpen((prev) => !prev);
          setIsOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 0);
        }}
        aria-label="Open admin search"
        aria-expanded={isMobileOpen}
        className="md:hidden p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 active:scale-95 transition-all"
      >
        <Search size={20} />
      </button>

      {/* Mobile Expandable Search Panel */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-x-0 top-20 px-4 py-3 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 shadow-lg z-40">
          <div className="relative">
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-900 rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 focus-within:ring-2 focus-within:ring-[#C5A059]/40 focus-within:border-[#C5A059]/60">
              <Search size={16} className="text-zinc-400 shrink-0" />
              <input
                ref={mobileInputRef}
                type="text"
                role="combobox"
                aria-label="Quick search across atelier"
                aria-expanded={isOpen && trimmedQuery.length > 0}
                aria-controls="admin-search-listbox"
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value.trim()) setIsOpen(true);
                  else setIsOpen(false);
                }}
                onFocus={() => {
                  if (trimmedQuery) setIsOpen(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search products, orders, clients..."
                className="bg-transparent border-none focus:outline-none text-sm ml-2.5 flex-1 min-w-0 text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 font-sans"
              />
              {loading ? (
                <Loader2 size={15} className="text-[#C5A059] animate-spin shrink-0 ml-2" />
              ) : query ? (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear search"
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 shrink-0 ml-1"
                >
                  <X size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={closeSearch}
                  aria-label="Close search"
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 shrink-0 ml-1"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {resultsDropdown}
          </div>
        </div>
      )}
    </div>
  );
}
