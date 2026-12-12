'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { getOptimizedImageUrl } from '@/src/lib/images';
import PriceDisplay from '@/components/PriceDisplay';
import WishlistButton from '@/components/WishlistButton';

interface RelatedProductItem {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  category: string | { name: string };
  images?: string[];
  stock?: number;
  isSoldOut?: boolean;
}

const MAX_RELATED = 4;

export default function RelatedProducts({
  currentProductId,
  category,
}: {
  currentProductId: string;
  category?: string;
}) {
  const [items, setItems] = useState<RelatedProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const cat = (category || '').trim();

    (async () => {
      try {
        const picked: RelatedProductItem[] = [];
        const seen = new Set<string>([currentProductId]);

        const addCandidates = (list: RelatedProductItem[]) => {
          // Prefer in-stock pieces with images first
          const sorted = [...list].sort((a, b) => {
            const aOut = Boolean(a.isSoldOut || (a.stock !== undefined && a.stock <= 0));
            const bOut = Boolean(b.isSoldOut || (b.stock !== undefined && b.stock <= 0));
            return Number(aOut) - Number(bOut);
          });
          for (const item of sorted) {
            if (picked.length >= MAX_RELATED) break;
            if (!item?._id || seen.has(item._id)) continue;
            seen.add(item._id);
            picked.push(item);
          }
        };

        if (cat) {
          const catRes = await fetch(
            `${API_URL}/products?category=${encodeURIComponent(cat)}&limit=8`,
          );
          if (catRes.ok) {
            const catData = await catRes.json();
            if (Array.isArray(catData)) addCandidates(catData);
          }
        }

        if (picked.length < MAX_RELATED) {
          const allRes = await fetch(`${API_URL}/products?limit=10`);
          if (allRes.ok) {
            const allData = await allRes.json();
            if (Array.isArray(allData)) addCandidates(allData);
          }
        }

        if (active) setItems(picked);
      } catch {
        // Non-fatal: simply hide the related shelf if network fails
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [currentProductId, category]);

  if (loading || items.length === 0) return null;

  const browseHref = category
    ? `/products?category=${encodeURIComponent(category)}`
    : '/products';

  return (
    <section
      aria-label="You may also like"
      className="w-full max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-16 border-t border-brand-text/5"
    >
      <div className="flex items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.25em] text-brand-accent mb-2">
            Curated For You
          </p>
          <h2 className="text-3xl font-serif font-bold tracking-tight text-brand-text">
            You May Also Like
          </h2>
        </div>
        <Link
          href={browseHref}
          className="inline-flex items-center gap-1.5 text-xs font-sans font-semibold uppercase tracking-widest text-brand-muted hover:text-brand-accent transition-colors shrink-0 group"
        >
          <span>View Collection</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {items.map((item) => {
          const soldOut = Boolean(item.isSoldOut || (item.stock !== undefined && item.stock <= 0));
          const catName = typeof item.category === 'object' ? item.category.name : item.category;
          const img = item.images?.[0];

          return (
            <Link
              key={item._id}
              href={`/products/${item._id}`}
              className="group flex flex-col bg-brand-panel rounded-2xl border border-brand-text/5 overflow-hidden hover:border-brand-accent/30 transition-all shadow-soft"
            >
              <div className="relative aspect-[3/4] w-full bg-brand-text/5 overflow-hidden">
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getOptimizedImageUrl(img, 512)}
                    alt={item.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-brand-muted font-sans">
                    No Image
                  </div>
                )}
                {soldOut && (
                  <span className="absolute top-3 left-3 bg-black/85 text-white px-2.5 py-1 rounded-full text-[10px] font-sans font-bold uppercase tracking-wider">
                    Sold Out
                  </span>
                )}
                <div className="absolute top-3 right-3 z-10">
                  <WishlistButton product={item} variant="icon" />
                </div>
              </div>

              <div className="p-4 flex flex-col flex-1 justify-between gap-2">
                <div>
                  {catName && (
                    <p className="text-[10px] uppercase tracking-[0.2em] text-brand-muted font-sans font-medium mb-1">
                      {catName}
                    </p>
                  )}
                  <h3 className="font-serif font-semibold text-sm sm:text-base text-brand-text group-hover:text-brand-accent transition-colors line-clamp-2">
                    {item.name}
                  </h3>
                </div>

                <PriceDisplay
                  price={item.price}
                  salePrice={item.salePrice}
                  size="sm"
                  priceClassName="text-brand-text font-semibold"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
