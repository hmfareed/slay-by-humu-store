// Mirrors src/utils/pricing.js on the backend: `price` is the regular price,
// and an optional `salePrice` below it is what the customer pays.

export interface Priceable {
  price: number;
  salePrice?: number | null;
}

export const isOnSale = (p: Priceable): p is Priceable & { salePrice: number } =>
  typeof p.salePrice === 'number' && p.salePrice > 0 && p.salePrice < p.price;

export const getEffectivePrice = (p: Priceable): number => (isOnSale(p) ? p.salePrice : p.price);

export const formatCedi = (amount: number): string => `₵${amount.toFixed(2)}`;
