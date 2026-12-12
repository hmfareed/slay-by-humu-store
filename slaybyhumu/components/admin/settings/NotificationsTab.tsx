'use client';

import type { Dispatch, SetStateAction } from 'react';
import type { StoreNotificationsConfig } from '@/src/lib/storeSettings';
import { AccessibleSwitch, ResetButton, SaveButton, UnsavedBadge } from './shared';

/** Notifications tab panel: in-app alert toggles for admins and customers. */
export default function NotificationsTab({
  notificationsForm,
  setNotificationsForm,
  isDirty,
  saving,
  onSave,
  onReset,
}: {
  notificationsForm: StoreNotificationsConfig;
  setNotificationsForm: Dispatch<SetStateAction<StoreNotificationsConfig>>;
  isDirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  return (
    <section
      id="settings-panel-notifications"
      role="tabpanel"
      aria-labelledby="settings-tab-notifications"
      className="p-5 sm:p-6 md:p-8 space-y-8"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
            In-App Notifications
          </h2>
          <p className="text-xs text-zinc-500">
            Control which automated in-app alerts are generated during order events.
          </p>
        </div>
        {isDirty && <UnsavedBadge />}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
          <div>
            <p id="notif-new-order-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
              New Order Alerts (Admins)
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">
              Send an in-app notification to active administrators whenever a customer places a new order.
            </p>
          </div>
          <AccessibleSwitch
            id="notif-new-order"
            checked={notificationsForm.newOrder}
            onChange={(checked) =>
              setNotificationsForm((prev) => ({ ...prev, newOrder: checked }))
            }
            labelledBy="notif-new-order-label"
          />
        </div>

        <div className="flex items-center justify-between gap-4 bg-zinc-50/80 dark:bg-zinc-900/60 rounded-xl p-4 border border-zinc-200/70 dark:border-zinc-800/60">
          <div>
            <p id="notif-status-update-label" className="font-semibold text-zinc-900 dark:text-white text-sm">
              Order Status Updates (Customers)
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">
              Send an in-app notification to signed-in customers when an admin changes their order status.
            </p>
          </div>
          <AccessibleSwitch
            id="notif-status-update"
            checked={notificationsForm.statusUpdate}
            onChange={(checked) =>
              setNotificationsForm((prev) => ({ ...prev, statusUpdate: checked }))
            }
            labelledBy="notif-status-update-label"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SaveButton
          onClick={onSave}
          disabled={saving || !isDirty}
          saving={saving}
          label="Save Notifications"
        />
        {isDirty && <ResetButton onClick={onReset} disabled={saving} />}
      </div>
    </section>
  );
}
