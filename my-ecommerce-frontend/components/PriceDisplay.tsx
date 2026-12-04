import { formatCedi, isOnSale } from '@/src/lib/pricing';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const ORIGINAL_SIZE: Record<Size, string> = {
  xs: 'text-[10px]',
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
  xl: 'text-lg',
};

const BADGE_SIZE: Record<Size, string> = {
  xs: 'text-[9px] px-1.5 py-px',
  sm: 'text-[10px] px-2 py-0.5',
  md: 'text-[10px] px-2 py-0.5',
  lg: 'text-[11px] px-2.5 py-1',
  xl: 'text-xs px-3 py-1',
};

interface PriceDisplayProps {
  price: number;
  salePrice?: number | null;
  /** Multiplies both prices, for cart line totals. */
  quantity?: number;
  size?: Size;
  showBadge?: boolean;
  /** Wrapper classes (layout, alignment). */
  className?: string;
  /** Classes for the price the customer pays. */
  priceClassName?: string;
  /** Classes for the struck-through original price. */
  originalClassName?: string;
  /** Amount formatter; defaults to ₵0.00. */
  format?: (amount: number) => string;
}

/**
 * Shows the price a customer pays. When a valid sale price is set, the sale
 * price is shown prominently with the original price struck through beside it
 * and an "ON SALE" badge.
 */
export default function PriceDisplay({
  price,
  salePrice,
  quantity = 1,
  size = 'md',
  showBadge = true,
  className = '',
  priceClassName = 'text-brand-accent font-semibold',
  originalClassName = 'text-brand-muted',
  format = formatCedi,
}: PriceDisplayProps) {
  const product = { price, salePrice };

  if (!isOnSale(product)) {
    return (
      <span className={`inline-flex items-baseline ${className}`}>
        <span className={priceClassName}>{format(price * quantity)}</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-1 ${className}`}>
      <span className={priceClassName}>
        <span className="sr-only">Sale price: </span>
        {format(product.salePrice * quantity)}
      </span>
      <del className={`${ORIGINAL_SIZE[size]} font-normal line-through decoration-1 ${originalClassName}`}>
        <span className="sr-only">Original price: </span>
        {format(price * quantity)}
      </del>
      {showBadge && (
        <span
          className={`self-center bg-rose-600 font-sans font-bold uppercase leading-none tracking-wider text-white ${BADGE_SIZE[size]}`}
        >
          On Sale
        </span>
      )}
    </span>
  );
}
