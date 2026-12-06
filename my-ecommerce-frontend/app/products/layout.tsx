import type { Metadata } from 'next';
import { SITE_NAME } from '@/src/lib/site';

// The shop page's title and description. Product pages set their own.
export const metadata: Metadata = {
  title: `Shop Wigs & Hair | ${SITE_NAME}`,
  description: 'Shop luxury raw and virgin hair: straight, curly and wavy wigs, bundles and closures, delivered across Ghana.',
  alternates: { canonical: '/products' },
};

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
