'use client';

import { Truck, StickyNote, Save } from 'lucide-react';
import type { Order } from '@/components/admin/orders/types';

export interface OrderFulfillmentFormProps {
  selectedOrder: Order;
  courierName: string;
  setCourierName: (value: string) => void;
  courierPhone: string;
  setCourierPhone: (value: string) => void;
  trackingNumber: string;
  setTrackingNumber: (value: string) => void;
  adminNotes: string;
  setAdminNotes: (value: string) => void;
  savingFulfillment: boolean;
  handleSaveFulfillment: () => Promise<void>;
}

/** Courier / tracking details and private staff notes inside the order drawer. */
export default function OrderFulfillmentForm({
  selectedOrder,
  courierName,
  setCourierName,
  courierPhone,
  setCourierPhone,
  trackingNumber,
  setTrackingNumber,
  adminNotes,
  setAdminNotes,
  savingFulfillment,
  handleSaveFulfillment,
}: OrderFulfillmentFormProps) {
  const isFulfillmentDirty = Boolean(
    selectedOrder &&
      (courierName !== (selectedOrder.fulfillment?.courierName || '') ||
        courierPhone !== (selectedOrder.fulfillment?.courierPhone || '') ||
        trackingNumber !== (selectedOrder.fulfillment?.trackingNumber || '') ||
        adminNotes !== (selectedOrder.adminNotes || '')),
  );

  return (
    <div className="bg-zinc-50/80 dark:bg-zinc-900/60 rounded-2xl p-4 border border-zinc-100 dark:border-zinc-800/60 space-y-3.5">
      <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-2">
        <Truck size={13} className="text-[#C5A059]" /> Courier &amp; Tracking
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="order-courier-name" className="block text-[11px] font-medium text-zinc-500 mb-1">
            Rider / Courier
          </label>
          <input
            id="order-courier-name"
            type="text"
            maxLength={120}
            value={courierName}
            onChange={(e) => setCourierName(e.target.value)}
            placeholder="e.g. Bolt Rider / DHL"
            className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
          />
        </div>
        <div>
          <label htmlFor="order-courier-phone" className="block text-[11px] font-medium text-zinc-500 mb-1">
            Rider Phone
          </label>
          <input
            id="order-courier-phone"
            type="tel"
            maxLength={120}
            value={courierPhone}
            onChange={(e) => setCourierPhone(e.target.value)}
            placeholder="e.g. 024 123 4567"
            className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
          />
        </div>
      </div>
      <div>
        <label htmlFor="order-tracking-number" className="block text-[11px] font-medium text-zinc-500 mb-1">
          Tracking Number / Dispatch Reference
        </label>
        <input
          id="order-tracking-number"
          type="text"
          maxLength={120}
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          placeholder="Optional tracking ID"
          className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40"
        />
      </div>
      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
        <label htmlFor="order-admin-notes" className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
          <StickyNote size={13} className="text-[#C5A059]" /> Private Staff Notes
        </label>
        <textarea
          id="order-admin-notes"
          rows={3}
          maxLength={2000}
          value={adminNotes}
          onChange={(e) => setAdminNotes(e.target.value)}
          placeholder="Internal notes only (e.g. lace customization, hold until Friday) — never shown to customers"
          className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C5A059]/40 resize-none"
        />
      </div>
      <button
        type="button"
        onClick={() => void handleSaveFulfillment()}
        disabled={savingFulfillment || !isFulfillmentDirty}
        className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-[#C5A059] dark:hover:bg-[#b08d4b] text-white dark:text-zinc-950 rounded-xl text-xs font-semibold uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40"
      >
        <Save size={14} />
        {savingFulfillment ? 'Saving...' : 'Save Delivery & Notes'}
      </button>
    </div>
  );
}
