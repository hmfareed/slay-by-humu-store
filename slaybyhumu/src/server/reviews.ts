import type { Types } from 'mongoose';
import { Product, Review } from './models';

// Recalculate a product's review count and average from its reviews
export const refreshProductRating = async (productId: string | Types.ObjectId) => {
  const reviews = await Review.find({ product: productId }).select('rating');
  const numReviews = reviews.length;
  const averageRating = numReviews ? reviews.reduce((acc, item) => acc + item.rating, 0) / numReviews : 0;
  await Product.updateOne({ _id: productId }, { $set: { numReviews, averageRating } });
};
