import type { Metadata } from 'next';
import { cache } from 'react';
import { connectDB } from './db';
import { isObjectId } from './http';
import { Product } from './models';
import { getEffectivePrice } from './pricing';
import { SITE_NAME, SITE_URL } from '@/src/lib/site';

export { SITE_NAME, SITE_URL };

const PRODUCT_FIELDS = 'name description price salePrice category stock images brand isSoldOut averageRating numReviews updatedAt';

export type SeoProduct = {
  _id: { toString(): string };
  name: string;
  description: string;
  price: number;
  salePrice: number | null;
  category: string;
  stock: number;
  images: string[];
  brand?: string;
  isSoldOut: boolean;
  averageRating: number;
  numReviews: number;
  updatedAt?: Date;
};

// The product for a product page, looked up once per request and shared by
// generateMetadata and the page. Returns null when there is no such product,
// and undefined when it couldn't be looked up (the page then still renders and
// loads the product in the browser, just without the server-side extras).
export const getSeoProduct = cache(async (id: string): Promise<SeoProduct | null | undefined> => {
  if (!isObjectId(id)) return null;
  try {
    await connectDB();
    return (await Product.findById(id).select(PRODUCT_FIELDS).lean()) as SeoProduct | null;
  } catch (error) {
    console.error(`Could not load product ${id} for its page metadata:`, error);
    return undefined;
  }
});

export const isInStock = (product: Pick<SeoProduct, 'isSoldOut' | 'stock'>) => !product.isSoldOut && product.stock > 0;

// A one or two sentence summary for search results and link previews
export function productDescription(
  product: Pick<SeoProduct, 'name' | 'description' | 'price' | 'salePrice'>,
  maxLength = 160,
  storeName = SITE_NAME,
) {
  const brand = storeName.trim() || SITE_NAME;
  const price = `GH₵${getEffectivePrice(product).toFixed(2)}`;
  const text = (product.description || '').replace(/\s+/g, ' ').trim();
  const base = text || `${product.name} from ${brand}.`;
  const suffix = ` ${price}.`;
  if (base.length + suffix.length <= maxLength) return base + suffix;
  // Cut at a word boundary (unless that would lose too much), leaving room for "…"
  const room = maxLength - suffix.length - 1;
  let cut = base.slice(0, room);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > room * 0.6) cut = cut.slice(0, lastSpace);
  return `${cut.replace(/[\s.,;:!-]+$/, '')}…${suffix}`;
}

// A product page's title, description, canonical link and link preview.
// product is null for a product that doesn't exist, undefined when it couldn't
// be looked up.
export function productMetadata(id: string, product: SeoProduct | null | undefined, storeName = SITE_NAME): Metadata {
  const brand = storeName.trim() || SITE_NAME;
  if (product === null) return { title: `Product not found | ${brand}`, robots: { index: false } };
  if (!product) return { title: `Shop | ${brand}` };

  const title = `${product.name} | ${brand}`;
  const description = productDescription(product, 160, brand);
  const path = `/products/${id}`;
  const images = (product.images || []).slice(0, 4).map((url) => ({ url, alt: product.name }));

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: brand,
      locale: 'en_GH',
      url: path,
      title,
      description,
      images,
    },
    twitter: {
      card: images.length ? 'summary_large_image' : 'summary',
      title,
      description,
      images: images.map((image) => image.url),
    },
    // Product tags read by Facebook and Instagram when the link is shared
    other: {
      'product:price:amount': getEffectivePrice(product).toFixed(2),
      'product:price:currency': 'GHS',
      'product:availability': isInStock(product) ? 'in stock' : 'out of stock',
    },
  };
}

// schema.org Product data, which lets Google show price, stock and rating
// alongside the product in search results
export function productJsonLd(product: SeoProduct, storeName = SITE_NAME) {
  const brand = storeName.trim() || SITE_NAME;
  const url = `${SITE_URL}/products/${product._id.toString()}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: (product.description || '').trim() || undefined,
    image: product.images?.length ? product.images : undefined,
    sku: product._id.toString(),
    category: product.category,
    brand: { '@type': 'Brand', name: product.brand || brand },
    offers: {
      '@type': 'Offer',
      url,
      price: getEffectivePrice(product).toFixed(2),
      priceCurrency: 'GHS',
      availability: isInStock(product) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: brand },
    },
    ...(product.numReviews > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(product.averageRating.toFixed(1)),
            reviewCount: product.numReviews,
          },
        }
      : {}),
  };
}

// JSON for a <script type="application/ld+json"> tag. "<" is escaped so text
// in a product (e.g. "</script>") can never end the tag early.
export const jsonLdScript = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
