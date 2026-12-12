import { beforeAll, describe, expect, it, vi } from 'vitest';
import { call, createUser, fakeImage, form } from './helpers';
import { Order } from '@/src/server/models';
import * as products from '@/app/api/products/route';
import * as productById from '@/app/api/products/[id]/route';
import * as toggleSoldOut from '@/app/api/products/[id]/toggle-sold-out/route';
import * as reviews from '@/app/api/reviews/[productId]/route';

// No real Cloudinary uploads in tests
vi.mock('@/src/server/cloudinary', () => ({
  uploadImage: vi.fn(async (file: File) => `https://res.cloudinary.com/test/${file.name}`),
  uploadImages: vi.fn(async (files: File[]) => files.map((f) => `https://res.cloudinary.com/test/${f.name}`)),
}));

let admin: Awaited<ReturnType<typeof createUser>>;
let customer: Awaited<ReturnType<typeof createUser>>;

const createProduct = (fields: Record<string, string | Blob>) =>
  call(products.POST, 'POST', '/api/products', {
    token: admin.token,
    form: form({ description: 'A wig', category: 'Wigs', ...fields }),
  });

beforeAll(async () => {
  admin = await createUser({ role: 'admin' });
  customer = await createUser();
});

describe('products', () => {
  it('only admins can create products', async () => {
    const res = await call(products.POST, 'POST', '/api/products', {
      token: customer.token,
      form: form({ name: 'x', description: 'x', price: '10', category: 'Wigs' }),
    });
    expect(res.status).toBe(403);
  });

  it('creates a product with an uploaded image', async () => {
    const res = await createProduct({ name: 'Bob', price: '500', salePrice: '400', images: fakeImage('bob.jpg') });
    expect(res.status).toBe(201);
    expect(res.data).toMatchObject({ name: 'Bob', price: 500, salePrice: 400 });
    expect(res.data.images).toEqual(['https://res.cloudinary.com/test/bob.jpg']);
  });

  it('rejects invalid prices and too many images', async () => {
    expect((await createProduct({ name: 'A', price: '0' })).status).toBe(400);
    expect((await createProduct({ name: 'B', price: 'abc' })).status).toBe(400);
    expect((await createProduct({ name: 'C', price: '100', salePrice: '150' })).status).toBe(400);

    const many = form({ name: 'D', description: 'x', price: '10', category: 'Wigs' });
    for (let i = 0; i < 6; i++) many.append('images', fakeImage(`${i}.jpg`));
    const res = await call(products.POST, 'POST', '/api/products', { token: admin.token, form: many });
    expect(res.status).toBe(400);
  });

  it('filters, searches and sorts by the price customers pay', async () => {
    const cheapOnSale = await createProduct({ name: 'Sale (Deep) Wave', price: '900', salePrice: '200', category: 'Curly' });
    const mid = await createProduct({ name: 'Mid Straight', price: '300', category: 'Straight' });

    const asc = await call(products.GET, 'GET', '/api/products?category=Curly&sort=price_asc');
    expect(asc.data.map((p: { _id: string }) => p._id)).toEqual([cheapOnSale.data._id]);

    // Category filter matches case-insensitively (e.g. lowercase ?category=curly from links)
    const lowerCat = await call(products.GET, 'GET', '/api/products?category=curly');
    expect(lowerCat.data.map((p: { _id: string }) => p._id)).toEqual([cheapOnSale.data._id]);

    const range = await call(products.GET, 'GET', '/api/products?minPrice=250&maxPrice=350');
    expect(range.data.map((p: { _id: string }) => p._id)).toContain(mid.data._id);
    expect(range.data.map((p: { _id: string }) => p._id)).not.toContain(cheapOnSale.data._id);

    // Regex characters are searched literally
    const search = await call(products.GET, 'GET', `/api/products?search=${encodeURIComponent('(Deep')}`);
    expect(search.data).toHaveLength(1);

    const limited = await call(products.GET, 'GET', '/api/products?limit=1');
    expect(limited.data).toHaveLength(1);
  });

  it('ranks search results by how well the name matches', async () => {
    // Created best match first, so newest-first order would be the reverse
    const startsWith = await createProduct({ name: 'Short zq wine bounce', price: '640' });
    const midWord = await createProduct({ name: 'Zq Luxury short bounce', price: '670' });
    const descOnly = await createProduct({ name: 'Zq Mannequin', description: 'Full shoulder mannequin', price: '250' });
    await createProduct({ name: 'Zq Fresh curls', description: 'Washed and brushed', price: '500' });
    const ids = (res: { data: { _id: string }[] }) => res.data.map((p) => p._id);

    // "sh" must start a word, so "Fresh", "Washed" and "brushed" don't match
    const found = await call(products.GET, 'GET', '/api/products?search=sh');
    expect(ids(found).filter((id) => [descOnly, midWord, startsWith].some((p) => p.data._id === id)))
      .toEqual([startsWith.data._id, midWord.data._id, descOnly.data._id]);
    expect(found.data.some((p: { name: string }) => p.name === 'Zq Fresh curls')).toBe(false);
    expect(found.data[0]).not.toHaveProperty('searchRank');

    // The search box's suggestions match names only
    const names = await call(products.GET, 'GET', '/api/products?search=sh&searchIn=name');
    expect(ids(names)).toContain(startsWith.data._id);
    expect(ids(names)).not.toContain(descOnly.data._id);
  });

  it('updates prices consistently with the sale price', async () => {
    const created = await createProduct({ name: 'Edit Me', price: '500', salePrice: '400' });
    const id = created.data._id;
    const update = (fields: Record<string, string>) =>
      call(productById.PUT, 'PUT', `/api/products/${id}`, { token: admin.token, form: form(fields), params: { id } });

    expect((await update({ price: '350' })).status).toBe(400); // below the current sale price
    expect((await update({ price: '' })).status).toBe(400);
    const cleared = await update({ name: 'Edited', salePrice: '' });
    expect(cleared.status).toBe(200);
    expect(cleared.data).toMatchObject({ name: 'Edited', salePrice: null, price: 500 });
  });

  it('toggles sold out and deletes', async () => {
    const created = await createProduct({ name: 'Toggle', price: '100' });
    const id = created.data._id;
    const opts = { token: admin.token, params: { id } };

    const toggled = await call(toggleSoldOut.PATCH, 'PATCH', `/api/products/${id}/toggle-sold-out`, opts);
    expect(toggled.data.isSoldOut).toBe(true);
    expect((await call(productById.DELETE, 'DELETE', `/api/products/${id}`, opts)).status).toBe(200);
    expect((await call(productById.GET, 'GET', `/api/products/${id}`, { params: { id } })).status).toBe(404);
  });

  it('preserves, reorders, and appends up to 5 images when editing with existingImages', async () => {
    const f = form({ name: 'Multi', description: 'Wig', price: '400', category: 'Curly' });
    f.append('images', fakeImage('one.jpg'));
    f.append('images', fakeImage('two.jpg'));
    const created = await call(products.POST, 'POST', '/api/products', { token: admin.token, form: f });
    expect(created.status).toBe(201);
    const id = created.data._id;
    const [img1, img2] = created.data.images as string[];

    // Reorder existing, drop untrusted external URL, and append a new upload
    const editForm = form({
      name: 'Multi',
      existingImages: JSON.stringify([img2, 'https://evil.example/fake.jpg', img1]),
    });
    editForm.append('images', fakeImage('three.jpg'));
    const updated = await call(productById.PUT, 'PUT', `/api/products/${id}`, {
      token: admin.token,
      form: editForm,
      params: { id },
    });
    expect(updated.status).toBe(200);
    expect(updated.data.images).toEqual([img2, img1, 'https://res.cloudinary.com/test/three.jpg']);

    // Cannot remove all images without uploading a replacement
    const emptyForm = form({ existingImages: JSON.stringify([]) });
    expect(
      (await call(productById.PUT, 'PUT', `/api/products/${id}`, { token: admin.token, form: emptyForm, params: { id } })).status,
    ).toBe(400);

    // Cannot exceed 5 total images (3 kept + 3 new = 6)
    const tooManyForm = form({ existingImages: JSON.stringify(updated.data.images) });
    for (let i = 0; i < 3; i++) tooManyForm.append('images', fakeImage(`extra-${i}.jpg`));
    expect(
      (await call(productById.PUT, 'PUT', `/api/products/${id}`, { token: admin.token, form: tooManyForm, params: { id } })).status,
    ).toBe(400);
  });

  it('supports admin quick inline stock updates via PATCH', async () => {
    const created = await createProduct({ name: 'Stocked', price: '200', stock: '5' });
    const id = created.data._id;

    expect((await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: customer.token, params: { id }, body: { stock: 10 } })).status).toBe(403);
    expect((await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: { stock: -1 } })).status).toBe(400);
    expect((await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: { stock: 2.5 } })).status).toBe(400);

    const res = await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: { stock: 12 } });
    expect(res.status).toBe(200);
    expect(res.data.stock).toBe(12);

    // Quick featured hero toggle via PATCH + validation
    expect((await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: { isFeatured: 'yes' } })).status).toBe(400);
    expect((await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: {} })).status).toBe(400);
    const featured = await call(productById.PATCH, 'PATCH', `/api/products/${id}`, { token: admin.token, params: { id }, body: { isFeatured: true } });
    expect(featured.status).toBe(200);
    expect(featured.data.isFeatured).toBe(true);
  });
});

