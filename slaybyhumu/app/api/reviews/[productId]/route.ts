import { handler, json, fail, readForm, isObjectId } from '@/src/server/http';
import { optionalUser, requireUser } from '@/src/server/auth';
import { uploadImages } from '@/src/server/cloudinary';
import { Order, Product, Review } from '@/src/server/models';
import { refreshProductRating } from '@/src/server/reviews';

const MAX_COMMENT_LENGTH = 2000;

type Params = { productId: string };

async function hasVerifiedPurchase(userId: string, productId: string): Promise<boolean> {
  const match = await Order.exists({
    user: userId,
    paymentStatus: 'paid',
    status: { $ne: 'cancelled' },
    'items.product': productId,
  });
  return Boolean(match);
}

// GET /api/reviews/:productId — reviews for a product (pass ?includeMeta=1 for viewer review eligibility)
export const GET = handler<Params>(async (req, { productId }) => {
  if (!isObjectId(productId)) return fail(400, 'Invalid product');
  const reviews = await Review.find({ product: productId })
    .populate('user', 'name avatar')
    .sort({ createdAt: -1 });

  const includeMeta = new URL(req.url).searchParams.get('includeMeta') === '1';
  if (!includeMeta) {
    return json(reviews);
  }

  const user = await optionalUser(req);
  if (!user) {
    return json({
      reviews,
      eligibility: {
        canReview: false,
        hasPurchased: false,
        alreadyReviewed: false,
      },
    });
  }

  const [hasPurchased, alreadyReviewed] = await Promise.all([
    hasVerifiedPurchase(user.id, productId),
    Review.exists({ product: productId, user: user.id }).then(Boolean),
  ]);

  return json({
    reviews,
    eligibility: {
      canReview: hasPurchased && !alreadyReviewed,
      hasPurchased,
      alreadyReviewed,
    },
  });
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

  const purchased = await hasVerifiedPurchase(user.id, productId);
  if (!purchased) {
    return fail(403, 'Only customers who have purchased this piece can leave a review.');
  }

  try {
    const images = await uploadImages(files, { folder: 'reviews' });
    const review = await Review.create({
      product: productId,
      user: user.id,
      rating,
      comment,
      images,
      verifiedPurchase: true,
    });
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
