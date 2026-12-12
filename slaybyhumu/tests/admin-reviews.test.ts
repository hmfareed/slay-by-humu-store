import { beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Product, Review } from '@/src/server/models';
import * as adminReviews from '@/app/api/admin/reviews/route';
import * as adminReviewById from '@/app/api/admin/reviews/[id]/route';
import * as productReviews from '@/app/api/reviews/[productId]/route';

const deleteImages = vi.fn(async (urls: unknown[]) => urls.length);
vi.mock('@/src/server/cloudinary', () => ({
  uploadImage: vi.fn(),
  uploadImages: vi.fn(async () => []),
  deleteImages: (urls: unknown[]) => deleteImages(urls),
}));

beforeEach(async () => {
  await Review.deleteMany({});
  await Product.deleteMany({});
  deleteImages.mockClear();
});

describe('admin reviews API', () => {
  it('blocks unauthenticated users and non-admin customers', async () => {
    const customer = await createUser();
    const fakeId = '64b000000000000000000099';

    expect((await call(adminReviews.GET, 'GET', '/api/admin/reviews')).status).toBe(401);
    expect((await call(adminReviews.GET, 'GET', '/api/admin/reviews', { token: customer.token })).status).toBe(403);

    expect((await call(adminReviewById.DELETE, 'DELETE', `/api/admin/reviews/${fakeId}`, { params: { id: fakeId } })).status).toBe(401);
    expect((await call(adminReviewById.DELETE, 'DELETE', `/api/admin/reviews/${fakeId}`, { token: customer.token, params: { id: fakeId } })).status).toBe(403);
  });

  it('lists all customer reviews across products newest first with customer and product details', async () => {
    const admin = await createUser({ role: 'admin' });
    const ama = await createUser({ name: 'Ama Mensah' });
    const efua = await createUser({ name: 'Efua Boateng' });

    const wigA = await Product.create({
      name: 'Burmese Curly Wig',
      description: 'Soft curls',
      price: 850,
      category: 'Curly',
      images: ['https://res.cloudinary.com/test/image/upload/v1/products/wig-a.jpg'],
    });
    const wigB = await Product.create({
      name: 'Bone Straight Bob',
      description: 'Sleek bob',
      price: 600,
      category: 'Straight',
    });

    const older = await Review.create({
      product: wigA._id,
      user: ama.id,
      rating: 4,
      comment: 'Loved the texture',
      createdAt: new Date('2026-01-10T10:00:00Z'),
    });
    const newer = await Review.create({
      product: wigB._id,
      user: efua.id,
      rating: 5,
      comment: 'Super silky',
      verifiedPurchase: true,
      images: ['https://res.cloudinary.com/test/image/upload/v1/reviews/efua.jpg'],
      createdAt: new Date('2026-02-10T10:00:00Z'),
    });

    const res = await call(adminReviews.GET, 'GET', '/api/admin/reviews', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.data).toHaveLength(2);
    expect(res.data.map((r: { _id: string }) => r._id)).toEqual([newer._id.toString(), older._id.toString()]);

    expect(res.data[0]).toMatchObject({
      rating: 5,
      comment: 'Super silky',
      verifiedPurchase: true,
      images: ['https://res.cloudinary.com/test/image/upload/v1/reviews/efua.jpg'],
      user: { name: 'Efua Boateng', email: efua.user.email },
      product: { name: 'Bone Straight Bob', category: 'Straight' },
    });
    // Sensitive user fields are never exposed
    expect(res.data[0].user.password).toBeUndefined();
  });

  it('deletes a review, recalculates the product rating, and removes its photos', async () => {
    const admin = await createUser({ role: 'admin' });
    const first = await createUser({ name: 'First Shopper' });
    const second = await createUser({ name: 'Second Shopper' });

    const product = await Product.create({
      name: 'Deep Wave Unit',
      description: 'Full density',
      price: 900,
      category: 'Wavy',
      numReviews: 2,
      averageRating: 3,
    });

    const badReview = await Review.create({
      product: product._id,
      user: first.id,
      rating: 1,
      comment: 'Spam review',
      images: ['https://res.cloudinary.com/test/image/upload/v1/reviews/spam.jpg'],
    });
    const goodReview = await Review.create({
      product: product._id,
      user: second.id,
      rating: 5,
      comment: 'Great quality',
    });

    // Delete the 1-star review — rating should recalculate to 5 across 1 review
    const delFirst = await call(adminReviewById.DELETE, 'DELETE', `/api/admin/reviews/${badReview._id}`, {
      token: admin.token,
      params: { id: badReview._id.toString() },
    });
    expect(delFirst.status).toBe(200);
    expect(await Review.exists({ _id: badReview._id })).toBeNull();
    expect(await Product.findById(product._id)).toMatchObject({ numReviews: 1, averageRating: 5 });
    expect(deleteImages).toHaveBeenCalledWith(['https://res.cloudinary.com/test/image/upload/v1/reviews/spam.jpg']);

    // Storefront product reviews endpoint reflects the deletion immediately
    const storefront = await call(productReviews.GET, 'GET', `/api/reviews/${product._id}`, {
      params: { productId: product._id.toString() },
    });
    expect(storefront.data).toHaveLength(1);
    expect(storefront.data[0]._id).toBe(goodReview._id.toString());

    // Delete the remaining review — product resets cleanly to 0 reviews / 0 rating
    deleteImages.mockClear();
    const delLast = await call(adminReviewById.DELETE, 'DELETE', `/api/admin/reviews/${goodReview._id}`, {
      token: admin.token,
      params: { id: goodReview._id.toString() },
    });
    expect(delLast.status).toBe(200);
    expect(await Product.findById(product._id)).toMatchObject({ numReviews: 0, averageRating: 0 });
    expect(deleteImages).not.toHaveBeenCalled();
  });

  it('rejects invalid or missing review IDs and handles reviews for deleted products', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    expect(
      (await call(adminReviewById.DELETE, 'DELETE', '/api/admin/reviews/not-an-id', { token: admin.token, params: { id: 'not-an-id' } })).status,
    ).toBe(400);
    expect(
      (
        await call(adminReviewById.DELETE, 'DELETE', '/api/admin/reviews/64b000000000000000000099', {
          token: admin.token,
          params: { id: '64b000000000000000000099' },
        })
      ).status,
    ).toBe(404);

    // Review referencing a product that has since been deleted can still be listed and removed
    const product = await Product.create({ name: 'Gone Soon', description: 'x', price: 100, category: 'Short' });
    const orphaned = await Review.create({ product: product._id, user: customer.id, rating: 4, comment: 'Nice' });
    await Product.deleteOne({ _id: product._id });

    const listed = await call(adminReviews.GET, 'GET', '/api/admin/reviews', { token: admin.token });
    expect(listed.status).toBe(200);
    expect(listed.data[0].product).toBeNull();

    const deleted = await call(adminReviewById.DELETE, 'DELETE', `/api/admin/reviews/${orphaned._id}`, {
      token: admin.token,
      params: { id: orphaned._id.toString() },
    });
    expect(deleted.status).toBe(200);
    expect(await Review.exists({ _id: orphaned._id })).toBeNull();
  });
});
