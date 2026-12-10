import type { Metadata } from 'next';
import { SITE_NAME } from '@/src/lib/site';
import { getPublicStoreSettings } from '@/src/server/storeSettings';

// The shop page's title and description. Product pages set their own.
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  return {
    title: `Shop Wigs & Hair | ${brand}`,
    description: 'Shop luxury raw and virgin hair: straight, curly and wavy wigs, bundles and closures, delivered across Ghana.',
    alternates: { canonical: '/products' },
  };
}

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
