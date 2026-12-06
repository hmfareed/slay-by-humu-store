import { Address, Cart, Notification, Review, User, Wishlist } from './models';
import { deleteImages } from './cloudinary';
import { refreshProductRating } from './reviews';

// Deletes a customer's account and the personal details linked to it, as the
// privacy policy promises: saved addresses, cart, wishlist, notifications,
// reviews (with their photos) and the profile photo.
//
// Orders are kept for accounting and legal reasons. Each holds its own copy of
// the contact and delivery details given at checkout, so it no longer needs
// the account.
//
// The account itself goes last: if anything fails part-way, the account still
// exists and the deletion can simply be run again.
export async function deleteAccount(userId: string) {
  const user = await User.findById(userId).select('avatar').lean();
  if (!user) return false;

  const reviews = await Review.find({ user: userId }).select('product images').lean();
  const reviewedProducts = [...new Set(reviews.map((r) => r.product.toString()))];

  await Promise.all([
    Review.deleteMany({ user: userId }),
    Address.deleteMany({ user: userId }),
    Cart.deleteMany({ user: userId }),
    Wishlist.deleteMany({ user: userId }),
    Notification.deleteMany({ user: userId }),
  ]);
  // Their reviews no longer count towards product ratings
  await Promise.all(reviewedProducts.map((productId) => refreshProductRating(productId)));

  await User.deleteOne({ _id: userId });

  // Last, and best effort: a photo Cloudinary can't delete is logged, not fatal
  await deleteImages([user.avatar, ...reviews.flatMap((r) => r.images ?? [])]);
  return true;
}
