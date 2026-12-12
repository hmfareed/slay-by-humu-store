import { handler, json, fail, readForm, readJson } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { uploadImages } from '@/src/server/cloudinary';
import { Product, RestockAlert } from '@/src/server/models';
import { assertValidPricing, parsePriceInput } from '@/src/server/pricing';
import { notifyRestockSubscribersIfAvailable } from '@/src/server/restock';

type Params = { id: string };

const MAX_PRODUCT_IMAGES = 5;

// GET /api/products/:id
export const GET = handler<Params>(async (_req, { id }) => {
  const product = await Product.findById(id);
  if (!product) return fail(404, 'Product not found');
  return json(product);
});

// PUT /api/products/:id — update a product (admin, multipart).
// If `existingImages` (JSON array of URLs already on this product) is sent,
// those URLs are kept in order and any newly uploaded files are appended (max 5 total).
// Otherwise, legacy behavior applies: new uploads replace existing images.
export const PUT = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const { fields, files } = await readForm(req, 'images', MAX_PRODUCT_IMAGES);
  const updates: Record<string, unknown> = { ...fields };
  delete updates.existingImages;

  const existing = await Product.findById(id).select('price salePrice images stock isSoldOut');
  if (!existing) return fail(404, 'Product not found');

  // Validate the price/sale price pair the product will end up with,
  // falling back to stored values for whichever field wasn't submitted.
  const price = parsePriceInput(fields.price, 'Regular price');
  const salePrice = parsePriceInput(fields.salePrice, 'Sale price');
  delete updates.price;
  delete updates.salePrice;
  if (price !== undefined || salePrice !== undefined) {
    const finalPrice = price === undefined ? existing.price : price;
    const finalSalePrice = salePrice === undefined ? existing.salePrice : salePrice;
    if (price === null) return fail(400, 'Regular price is required');
    if (price !== undefined && salePrice === undefined && finalSalePrice != null && finalSalePrice >= finalPrice) {
      return fail(400, 'The regular price must stay above the current sale price. Lower or remove the sale price first.');
    }
    assertValidPricing(finalPrice, finalSalePrice);
    if (price !== undefined) updates.price = price;
    if (salePrice !== undefined) updates.salePrice = salePrice;
  }

  if (fields.isSoldOut !== undefined) updates.isSoldOut = fields.isSoldOut === 'true';
  if (fields.isFeatured !== undefined) updates.isFeatured = fields.isFeatured === 'true';

  if (fields.existingImages !== undefined) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(fields.existingImages);
    } catch {
      return fail(400, 'Invalid existingImages list');
    }
    if (!Array.isArray(parsed)) return fail(400, 'Invalid existingImages list');

    // Only keep URLs that already belong to this product (deduplicated, preserving admin's chosen order)
    const allowed = new Set(existing.images || []);
    const kept: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && allowed.has(item) && !seen.has(item)) {
        seen.add(item);
        kept.push(item);
      }
    }

    const totalCount = kept.length + files.length;
    if (totalCount === 0) {
      return fail(400, 'A product must keep at least 1 image.');
    }
    if (totalCount > MAX_PRODUCT_IMAGES) {
      return fail(400, `A product can have at most ${MAX_PRODUCT_IMAGES} images.`);
    }

    const uploaded = files.length > 0 ? await uploadImages(files) : [];
    updates.images = [...kept, ...uploaded];
  } else if (files.length > 0) {
    updates.images = await uploadImages(files);
  }

  const product = await Product.findByIdAndUpdate(id, updates, { new: true });
  if (!product) return fail(404, 'Product not found');

  await notifyRestockSubscribersIfAvailable(existing, product);
  return json(product);
});

// PATCH /api/products/:id — quick inline inventory and/or featured update (admin, JSON)
export const PATCH = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const body: Record<string, unknown> = await readJson(req);
  const updates: Record<string, unknown> = {};

  if (body.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) {
      return fail(400, 'Stock must be a whole number of 0 or more.');
    }
    updates.stock = stock;
  }

  if (body.isFeatured !== undefined) {
    if (typeof body.isFeatured !== 'boolean') {
      return fail(400, 'isFeatured must be true or false.');
    }
    updates.isFeatured = body.isFeatured;
  }

  if (Object.keys(updates).length === 0) {
    return fail(400, 'Provide stock or isFeatured to update.');
  }

  const before = await Product.findById(id).select('stock isSoldOut').lean();
  if (!before) return fail(404, 'Product not found');

  const product = await Product.findByIdAndUpdate(id, updates, { new: true });
  if (!product) return fail(404, 'Product not found');

  await notifyRestockSubscribersIfAvailable(before, product);
  return json(product);
});

// DELETE /api/products/:id (admin)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const product = await Product.findByIdAndDelete(id);
  if (!product) return fail(404, 'Product not found');
  await RestockAlert.deleteMany({ product: id });
  return json({ message: 'Product deleted successfully' });
});