describe('reviews', () => {
  const createOrderForUser = async (
    userId: string,
    productId: string,
    overrides: Partial<{ paymentStatus: 'unpaid' | 'paid' | 'refunded'; status: 'pending' | 'processing' | 'delivered' | 'cancelled' }> = {},
  ) =>
    Order.create({
      user: userId,
      items: [{ product: productId, quantity: 1, price: 100 }],
      totalAmount: 100,
      processingFee: 0,
      chargedAmount: 100,
      status: overrides.status ?? 'processing',
      paymentStatus: overrides.paymentStatus ?? 'paid',
      paymentMethod: 'Paystack',
      shippingAddress: { address: '12 Oxford St', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
      isGuest: false,
    });

  it('requires a paid non-cancelled purchase, stores one verified review per customer, and updates the rating', async () => {
    const product = await createProduct({ name: 'Reviewed', price: '100' });
    const productId = product.data._id;
    const review = (token: string, rating: string, comment: string, extra: Record<string, Blob> = {}) =>
      call(reviews.POST, 'POST', `/api/reviews/${productId}`, {
        token,
        form: form({ rating, comment, ...extra }),
        params: { productId },
      });

    // Basic input validation still runs first
    expect((await review(customer.token, '6', 'Too high')).status).toBe(400);
    expect((await review(customer.token, '4', '   ')).status).toBe(400);

    // Non-buyer is rejected with 403
    const nonBuyer = await review(customer.token, '5', 'Never bought it');
    expect(nonBuyer.status).toBe(403);
    expect(nonBuyer.data.message).toMatch(/purchased/i);

    // Unpaid order does NOT unlock reviewing
    await createOrderForUser(customer.id, productId, { paymentStatus: 'unpaid', status: 'pending' });
    expect((await review(customer.token, '5', 'Still unpaid')).status).toBe(403);

    // Cancelled paid order does NOT unlock reviewing
    await createOrderForUser(customer.id, productId, { paymentStatus: 'paid', status: 'cancelled' });
    expect((await review(customer.token, '5', 'Order was cancelled')).status).toBe(403);

    // Meta endpoint reflects ineligibility before purchase
    const metaBefore = await call(reviews.GET, 'GET', `/api/reviews/${productId}?includeMeta=1`, {
      token: customer.token,
      params: { productId },
    });
    expect(metaBefore.status).toBe(200);
    expect(metaBefore.data.eligibility).toEqual({
      canReview: false,
      hasPurchased: false,
      alreadyReviewed: false,
    });

    // Paid non-cancelled order unlocks verified review
    await createOrderForUser(customer.id, productId, { paymentStatus: 'paid', status: 'delivered' });

    const metaEligible = await call(reviews.GET, 'GET', `/api/reviews/${productId}?includeMeta=1`, {
      token: customer.token,
      params: { productId },
    });
    expect(metaEligible.data.eligibility).toEqual({
      canReview: true,
      hasPurchased: true,
      alreadyReviewed: false,
    });

    const first = await review(customer.token, '4', 'Lovely', { images: fakeImage('r.jpg') });
    expect(first.status).toBe(201);
    expect(first.data.verifiedPurchase).toBe(true);
    expect(first.data.images).toEqual(['https://res.cloudinary.com/test/r.jpg']);
    expect((await review(customer.token, '5', 'Again')).status).toBe(400);

    const other = await createUser();
    await createOrderForUser(other.id, productId, { paymentStatus: 'paid', status: 'processing' });
    const second = await review(other.token, '2', 'Meh');
    expect(second.status).toBe(201);
    expect(second.data.verifiedPurchase).toBe(true);

    const listed = await call(reviews.GET, 'GET', `/api/reviews/${productId}`, { params: { productId } });
    expect(listed.data).toHaveLength(2);
    expect(listed.data[0].user.name).toEqual(expect.any(String));
    expect(listed.data[0].verifiedPurchase).toBe(true);

    const updated = await call(productById.GET, 'GET', `/api/products/${productId}`, { params: { id: productId } });
    expect(updated.data).toMatchObject({ numReviews: 2, averageRating: 3 });
  });

  it('rejects invalid product IDs', async () => {
    const res = await call(reviews.GET, 'GET', '/api/reviews/nope', { params: { productId: 'nope' } });
    expect(res.status).toBe(400);
  });
});
