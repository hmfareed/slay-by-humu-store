import type { MetadataRoute } from 'next';
import { connectDB } from '@/src/server/db';
import { Product } from '@/src/server/models';
import { SITE_URL } from '@/src/lib/site';

// Rebuilt at most once an hour, so new products show up without a deploy
export const revalidate = 3600;

const PAGES: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { path: '', priority: 1, changeFrequency: 'daily' },
  { path: '/products', priority: 0.9, changeFrequency: 'daily' },
  { path: '/categories', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/faq', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/track-order', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/refund-policy', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.2, changeFrequency: 'yearly' },
];

// /sitemap.xml: every page search engines should know about, including each product
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = PAGES.map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));

  try {
    await connectDB();
    const products = await Product.find().select('_id updatedAt images').sort({ updatedAt: -1 }).lean();
    return [
      ...pages,
      ...products.map((product) => ({
        url: `${SITE_URL}/products/${product._id.toString()}`,
        lastModified: product.updatedAt,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
        images: (product.images || []).slice(0, 1),
      })),
    ];
  } catch (error) {
    // The fixed pages are still worth listing if the database can't be reached
    console.error('Sitemap: could not load products:', error);
    return pages;
  }
}
