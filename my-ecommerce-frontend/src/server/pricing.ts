import { HttpError } from './http';

// Shared product pricing rules.
// `price` is always the regular price. `salePrice` is optional; when it is a
// positive number below `price`, it is what the customer pays.

type Priced = { price: number; salePrice?: number | null };

export const hasActiveSale = (product: Priced | null | undefined): boolean =>
  !!product &&
  typeof product.salePrice === 'number' &&
  product.salePrice > 0 &&
  product.salePrice < product.price;

export const getEffectivePrice = (product: Priced): number =>
  hasActiveSale(product) ? (product.salePrice as number) : product.price;

// MongoDB aggregation expression equivalent of getEffectivePrice, for filtering
// and sorting by the price customers actually pay.
export const EFFECTIVE_PRICE_EXPR = {
  $cond: [
    { $and: [{ $gt: ['$salePrice', 0] }, { $lt: ['$salePrice', '$price'] }] },
    '$salePrice',
    '$price',
  ],
};

// Form/multipart values arrive as strings. Returns:
//   undefined -> field not supplied (leave unchanged)
//   null      -> explicitly cleared (empty string / "null")
//   number    -> parsed value
export const parsePriceInput = (value: unknown, label: string): number | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || value === '' || value === 'null') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) throw new HttpError(400, `${label} must be a valid number`);
  return num;
};

// Validates the final price/salePrice pair a product would end up with.
export const assertValidPricing = (price: unknown, salePrice: number | null | undefined) => {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new HttpError(400, 'Regular price must be greater than 0');
  }
  if (salePrice === null || salePrice === undefined) return;
  if (salePrice <= 0) throw new HttpError(400, 'Sale price must be greater than 0');
  if (salePrice >= price) throw new HttpError(400, 'Sale price must be lower than the regular price');
};
