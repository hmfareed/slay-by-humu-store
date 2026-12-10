import { handler, json, fail, isObjectId } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { deleteImages } from '@/src/server/cloudinary';
import { Review } from '@/src/server/models';
import { refreshProductRating } from '@/src/server/reviews';

type Params = { id: string };

// DELETE /api/admin/reviews/:id — permanently remove a customer review (admin)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  if (!isObjectId(id)) return fail(400, 'Invalid review');

  const review = await Review.findByIdAndDelete(id).lean();
  if (!review) return fail(404, 'Review not found');

  if (review.product) {
    await refreshProductRating(review.product);
  }

  // Best-effort cleanup of any photos attached to the review
  if (review.images?.length) {
    await deleteImages(review.images);
  }

  return json({ message: 'Review deleted successfully' });
});
