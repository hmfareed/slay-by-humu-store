'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Star,
  Trash2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  X,
  ExternalLink,
  MessageSquareQuote,
  BadgeCheck,
} from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { hasSession, setCachedUser } from '@/src/lib/session';
import { getOptimizedImageUrl } from '@/src/lib/images';
import ProductThumbnail from '@/components/admin/ProductThumbnail';

interface ReviewUser {
  _id: string;
  name: string;
  email: string;
  avatar?: string;
}

interface ReviewProduct {
  _id: string;
  name: string;
  images?: string[];
  category?: string;
}

interface AdminReview {
  _id: string;
  rating: number;
  comment: string;
  images?: string[];
  verifiedPurchase?: boolean;
  user: ReviewUser | null;
  product: ReviewProduct | null;
  createdAt: string;
}

const RATING_FILTERS = [0, 5, 4, 3, 2, 1] as const;

function AdminReviewsContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const [prevUrlSearch, setPrevUrlSearch] = useState<string | null>(urlSearch);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState(urlSearch ?? '');
  const [ratingFilter, setRatingFilter] = useState<number>(0);

  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }

  // In-app confirmation dialog & lightbox state
  const [reviewToDelete, setReviewToDelete] = useState<AdminReview | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const triggerRefresh = () => {
    setLoading(true);
    setErrorMessage(null);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        if (!hasSession()) {
          window.location.href = '/login';
          return;
        }

        const res = await fetch(`${API_URL}/admin/reviews`);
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
          setReviews([]);
          return;
        }

        const data = await res.json();
        if (!active) return;
        if (res.ok && Array.isArray(data)) {
          setReviews(data);
        } else {
          setErrorMessage(data?.message || 'Failed to load reviews');
          setReviews([]);
        }
      } catch (error) {
        if (!active) return;
        console.error('Error fetching reviews:', error);
        setErrorMessage('Network error while connecting to server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewImage) {
        setPreviewImage(null);
      } else if (reviewToDelete && !isDeleting) {
        setReviewToDelete(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewImage, reviewToDelete, isDeleting]);

  const handleDeleteConfirmed = async (review: AdminReview) => {
    setIsDeleting(true);
    try {
      const res = await fetch(`${API_URL}/admin/reviews/${review._id}`, {
        method: 'DELETE',
      });

      if (res.status === 401) {
        setCachedUser(null);
        setReviewToDelete(null);
        showToast('error', 'Your session has expired. Redirecting to login...');
        setTimeout(() => {
          window.location.href = '/login?expired=true';
        }, 1200);
        return;
      }

      if (res.ok) {
        setReviews((prev) => prev.filter((item) => item._id !== review._id));
        setReviewToDelete(null);
        showToast('success', 'Customer review has been permanently deleted.');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast('error', data.message || 'Failed to delete review');
      }
    } catch (error) {
      console.error('Delete review error:', error);
      showToast('error', 'Network error while deleting review');
    } finally {
      setIsDeleting(false);
    }
  };

  const query = search.trim().toLowerCase();
  const filteredReviews = reviews.filter((review) => {
    if (ratingFilter > 0 && review.rating !== ratingFilter) return false;
    if (!query) return true;
    return (
      (review.product?.name || '').toLowerCase().includes(query) ||
      (review.user?.name || '').toLowerCase().includes(query) ||
      (review.user?.email || '').toLowerCase().includes(query) ||
      (review.comment || '').toLowerCase().includes(query)
    );
  });

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1)
      : '—';
  const reviewsWithPhotos = reviews.filter((r) => (r.images?.length ?? 0) > 0).length;
  const hasActiveFilters = Boolean(query) || ratingFilter > 0;

  const renderStars = (rating: number, size = 14) => (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          className={
            star <= rating
              ? 'fill-[#C5A059] text-[#C5A059]'
              : 'text-zinc-200 dark:text-zinc-700'
          }
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-8 pb-12 relative">
      {/* In-App Floating Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-6 right-6 z-[300] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold uppercase tracking-wider backdrop-blur-md ${
              notification.type === 'success'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-[#C5A059]/40'
                : 'bg-rose-950/95 text-rose-200 border-rose-800'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 size={16} className="text-[#C5A059] flex-shrink-0" />
            ) : (
              <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
            )}
            <span>{notification.message}</span>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="ml-2 p-1 text-zinc-400 hover:text-white dark:hover:text-zinc-900 transition-colors"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Customer Reviews
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            View product reviews from customers across the store and remove unwanted entries.
          </p>
        </div>
        <button
          type="button"
          onClick={triggerRefresh}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all duration-150 shadow-sm self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin text-[#C5A059]' : ''} />
          Refresh Reviews
        </button>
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
            className="flex items-center gap-2 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold active:scale-95 transition-all"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-3 md:gap-6">
        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm hover:border-[#C5A059]/40 transition-colors">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Total Reviews
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {totalReviews}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Across all products</p>
        </div>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm hover:border-[#C5A059]/40 transition-colors">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            Average Rating
          </p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight">
              {averageRating}
            </p>
            {totalReviews > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#C5A059]">
                <Star size={13} className="fill-[#C5A059] text-[#C5A059]" /> / 5
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Storewide score</p>
        </div>

        <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 md:p-6 shadow-sm hover:border-[#C5A059]/40 transition-colors">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 font-sans">
            With Photos
          </p>
          <p className="font-serif text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tabular-nums tracking-tight mt-1">
            {reviewsWithPhotos}
          </p>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5">Customer uploads</p>
        </div>
      </div>

      {/* Search & Rating Filter Toolbar */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
          <input
            type="text"
            placeholder="Search by product, customer name, email, or review text..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 focus:border-[#C5A059]/60 transition-all text-zinc-800 dark:text-zinc-200 text-sm font-sans"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
          {RATING_FILTERS.map((stars) => {
            const active = ratingFilter === stars;
            const count =
              stars === 0
                ? reviews.length
                : reviews.filter((r) => r.rating === stars).length;

            return (
              <button
                key={stars}
                type="button"
                onClick={() => setRatingFilter(stars)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-[#C5A059] dark:text-zinc-900'
                    : 'bg-zinc-50 dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {stars === 0 ? (
                  <span>All</span>
                ) : (
                  <>
                    <span>{stars}</span>
                    <Star
                      size={11}
                      className={active ? 'fill-current' : 'fill-[#C5A059] text-[#C5A059]'}
                    />
                  </>
                )}
                <span className="tabular-nums opacity-70 ml-0.5">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reviews List */}
      <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex flex-col sm:flex-row gap-4 p-4 rounded-xl border border-zinc-100 dark:border-zinc-800/60"
              >
                <div className="w-14 h-14 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex-shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  <div className="h-3 w-36 bg-zinc-100 dark:bg-zinc-800/60 rounded" />
                  <div className="h-10 w-full bg-zinc-100 dark:bg-zinc-800/40 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-14 text-center">
            <MessageSquareQuote className="mx-auto mb-3 text-zinc-300 dark:text-zinc-700" size={32} />
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {hasActiveFilters ? 'No reviews match your filters' : 'No customer reviews yet'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              {hasActiveFilters
                ? 'Try clearing your search term or selecting a different rating filter.'
                : 'Reviews submitted by customers on product pages will appear here.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setRatingFilter(0);
                }}
                className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
            {filteredReviews.map((review) => (
              <li
                key={review._id}
                className="p-5 md:p-6 hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30 transition-colors"
              >
                <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-6">
                  {/* Product Summary */}
                  <div className="flex items-center gap-3 md:w-60 flex-shrink-0">
                    <ProductThumbnail
                      src={review.product?.images?.[0]}
                      name={review.product?.name || 'Deleted Product'}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      {review.product ? (
                        <Link
                          href={`/products/${review.product._id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group inline-flex items-center gap-1 font-semibold text-sm text-zinc-900 dark:text-white hover:text-[#C5A059] transition-colors max-w-full"
                        >
                          <span className="truncate">{review.product.name}</span>
                          <ExternalLink
                            size={12}
                            className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </Link>
                      ) : (
                        <span className="text-sm font-medium italic text-zinc-400 dark:text-zinc-500">
                          Deleted Product
                        </span>
                      )}
                      {review.product?.category && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {review.product.category}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Review Body */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Reviewer info */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center font-serif font-bold text-xs text-[#C5A059] bg-zinc-900 dark:bg-zinc-800 border border-[#C5A059]/30 overflow-hidden flex-shrink-0">
                          {review.user?.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element -- stored avatar URL is not guaranteed to be on an images.remotePatterns host; matches the other avatar imgs
                            <img
                              src={review.user.avatar}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (review.user?.name || '?').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {review.user ? (
                              <Link
                                href={`/admin/customers/${review.user._id}`}
                                className="text-sm font-semibold text-zinc-900 dark:text-white hover:text-[#C5A059] transition-colors truncate"
                              >
                                {review.user.name}
                              </Link>
                            ) : (
                              <span className="text-sm font-medium italic text-zinc-400 dark:text-zinc-500">
                                Deleted Customer
                              </span>
                            )}
                            {review.verifiedPurchase && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                <BadgeCheck size={11} aria-hidden="true" />
                                Verified Buyer
                              </span>
                            )}
                          </div>
                          {review.user?.email && (
                            <p className="text-xs text-zinc-500 truncate">{review.user.email}</p>
                          )}
                        </div>
                      </div>

                      {/* Rating + Date */}
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          {renderStars(review.rating)}
                          <span className="text-xs font-mono font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                            {review.rating}/5
                          </span>
                        </div>
                        <span className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                          {new Date(review.createdAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Comment */}
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                      {review.comment}
                    </p>

                    {/* Attached Review Photos */}
                    {review.images && review.images.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {review.images.map((img, idx) => (
                          <button
                            key={`${review._id}-img-${idx}`}
                            type="button"
                            onClick={() => setPreviewImage(img)}
                            className="w-16 h-16 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 hover:border-[#C5A059] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C5A059]/50"
                            title="View full photo"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- src is already a /_next/image optimizer URL from getOptimizedImageUrl */}
                            <img
                              src={getOptimizedImageUrl(img, 256)}
                              alt={`Review photo ${idx + 1}`}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Delete Action */}
                  <div className="flex items-center justify-end md:justify-start flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setReviewToDelete(review)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-600 hover:text-white active:scale-95 transition-all"
                      title="Delete review"
                      aria-label={`Delete review by ${review.user?.name || 'customer'}`}
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Delete Review Confirmation Modal */}
      <AnimatePresence>
        {reviewToDelete && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isDeleting && setReviewToDelete(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-[#121212] rounded-2xl p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center mb-4 mx-auto text-rose-600">
                <Trash2 size={22} />
              </div>
              <div className="text-center mb-5">
                <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-2">
                  Delete Customer Review?
                </h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs leading-relaxed">
                  Are you sure you want to permanently remove the review by{' '}
                  <span className="font-semibold text-zinc-900 dark:text-white">
                    {reviewToDelete.user?.name || 'this customer'}
                  </span>{' '}
                  for{' '}
                  <span className="font-semibold text-zinc-900 dark:text-white">
                    {reviewToDelete.product?.name || 'this product'}
                  </span>
                  ?
                </p>
              </div>

              <div className="mb-6 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-100 dark:border-zinc-800 text-left space-y-1.5">
                {renderStars(reviewToDelete.rating, 12)}
                <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-3 break-words">
                  &ldquo;{reviewToDelete.comment}&rdquo;
                </p>
              </div>

              <p className="text-rose-600 dark:text-rose-400 text-[11px] font-semibold text-center mb-5">
                This will remove the review from the storefront and recalculate the product&apos;s rating.
              </p>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDeleteConfirmed(reviewToDelete)}
                  disabled={isDeleting}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {isDeleting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Deleting Review...
                    </>
                  ) : (
                    'Yes, Delete Review'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewToDelete(null)}
                  disabled={isDeleting}
                  className="w-full py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-[0.98] text-zinc-900 dark:text-white rounded-xl font-semibold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                >
                  No, Keep Review
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Review Photo Lightbox */}
      <AnimatePresence>
        {previewImage && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewImage(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative max-w-3xl max-h-[85vh] z-10"
            >
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-zinc-900 text-white border border-zinc-700 flex items-center justify-center hover:bg-[#C5A059] hover:text-zinc-900 transition-colors shadow-lg"
                aria-label="Close photo preview"
              >
                <X size={18} />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element -- lightbox sizes to the photo's intrinsic dimensions (max-w/max-h); next/image needs fixed dimensions */}
              <img
                src={previewImage}
                alt="Customer review photo"
                className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border border-zinc-800"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AdminReviewsPage() {
  return (
    <Suspense fallback={null}>
      <AdminReviewsContent />
    </Suspense>
  );
}
