import type { Types } from 'mongoose';
import { handler, json, fail, readForm, isObjectId } from '@/src/server/http';
import { requireUser } from '@/src/server/auth';
import { uploadImages } from '@/src/server/cloudinary';
import { Product, Review } from '@/src/server/models';

const MAX_COMMENT_LENGTH = 2000;

type Params = { productId: string };

// Recalculate a product's review count and average from its reviews
const refreshProductRating = async (productId: string | Types.ObjectId) => {
  const reviews = await Review.find({ product: productId }).select('rating');
  const numReviews = reviews.length;
  const averageRating = numReviews ? reviews.reduce((acc, item) => acc + item.rating, 0) / numReviews : 0;
  await Product.updateOne({ _id: productId }, { $set: { numReviews, averageRating } });
};

// GET /api/reviews/:productId — reviews for a product
export const GET = handler<Params>(async (_req, { productId }) => {
  if (!isObjectId(productId)) return fail(400, 'Invalid product');
  const reviews = await Review.find({ product: productId })
    .populate('user', 'name avatar')
    .sort({ createdAt: -1 });
  return json(reviews);
});

// POST /api/reviews/:productId — review a product (multipart, up to 3 "images")
export const POST = handler<Params>(async (req, { productId }) => {
  const user = await requireUser(req);
  const { fields, files } = await readForm(req, 'images', 3);

  // Validate everything before uploading any images
  if (!isObjectId(productId)) return fail(400, 'Invalid product');

  const rating = Number(fields.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return fail(400, 'Rating must be a whole number from 1 to 5');
  }

  const comment = (fields.comment ?? '').trim();
  if (!comment) return fail(400, 'Please write a comment');
  if (comment.length > MAX_COMMENT_LENGTH) {
    return fail(400, `Comment must be at most ${MAX_COMMENT_LENGTH} characters`);
  }

  const productExists = await Product.exists({ _id: productId });
  if (!productExists) return fail(404, 'Product not found');

  const alreadyReviewed = await Review.findOne({ product: productId, user: user.id });
  if (alreadyReviewed) return fail(400, 'You have already reviewed this product');

  try {
    const images = await uploadImages(files, { folder: 'reviews' });
    const review = await Review.create({ product: productId, user: user.id, rating, comment, images });
    await refreshProductRating(productId);
    return json(review, 201);
  } catch (error) {
    // Two submissions at once: the unique (product, user) index rejects the second
    if ((error as { code?: number })?.code === 11000) {
      return fail(400, 'You have already reviewed this product');
    }
    throw error;
  }
});
