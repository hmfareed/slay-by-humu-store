'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Package,
  Users,
  ShoppingCart,
  DollarSign,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  TrendingUp,
  MapPin,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { hasSession, setCachedUser } from '@/src/lib/session';
import ProductThumbnail from '@/components/admin/ProductThumbnail';

// Lazy load charting libraries to prevent layout blocking and improve speed
const RevenueChart = dynamic(() => import('@/components/admin/RevenueChart'), {
  ssr: false,
  loading: () => <div className="w-full h-full animate-pulse bg-zinc-100 dark:bg-zinc-800/50 rounded-2xl" />,
});
const OrdersChart = dynamic(() => import('@/components/admin/OrdersChart'), {
  ssr: false,
  loading: () => <div className="w-full h-full animate-pulse bg-zinc-100 dark:bg-zinc-800/50 rounded-2xl" />,
});

interface RecentOrder {
  _id: string;
  orderNumber?: string;
  totalAmount: number;
  status: string;
  paymentStatus?: string;
  stockShortfall?: boolean;
  createdAt: string;
  user?: { _id?: string; name?: string } | null;
  contact?: { name?: string };
  guest?: { name?: string };
}

interface SalesPoint {
  name: string;
  revenue: number;
  orders: number;
}

interface TopProductInsight {
  productId: string;
  name: string;
  category?: string;
  image?: string;
  stock: number | null;
  isSoldOut?: boolean;
  unitsSold: number;
  revenue: number;
  orderCount: number;
}

interface TopRegionInsight {
  region: string;
  orders: number;
  revenue: number;
}

interface DashboardStats {
  totalRevenue: number;
  paidOrders?: number;
  averageOrderValue?: number;
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockCount: number;
  stockShortfallCount?: number;
  recentActivity: RecentOrder[];
  salesTrend: SalesPoint[];
  topProducts?: TopProductInsight[];
  topRegions?: TopRegionInsight[];
}

const TIME_RANGES = [
  { value: '1d', label: 'Last 24 Hours', short: 'last 24 hours' },
  { value: '1w', label: 'Last 7 Days', short: 'last 7 days' },
  { value: '2w', label: 'Last 2 Weeks', short: 'last 2 weeks' },
  { value: '1m', label: 'Last 30 Days', short: 'last 30 days' },
  { value: '3m', label: 'Last 3 Months', short: 'last 3 months' },
  { value: '6m', label: 'Last 6 Months', short: 'last 6 months' },
  { value: '1y', label: 'Last 12 Months', short: 'last 12 months' },
  { value: 'all', label: 'All Time', short: 'all time' },
] as const;

type TimeRangeValue = (typeof TIME_RANGES)[number]['value'];

const recentCustomerName = (order: RecentOrder) => {
  const name = order.contact?.name || order.user?.name || order.guest?.name;
  if (!name) return 'Guest';
  return order.user ? name : `${name} (Guest)`;
};

