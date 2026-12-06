import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/src/lib/site';

// /robots.txt: let search engines into the shop, but not into private pages
// (admin, accounts, checkout, guest order links) or the API
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/account', '/cart', '/checkout', '/wishlist', '/login', '/track-order/', '/api/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
