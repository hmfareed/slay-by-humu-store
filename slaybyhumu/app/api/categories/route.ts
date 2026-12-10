import { handler, json, fail, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { Category } from '@/src/server/models';

// GET /api/categories
export const GET = handler(async () => {
  return json(await Category.find().sort({ name: 1 }));
});

// POST /api/categories (admin)
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const { name, description } = await readJson(req);
  const categoryExists = await Category.findOne({ name });
  if (categoryExists) return fail(400, 'Category already exists');
  const category = await Category.create({ name, description });
  return json(category, 201);
});
