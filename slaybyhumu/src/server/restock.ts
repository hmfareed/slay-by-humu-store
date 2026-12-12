import type { Types } from 'mongoose';
import { RestockAlert } from './models';
import { isResendConfigured, sendBackInStockEmail } from './email';

export interface ProductAvailabilitySnapshot {
  stock?: number;
  isSoldOut?: boolean;
}

export interface RestockProductInfo extends ProductAvailabilitySnapshot {
  _id: Types.ObjectId | string;
  name: string;
  price: number;
  salePrice?: number | null;
  images?: string[];
}

export function isProductAvailable(product: ProductAvailabilitySnapshot | null | undefined): boolean {
  if (!product) return false;
  return !product.isSoldOut && Number(product.stock ?? 0) > 0;
}

// Sends back-in-stock emails when a product transitions from unavailable -> available.
// Atomically claims each alert before sending so concurrent updates never double-email.
export async function notifyRestockSubscribersIfAvailable(
  before: ProductAvailabilitySnapshot | null | undefined,
  after: RestockProductInfo | null | undefined,
): Promise<{ notified: number; skipped: number }> {
  if (!after) return { notified: 0, skipped: 0 };
  if (isProductAvailable(before) || !isProductAvailable(after)) {
    return { notified: 0, skipped: 0 };
  }

  const pending = await RestockAlert.find({
    product: after._id,
    notifiedAt: null,
  })
    .select('_id email')
    .lean();

  if (pending.length === 0) {
    return { notified: 0, skipped: 0 };
  }

  if (!isResendConfigured()) {
    return { notified: 0, skipped: pending.length };
  }

  const now = new Date();
  let notified = 0;
  let skipped = 0;

  await Promise.allSettled(
    pending.map(async (alert) => {
      // Atomic claim so simultaneous saves never send duplicate emails to the same shopper
      const claimed = await RestockAlert.findOneAndUpdate(
        { _id: alert._id, notifiedAt: null },
        { $set: { notifiedAt: now } },
        { new: true },
      );
      if (!claimed) return;

      const result = await sendBackInStockEmail({
        to: alert.email,
        product: after,
      });

      if (result.sent) {
        notified++;
      } else {
        // If sending failed due to a transient error, release the claim so a retry can succeed
        await RestockAlert.findOneAndUpdate(
          { _id: alert._id, notifiedAt: now },
          { $set: { notifiedAt: null } },
        );
        skipped++;
      }
    }),
  );

  return { notified, skipped };
}
