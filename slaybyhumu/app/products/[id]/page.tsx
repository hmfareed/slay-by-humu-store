import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetail from './ProductDetail';
import { getSeoProduct, jsonLdScript, productJsonLd, productMetadata } from '@/src/server/seo';

type Props = { params: Promise<{ id: string }> };

// Each product's own page title, description and link preview (the image and
// text WhatsApp, Instagram and Facebook show when the link is shared)
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return productMetadata(id, await getSeoProduct(id));
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const product = await getSeoProduct(id);
  // A real 404 (not a page that looks fine to search engines) for products that don't exist
  if (product === null) notFound();

  return (
    <>
      {product && (
        <script
          type="application/ld+json"
          // JSON-LD must be raw JSON; jsonLdScript escapes "<" so it can't close the tag
          dangerouslySetInnerHTML={{ __html: jsonLdScript(productJsonLd(product)) }}
        />
      )}
      <ProductDetail />
    </>
  );
}
