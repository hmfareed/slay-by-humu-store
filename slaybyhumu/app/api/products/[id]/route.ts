import { handler, json, fail, readForm } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { uploadImages } from '@/src/server/cloudinary';
import { Product } from '@/src/server/models';
import { assertValidPricing, parsePriceInput } from '@/src/server/pricing';

type Params = { id: string };

// GET /api/products/:id
export const GET = handler<Params>(async (_req, { id }) => {
  const product = await Product.findById(id);
  if (!product) return fail(404, 'Product not found');
  return json(product);
});

// PUT /api/products/:id — update a product (admin, multipart; new images replace old)
export const PUT = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const { fields, files } = await readForm(req, 'images', 5);
  const updates: Record<string, unknown> = { ...fields };

  // Validate the price/sale price pair the product will end up with,
  // falling back to stored values for whichever field wasn't submitted.
  const price = parsePriceInput(fields.price, 'Regular price');
  const salePrice = parsePriceInput(fields.salePrice, 'Sale price');
  delete updates.price;
  delete updates.salePrice;
  if (price !== undefined || salePrice !== undefined) {
    const existing = await Product.findById(id).select('price salePrice');
    if (!existing) return fail(404, 'Product not found');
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

  if (files.length > 0) updates.images = await uploadImages(files);

  const product = await Product.findByIdAndUpdate(id, updates, { new: true });
  if (!product) return fail(404, 'Product not found');
  return json(product);
});

// DELETE /api/products/:id (admin)
export const DELETE = handler<Params>(async (req, { id }) => {
  await requireAdmin(req);
  const product = await Product.findByIdAndDelete(id);
  if (!product) return fail(404, 'Product not found');
  return json({ message: 'Product deleted successfully' });
});
