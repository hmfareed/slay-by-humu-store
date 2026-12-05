import type { PipelineStage } from 'mongoose';
import { handler, json, readForm } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { uploadImages } from '@/src/server/cloudinary';
import { Product } from '@/src/server/models';
import { EFFECTIVE_PRICE_EXPR, assertValidPricing, parsePriceInput } from '@/src/server/pricing';

// Treat the customer's search text literally: escape every regex special
// character so "(" or "[" can't break the query or build an expensive pattern.
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_SEARCH_LENGTH = 100;

// GET /api/products — list with optional category, search, price range, sort, limit
export const GET = handler(async (req) => {
  const params = req.nextUrl.searchParams;
  const category = (params.get('category') ?? '').trim();
  const search = (params.get('search') ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
  const minPrice = params.get('minPrice');
  const maxPrice = params.get('maxPrice');
  const sort = params.get('sort');
  const limit = params.get('limit');

  const query: Record<string, unknown> = {};
  if (category) query.category = category;
  if (search) {
    const pattern = escapeRegex(search);
    query.$or = [
      { name: { $regex: pattern, $options: 'i' } },
      { description: { $regex: pattern, $options: 'i' } },
    ];
  }

  // Price filters and sorting use the price customers actually pay
  // (the sale price when one is active), so this runs as an aggregation.
  const effectivePriceRange: Record<string, number> = {};
  const min = Number(minPrice);
  const max = Number(maxPrice);
  if (minPrice && Number.isFinite(min)) effectivePriceRange.$gte = min;
  if (maxPrice && Number.isFinite(max)) effectivePriceRange.$lte = max;

  let sortOptions: Record<string, 1 | -1> = { createdAt: -1 };
  if (sort === 'price_asc') sortOptions = { effectivePrice: 1, createdAt: -1 };
  if (sort === 'price_desc') sortOptions = { effectivePrice: -1, createdAt: -1 };

  const pipeline: PipelineStage[] = [
    { $match: query },
    { $addFields: { effectivePrice: EFFECTIVE_PRICE_EXPR } },
  ];
  if (Object.keys(effectivePriceRange).length > 0) {
    pipeline.push({ $match: { effectivePrice: effectivePriceRange } });
  }
  pipeline.push({ $sort: sortOptions });
  const parsedLimit = parseInt(limit ?? '', 10);
  if (Number.isInteger(parsedLimit) && parsedLimit > 0) {
    pipeline.push({ $limit: parsedLimit });
  }
  pipeline.push({ $project: { effectivePrice: 0 } });

  return json(await Product.aggregate(pipeline));
});

// POST /api/products — create a product with images (admin, multipart, up to 5 "images")
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const { fields, files } = await readForm(req, 'images', 5);

  // Validate pricing before uploading any images
  const price = parsePriceInput(fields.price, 'Regular price');
  const salePrice = parsePriceInput(fields.salePrice, 'Sale price') ?? null;
  assertValidPricing(price, salePrice);

  const images = await uploadImages(files);

  const productData: Record<string, unknown> = { ...fields, price, salePrice };
  if (fields.isSoldOut !== undefined) productData.isSoldOut = fields.isSoldOut === 'true';

  try {
    const product = await Product.create({ ...productData, images });
    return json(product, 201);
  } catch (error) {
    if (error instanceof Error && error.name === 'ValidationError') {
      return json({ message: error.message }, 400);
    }
    throw error;
  }
});
