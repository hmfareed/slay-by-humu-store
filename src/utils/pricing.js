// Shared product pricing rules.
// `price` is always the regular price. `salePrice` is optional; when it is a
// positive number below `price`, it is what the customer pays.

const hasActiveSale = (product) =>
  !!product &&
  typeof product.salePrice === 'number' &&
  product.salePrice > 0 &&
  product.salePrice < product.price;

const getEffectivePrice = (product) => (hasActiveSale(product) ? product.salePrice : product.price);

// MongoDB aggregation expression equivalent of getEffectivePrice, for filtering
// and sorting by the price customers actually pay.
const EFFECTIVE_PRICE_EXPR = {
  $cond: [
    { $and: [{ $gt: ['$salePrice', 0] }, { $lt: ['$salePrice', '$price'] }] },
    '$salePrice',
    '$price',
  ],
};

class PricingError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

// Form/multipart values arrive as strings. Returns:
//   undefined -> field not supplied (leave unchanged)
//   null      -> explicitly cleared (empty string / "null")
//   number    -> parsed value
const parsePriceInput = (value, label) => {
  if (value === undefined) return undefined;
  if (value === null || value === '' || value === 'null') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) throw new PricingError(`${label} must be a valid number`);
  return num;
};

// Validates the final price/salePrice pair a product would end up with.
const assertValidPricing = (price, salePrice) => {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new PricingError('Regular price must be greater than 0');
  }
  if (salePrice === null || salePrice === undefined) return;
  if (salePrice <= 0) throw new PricingError('Sale price must be greater than 0');
  if (salePrice >= price) throw new PricingError('Sale price must be lower than the regular price');
};

module.exports = {
  hasActiveSale,
  getEffectivePrice,
  EFFECTIVE_PRICE_EXPR,
  PricingError,
  parsePriceInput,
  assertValidPricing,
};
