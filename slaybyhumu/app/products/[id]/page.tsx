import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetail from './ProductDetail';
import { getSeoProduct, jsonLdScript, productJsonLd, productMetadata } from '@/src/server/seo';
import { getPublicStoreSettings } from '@/src/server/storeSettings';

type Props = { params: Promise<{ id: string }> };

// Each product's own page title, description and link preview (the image and
// text WhatsApp, Instagram and Facebook show when the link is shared)
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [product, settings] = await Promise.all([getSeoProduct(id), getPublicStoreSettings()]);
  return productMetadata(id, product, settings.storeName);
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const [product, settings] = await Promise.all([getSeoProduct(id), getPublicStoreSettings()]);
  // A real 404 (not a page that looks fine to search engines) for products that don't exist
  if (product === null) notFound();

  return (
    <>
      {product && (
        <script
          type="application/ld+json"
          // JSON-LD must be raw JSON; jsonLdScript escapes "<" so it can't close the tag
          dangerouslySetInnerHTML={{ __html: jsonLdScript(productJsonLd(product, settings.storeName)) }}
        />
      )}
      <ProductDetail />
    </>
  );
}
