'use client';

import { Plus, Minus } from 'lucide-react';
import { stockColorClass, type Product } from '@/components/admin/products/types';

interface StockStepperProps {
  product: Product;
  busy: boolean;
  isEditing: boolean;
  editingValue: string;
  onEditingValueChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onSave: (nextStock: number) => void;
}

/** Inline -/+ stock stepper with click-to-type exact quantity. */
export default function StockStepper({
  product,
  busy,
  isEditing,
  editingValue,
  onEditingValueChange,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onSave,
}: StockStepperProps) {
  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => onSave(Math.max(0, product.stock - 1))}
        disabled={busy || product.stock <= 0}
        aria-label={`Decrease stock for ${product.name}`}
        className="w-6 h-6 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] disabled:opacity-35 transition-colors"
      >
        <Minus size={12} />
      </button>

      {isEditing ? (
        <input
          type="number"
          min="0"
          max="100000"
          autoFocus
          value={editingValue}
          onChange={(e) => onEditingValueChange(e.target.value)}
          onBlur={onCommitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onCommitEdit();
            } else if (e.key === 'Escape') {
              onCancelEdit();
            }
          }}
          aria-label={`Stock quantity for ${product.name}`}
          className="w-14 px-1.5 py-0.5 text-center text-xs font-mono font-semibold bg-white dark:bg-zinc-950 border border-[#C5A059] rounded-lg focus:outline-none text-zinc-900 dark:text-white tabular-nums"
        />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={onStartEdit}
          title="Click to type exact stock quantity"
          className={`px-2.5 py-1 rounded-full text-xs font-medium border font-mono tabular-nums cursor-pointer hover:ring-2 hover:ring-[#C5A059]/30 transition-all ${stockColorClass(product.stock)} ${busy ? 'opacity-50' : ''}`}
        >
          {product.stock} units
        </button>
      )}

      <button
        type="button"
        onClick={() => onSave(product.stock + 1)}
        disabled={busy}
        aria-label={`Increase stock for ${product.name}`}
        className="w-6 h-6 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-[#C5A059] hover:text-[#C5A059] disabled:opacity-35 transition-colors"
      >
        <Plus size={12} />
      </button>
    </div>
  );
}
