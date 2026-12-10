import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Review } from '@/src/server/models';

// GET /api/admin/reviews — all customer reviews across store products, newest first (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const reviews = await Review.find()
    .populate('user', 'name email avatar')
    .populate('product', 'name images category')
    .sort({ createdAt: -1 })
    .lean();

  return json(reviews);
});
