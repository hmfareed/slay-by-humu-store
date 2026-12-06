import { describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Address, Cart, Notification, Order, Product, Review, User, Wishlist } from '@/src/server/models';
import * as userById from '@/app/api/users/[id]/route';

const deleteImages = vi.fn(async (urls: unknown[]) => urls.length);
vi.mock('@/src/server/cloudinary', () => ({
  uploadImage: vi.fn(),
  uploadImages: vi.fn(async () => []),
  deleteImages: (urls: unknown[]) => deleteImages(urls),
}));

const shipping = { address: '1 Main St', city: 'Accra', country: 'Ghana' };

// A customer with something in every place personal details are kept
async function customerWithData() {
  const { user, id } = await createUser({ name: 'Efua Boateng' });
  await User.updateOne({ _id: id }, { avatar: 'https://res.cloudinary.com/test/image/upload/v1/slaybyhumu_avatars/efua.jpg' });
  const product = await Product.create({ name: 'Wig', description: 'x', price: 100, category: 'Wigs', stock: 5 });

  await Address.create({ user: id, name: 'Efua', phone: '0241234567', region: 'Greater Accra', city: 'Accra', street: '1 Main St' });
  await Cart.create({ user: id, items: [{ product: product._id, quantity: 1 }] });
  await Wishlist.create({ user: id, items: [{ product: product._id }] });
  await Notification.create({ user: id, title: 'Hi', message: 'Welcome' });
  await Review.create({
    product: product._id,
    user: id,
    rating: 1,
    comment: 'Not for me',
    images: ['https://res.cloudinary.com/test/image/upload/v1/reviews/efua-review.jpg'],
  });
  const order = await Order.create({
    user: id,
    items: [{ product: product._id, quantity: 1, price: 100 }],
    totalAmount: 100,
    shippingAddress: shipping,
    contact: { name: 'Efua Boateng', phone: '0241234567' },
  });
  return { user, id, product, order };
}

const counts = async (id: string) => ({
  addresses: await Address.countDocuments({ user: id }),
  carts: await Cart.countDocuments({ user: id }),
  wishlists: await Wishlist.countDocuments({ user: id }),
  notifications: await Notification.countDocuments({ user: id }),
  reviews: await Review.countDocuments({ user: id }),
});

describe('deleting a customer account', () => {
  it('removes the account and every personal detail linked to it, but keeps orders', async () => {
    const admin = await createUser({ role: 'admin' });
    const { id, product, order } = await customerWithData();

    // Another shopper's review stays and keeps counting
    const other = await createUser();
    await Review.create({ product: product._id, user: other.id, rating: 5, comment: 'Love it' });
    await Product.updateOne({ _id: product._id }, { numReviews: 2, averageRating: 3 });

    const res = await call(userById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } });
    expect(res.status).toBe(200);

    expect(await User.exists({ _id: id })).toBeNull();
    expect(await counts(id)).toEqual({ addresses: 0, carts: 0, wishlists: 0, notifications: 0, reviews: 0 });

    // Kept for the store's records, with the checkout contact copy
    const kept = await Order.findById(order._id);
    expect(kept?.contact?.name).toBe('Efua Boateng');

    // Their 1-star review no longer counts
    const rated = await Product.findById(product._id);
    expect(rated).toMatchObject({ numReviews: 1, averageRating: 5 });

    // Profile and review photos are removed from Cloudinary
    expect(deleteImages).toHaveBeenCalledWith([
      'https://res.cloudinary.com/test/image/upload/v1/slaybyhumu_avatars/efua.jpg',
      'https://res.cloudinary.com/test/image/upload/v1/reviews/efua-review.jpg',
    ]);

    // Nobody else's data is touched
    expect(await User.exists({ _id: other.id })).not.toBeNull();
    expect(await Review.countDocuments({ user: other.id })).toBe(1);
  });

  it('still refuses admins, yourself and unknown accounts', async () => {
    const admin = await createUser({ role: 'admin' });
    const otherAdmin = await createUser({ role: 'admin' });
    const del = (id: string) => call(userById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } });
    expect((await del(admin.id)).status).toBe(400);
    expect((await del(otherAdmin.id)).status).toBe(400);
    expect((await del('64b000000000000000000099')).status).toBe(404);
  });
});
