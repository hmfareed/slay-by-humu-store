'use client';

import { Search } from 'lucide-react';
import { STORE_CATEGORIES, type StockFilter } from '@/components/admin/products/types';

interface ProductFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  stockFilter: StockFilter;
  onStockFilterChange: (value: StockFilter) => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  totalCount: number;
  featuredTotal: number;
  lowStockTotal: number;
  soldOutTotal: number;
  waitlistedTotal: number;
}

/** Search box plus stock-level and category filters for the product catalog. */
export default function ProductFilters({
  search,
  onSearchChange,
  stockFilter,
  onStockFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  totalCount,
  featuredTotal,
  lowStockTotal,
  soldOutTotal,
  waitlistedTotal,
}: ProductFiltersProps) {
  return (
    <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
      <div className="relative w-full sm:w-80">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          placeholder="Search by name, specs..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full pl-10 pr-4 py-2 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 text-zinc-900 dark:text-white"
        />
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
        <select
          aria-label="Filter by stock level"
          value={stockFilter}
          onChange={(e) => onStockFilterChange(e.target.value as StockFilter)}
          className="bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs font-medium py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 w-full sm:w-auto text-zinc-700 dark:text-zinc-300"
        >
          <option value="all">All Products ({totalCount})</option>
          <option value="featured">Featured Hero ({featuredTotal})</option>
          <option value="low">Low Stock &lt; 10 ({lowStockTotal})</option>
          <option value="out">Sold Out ({soldOutTotal})</option>
          {waitlistedTotal > 0 && (
            <option value="waitlist">Has Waitlist ({waitlistedTotal})</option>
          )}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => onCategoryFilterChange(e.target.value)}
          className="bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs font-medium py-2.5 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 w-full sm:w-auto text-zinc-700 dark:text-zinc-300"
        >
          <option value="all">All Categories ({totalCount})</option>
          {STORE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