export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRangeValue>('6m');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    const loadStats = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }

        const res = await fetch(`${API_URL}/admin/stats?range=${timeRange}`, { cache: 'no-store' });
        if (!active) return;

        if (res.status === 401) {
          setCachedUser(null);
          setErrorMessage('Your session has expired. Redirecting to login...');
          setTimeout(() => {
            window.location.href = '/login?expired=true';
          }, 1200);
          return;
        }

        if (res.status === 403) {
          setErrorMessage('Access denied: You are not authorized as an administrator.');
          return;
        }

        const data = await res.json();
        if (!active) return;
        if (data.success) {
          setStats(data.data);
          setErrorMessage(null);
        } else {
          setErrorMessage(data.message || 'Failed to fetch dashboard stats');
        }
      } catch (error) {
        if (!active) return;
        console.error('Error fetching admin stats:', error);
        setErrorMessage('Network error while connecting to server. Please check backend connection.');
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void loadStats();
    return () => {
      active = false;
    };
  }, [timeRange, refreshKey]);

  const triggerRefresh = () => {
    setRefreshing(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  const handleRangeChange = (nextRange: TimeRangeValue) => {
    setRefreshing(true);
    setErrorMessage(null);
    setTimeRange(nextRange);
  };

  const statusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'delivered' || s === 'picked_up' || s === 'completed') {
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    }
    if (s === 'pending') {
      return 'bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30';
    }
    if (s === 'cancelled') {
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    }
    return 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700';
  };

  const paymentBadge = (ps?: string) => {
    const s = (ps || 'unpaid').toLowerCase();
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
    if (s === 'refunded') return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    return 'bg-zinc-100 text-zinc-500 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700';
  };

  const openOrder = (orderId: string) => {
    router.push(`/admin/orders?order=${encodeURIComponent(orderId)}`);
  };

  if (loading && !refreshing) {
    return (
      <div className="space-y-8 pb-10">
        {/* Header Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pulse">
          <div>
            <div className="h-8 w-44 bg-zinc-200 dark:bg-zinc-800 rounded-lg"></div>
            <div className="h-4 w-72 bg-zinc-100 dark:bg-zinc-800/60 rounded-md mt-2"></div>
          </div>
          <div className="h-10 w-56 bg-zinc-200 dark:bg-zinc-800 rounded-xl"></div>
        </div>

        {/* 4 KPI Skeletons */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 md:p-6 shadow-sm animate-pulse">
              <div className="flex justify-between items-start">
                <div className="space-y-3 flex-1">
                  <div className="h-3 w-20 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
                  <div className="h-7 w-28 bg-zinc-300 dark:bg-zinc-700 rounded-lg"></div>
                  <div className="h-3 w-24 bg-zinc-100 dark:bg-zinc-800 rounded"></div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-zinc-200 dark:bg-zinc-800"></div>
              </div>
            </div>
          ))}
        </div>

        {/* Charts Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm animate-pulse">
            <div className="h-6 w-28 bg-zinc-200 dark:bg-zinc-800 rounded mb-6"></div>
            <div className="h-64 md:h-80 w-full bg-zinc-100 dark:bg-zinc-800/50 rounded-xl"></div>
          </div>
          <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm animate-pulse">
            <div className="h-6 w-24 bg-zinc-200 dark:bg-zinc-800 rounded mb-6"></div>
            <div className="h-64 md:h-80 w-full bg-zinc-100 dark:bg-zinc-800/50 rounded-xl"></div>
          </div>
        </div>

        {/* Table Skeleton */}
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm animate-pulse space-y-4">
          <div className="h-6 w-36 bg-zinc-200 dark:bg-zinc-800 rounded"></div>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const activeRange = TIME_RANGES.find((r) => r.value === timeRange) ?? TIME_RANGES[5];
  const isAllTime = timeRange === 'all';
  const shortfallCount = stats?.stockShortfallCount ?? 0;

  const kpis = [
    {
      title: 'Revenue',
      value: `₵${(stats?.totalRevenue || 0).toLocaleString()}`,
      icon: DollarSign,
      subtext: `Paid orders · ${activeRange.short}`,
      href: '/admin/orders',
    },
    {
      title: 'Orders',
      value: (stats?.totalOrders || 0).toLocaleString(),
      icon: ShoppingCart,
      subtext: `Orders placed · ${activeRange.short}`,
      href: '/admin/orders',
    },
    {
      title: isAllTime ? 'Registered Clients' : 'New Customers',
      value: (stats?.totalCustomers || 0).toLocaleString(),
      icon: Users,
      subtext: isAllTime ? 'All registered accounts' : `New signups · ${activeRange.short}`,
      href: '/admin/customers',
    },
    {
      title: 'Low Stock Items',
      value: stats?.lowStockCount || 0,
      icon: Package,
      subtext: 'Current items under 10 units',
      href: '/admin/products?stock=low',
    },
  ];

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Overview
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Atelier performance for <span className="font-medium text-zinc-700 dark:text-zinc-200">{activeRange.label.toLowerCase()}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Dashboard time range"
            value={timeRange}
            onChange={(e) => handleRangeChange(e.target.value as TimeRangeValue)}
            className="bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059] text-zinc-800 dark:text-zinc-200 font-medium shadow-sm cursor-pointer"
          >
            {TIME_RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={triggerRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm disabled:opacity-60"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-[#C5A059]' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="flex-shrink-0" />
            <p className="text-sm font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={triggerRefresh}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-semibold transition-all"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Urgent Stock Shortfall Alert Banner */}
      {shortfallCount > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-3">
            <AlertTriangle size={19} className="flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-sm font-medium">
              {shortfallCount} paid {shortfallCount === 1 ? 'order is' : 'orders are'} short on stock and need restocking or a refund.
            </p>
          </div>
          <Link
            href="/admin/orders?shortfall=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white rounded-xl text-xs font-semibold transition-all shrink-0"
          >
            Review Orders <ChevronRight size={14} />
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.title}
              href={kpi.href}
              className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-5 md:p-6 shadow-sm hover:border-[#C5A059]/60 hover:shadow-md transition-all duration-200 relative group block"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider font-sans flex items-center gap-1">
                    <span className="truncate">{kpi.title}</span>
                    <ChevronRight
                      size={12}
                      className="text-[#C5A059] opacity-0 -translate-x-0.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all shrink-0"
                    />
                  </p>
                  <h3 className="text-2xl md:text-3xl font-bold font-serif text-zinc-900 dark:text-white tabular-nums tracking-tight pt-1">
                    {kpi.value}
                  </h3>
                  <p className="text-[11px] text-zinc-400 dark:text-zinc-500 pt-0.5">
                    {kpi.subtext}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#C5A059]/10 text-[#C5A059] group-hover:bg-[#C5A059] group-hover:text-white transition-colors duration-200 flex-shrink-0">
                  <Icon size={18} />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm">
          <div className="mb-6">
            <h3 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Revenue Trajectory</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Paid sales volume · {activeRange.short}</p>
          </div>
          <div className="h-64 md:h-80 w-full">
            {stats?.salesTrend && stats.salesTrend.length > 0 ? (
              <RevenueChart data={stats.salesTrend} />
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-zinc-500">
                No orders in this period yet
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm">
          <div className="mb-6">
            <h3 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Order Frequency</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Orders placed · {activeRange.short}</p>
          </div>
          <div className="h-64 md:h-80 w-full">
            {stats?.salesTrend && stats.salesTrend.length > 0 ? (
              <OrdersChart data={stats.salesTrend} />
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-zinc-500">
                No orders in this period yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sales Insights: Best-Selling Pieces & Top Delivery Regions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Selling Products */}
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-[#C5A059]/10 text-[#C5A059] shrink-0">
                <TrendingUp size={16} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">
                  Top Selling Pieces
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Confirmed paid sales · {activeRange.short}
                </p>
              </div>
            </div>
            <Link
              href="/admin/products"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C5A059] hover:text-[#b08d4b] uppercase tracking-wider shrink-0"
            >
              Catalog <ChevronRight size={14} />
            </Link>
          </div>

          {stats?.topProducts && stats.topProducts.length > 0 ? (
            <div className="space-y-3.5">
              {stats.topProducts.map((item, idx) => {
                const maxRev = Math.max(1, stats.topProducts?.[0]?.revenue || 1);
                const widthPct = Math.max(8, Math.round((item.revenue / maxRev) * 100));
                const isOut = Boolean(item.isSoldOut || (item.stock !== null && item.stock <= 0));
                const isLow = !isOut && item.stock !== null && item.stock <= 3;

                return (
                  <Link
                    key={item.productId}
                    href={`/admin/products?search=${encodeURIComponent(item.name)}`}
                    className="group block rounded-xl p-2.5 -mx-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 text-xs font-mono font-bold text-zinc-400 text-center shrink-0">
                          #{idx + 1}
                        </span>
                        <ProductThumbnail src={item.image} name={item.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors truncate">
                              {item.name}
                            </p>
                            {isOut && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold uppercase shrink-0">
                                Sold Out
                              </span>
                            )}
                            {isLow && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-bold shrink-0">
                                {item.stock} left
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                            {item.unitsSold} {item.unitsSold === 1 ? 'unit' : 'units'} sold
                            {item.category ? ` · ${item.category}` : ''}
                          </p>
                        </div>
                      </div>
                      <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-white tabular-nums shrink-0">
                        ₵{Number(item.revenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="mt-2 ml-8 h-1 rounded-full bg-zinc-100 dark:bg-zinc-800/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C5A059]/80"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-10 text-center text-sm text-zinc-500">
              No paid product sales in this period yet.
            </div>
          )}
        </div>

        {/* Top Delivery Regions */}
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-[#C5A059]/10 text-[#C5A059] shrink-0">
                <MapPin size={16} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">
                  Top Regions
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Where paid orders ship · {activeRange.short}
                </p>
              </div>
            </div>
            {(stats?.averageOrderValue ?? 0) > 0 && (
              <div className="text-right shrink-0">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
                  Avg Order
                </p>
                <p className="font-mono text-xs font-bold text-[#C5A059] tabular-nums">
                  ₵{Number(stats?.averageOrderValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            )}
          </div>

          {stats?.topRegions && stats.topRegions.length > 0 ? (
            <div className="space-y-4">
              {stats.topRegions.map((row) => {
                const totalRev = Math.max(1, stats.totalRevenue || 1);
                const sharePct = Math.min(100, Math.round((row.revenue / totalRev) * 100));
                const maxRegionRev = Math.max(1, stats.topRegions?.[0]?.revenue || 1);
                const barPct = Math.max(8, Math.round((row.revenue / maxRegionRev) * 100));

                return (
                  <div key={row.region} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {row.region}
                        </span>
                        <span className="text-xs text-zinc-500 ml-2 tabular-nums">
                          {row.orders} {row.orders === 1 ? 'order' : 'orders'} · {sharePct}%
                        </span>
                      </div>
                      <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-white tabular-nums shrink-0">
                        ₵{Number(row.revenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C5A059]"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-10 text-center text-sm text-zinc-500">
              No paid regional orders in this period yet.
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders Section */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800/80 flex justify-between items-center">
          <div>
            <h3 className="font-serif text-lg font-semibold text-zinc-900 dark:text-white">Recent Transactions</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Latest orders · {activeRange.short} — click any order to inspect
            </p>
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C5A059] hover:text-[#b08d4b] uppercase tracking-wider active:scale-95 transition-all"
          >
            All Orders <ChevronRight size={14} />
          </Link>
        </div>

        {/* Mobile Cards for Recent Orders */}
        <div className="block md:hidden divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {stats?.recentActivity && stats.recentActivity.length > 0 ? (
            stats.recentActivity.map((order) => (
              <Link
                key={order._id}
                href={`/admin/orders?order=${encodeURIComponent(order._id)}`}
                className="p-4 flex justify-between items-center hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50 transition-colors"
              >
                <div className="min-w-0 pr-3">
                  <p className="font-mono text-xs font-bold text-zinc-900 dark:text-white tabular-nums">
                    {order.orderNumber || `#${order._id.substring(0, 8)}`}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate mt-0.5">
                    {recentCustomerName(order)}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                    {new Date(order.createdAt).toLocaleDateString()}{' '}
                    {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-white tabular-nums">
                    ₵{Number(order.totalAmount || 0).toLocaleString()}
                  </p>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider ${statusBadge(order.status)}`}
                  >
                    {(order.status || '').replace(/_/g, ' ')}
                  </span>
                </div>
              </Link>
            ))
          ) : (
            <div className="p-10 text-center text-zinc-500 text-sm">No recent transactions recorded.</div>
          )}
        </div>

        {/* PC Table for Recent Orders */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-zinc-50/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider font-semibold border-b border-zinc-100 dark:border-zinc-800/60">
              <tr>
                <th className="px-6 py-3.5">Order ID</th>
                <th className="px-6 py-3.5">Customer</th>
                <th className="px-6 py-3.5">Date &amp; Time</th>
                <th className="px-6 py-3.5">Payment</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
              {stats?.recentActivity && stats.recentActivity.length > 0 ? (
                stats.recentActivity.map((order) => (
                  <tr
                    key={order._id}
                    onClick={() => openOrder(order._id)}
                    className="cursor-pointer hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors group"
                  >
                    <td className="px-6 py-4 font-mono font-medium text-xs text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors tabular-nums">
                      <Link
                        href={`/admin/orders?order=${encodeURIComponent(order._id)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1"
                      >
                        {order.orderNumber || `#${order._id.substring(0, 8)}`}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {recentCustomerName(order)}
                    </td>
                    <td className="px-6 py-4 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {new Date(order.createdAt).toLocaleDateString()} at{' '}
                      {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${paymentBadge(order.paymentStatus)}`}
                      >
                        {order.paymentStatus || 'unpaid'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${statusBadge(order.status)}`}>
                        {(order.status || '').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-medium text-zinc-900 dark:text-white tabular-nums">
                      ₵{Number(order.totalAmount || 0).toLocaleString()}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-zinc-500 text-sm">
                    No recent orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
