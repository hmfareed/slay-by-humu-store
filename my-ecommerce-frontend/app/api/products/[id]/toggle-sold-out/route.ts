import { handler, json, fail } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Product } from '@/src/server/models';

// PATCH /api/products/:id/toggle-sold-out (admin)
export const PATCH = handler<{ id: string }>(async (req, { id }) => {
  await requireAdmin(req);
  const product = await Product.findById(id);
  if (!product) return fail(404, 'Product not found');

  product.isSoldOut = !product.isSoldOut;
  await product.save();
  return json(product);
});
