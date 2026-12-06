import { beforeAll, describe, expect, it } from 'vitest';
import { Product } from '@/src/server/models';
import { getSeoProduct, jsonLdScript, productDescription, productJsonLd, productMetadata, type SeoProduct } from '@/src/server/seo';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

let wig: SeoProduct;
let wigId: string;
let soldOutId: string;

beforeAll(async () => {
  const created = await Product.create({
    name: 'Bone Straight Wig',
    description: 'Silky 24 inch bone straight wig with an HD lace frontal.',
    price: 500,
    salePrice: 450,
    category: 'Wigs',
    stock: 3,
    images: ['https://res.cloudinary.com/test/image/upload/v1/wig-front.jpg', 'https://res.cloudinary.com/test/image/upload/v1/wig-side.jpg'],
    averageRating: 4.666,
    numReviews: 3,
  });
  wigId = created._id.toString();
  wig = (await getSeoProduct(wigId)) as SeoProduct;
  soldOutId = (await Product.create({ name: 'Gone', description: 'x', price: 100, category: 'Wigs', stock: 0 }))._id.toString();
});

describe('getSeoProduct', () => {
  it('finds a product, and tells missing products apart', async () => {
    expect(wig.name).toBe('Bone Straight Wig');
    expect(await getSeoProduct('64b000000000000000000099')).toBeNull();
    expect(await getSeoProduct('not-an-id')).toBeNull();
  });
});

describe('product page metadata', () => {
  it('gives each product its own title, description, canonical link and link preview', () => {
    const meta = productMetadata(wigId, wig);
    expect(meta.title).toBe('Bone Straight Wig | Slay by Humu');
    expect(meta.description).toBe('Silky 24 inch bone straight wig with an HD lace frontal. GH₵450.00.');
    expect(meta.alternates?.canonical).toBe(`/products/${wigId}`);
    expect(meta.openGraph).toMatchObject({
      url: `/products/${wigId}`,
      siteName: 'Slay by Humu',
      images: [
        { url: 'https://res.cloudinary.com/test/image/upload/v1/wig-front.jpg', alt: 'Bone Straight Wig' },
        { url: 'https://res.cloudinary.com/test/image/upload/v1/wig-side.jpg', alt: 'Bone Straight Wig' },
      ],
    });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(meta.other).toEqual({
      'product:price:amount': '450.00',
      'product:price:currency': 'GHS',
      'product:availability': 'in stock',
    });
  });

  it('keeps missing products out of search results', () => {
    expect(productMetadata('x', null)).toMatchObject({ title: 'Product not found | Slay by Humu', robots: { index: false } });
    expect(productMetadata('x', undefined)).toEqual({ title: 'Shop | Slay by Humu' });
  });

  it('shortens long descriptions at a word, always ending with the price', () => {
    const long = { name: 'Wig', description: 'Beautiful hair '.repeat(30), price: 300, salePrice: null };
    const text = productDescription(long);
    expect(text.length).toBeLessThanOrEqual(160);
    // Ends on a whole word, never part of one
    expect(text).toMatch(/ (Beautiful|hair)… GH₵300\.00\.$/);
    expect(productDescription({ name: 'Plain Wig', description: '', price: 100, salePrice: null })).toBe('Plain Wig from Slay by Humu. GH₵100.00.');
  });
});

describe('search engine product data (JSON-LD)', () => {
  it('describes the product with its sale price, stock and rating', () => {
    const data = productJsonLd(wig);
    expect(data).toMatchObject({
      '@type': 'Product',
      name: 'Bone Straight Wig',
      sku: wigId,
      brand: { name: 'Slay by Humu' },
      offers: {
        price: '450.00',
        priceCurrency: 'GHS',
        availability: 'https://schema.org/InStock',
        url: `https://slaybyhumu.vercel.app/products/${wigId}`,
      },
      aggregateRating: { ratingValue: 4.7, reviewCount: 3 },
    });
  });

  it('marks sold-out products and leaves out ratings when there are none', async () => {
    const data = productJsonLd((await getSeoProduct(soldOutId)) as SeoProduct);
    expect(data.offers.availability).toBe('https://schema.org/OutOfStock');
    expect(data).not.toHaveProperty('aggregateRating');
  });

  it('can never break out of its script tag', () => {
    const json = jsonLdScript({ name: '</script><script>alert(1)</script>' });
    expect(json).not.toContain('<');
    expect(JSON.parse(json).name).toBe('</script><script>alert(1)</script>');
  });
});

describe('sitemap and robots.txt', () => {
  it('lists the main pages and every product', async () => {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls).toContain('https://slaybyhumu.vercel.app');
    expect(urls).toContain('https://slaybyhumu.vercel.app/products');
    expect(urls).toContain('https://slaybyhumu.vercel.app/privacy');
    const product = entries.find((e) => e.url === `https://slaybyhumu.vercel.app/products/${wigId}`);
    expect(product?.lastModified).toBeInstanceOf(Date);
    expect(product?.images).toEqual(['https://res.cloudinary.com/test/image/upload/v1/wig-front.jpg']);
  });

  it('keeps search engines out of private pages and points them to the sitemap', () => {
    const rules = robots();
    expect(rules.sitemap).toBe('https://slaybyhumu.vercel.app/sitemap.xml');
    const disallow = (Array.isArray(rules.rules) ? rules.rules[0] : rules.rules).disallow;
    for (const path of ['/admin', '/account', '/checkout', '/api/', '/track-order/']) expect(disallow).toContain(path);
  });
});
