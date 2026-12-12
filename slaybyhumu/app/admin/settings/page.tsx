'use client';

import { Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import AdminDiagnosticsPanel from '@/components/admin/AdminDiagnosticsPanel';
import { VALID_TABS } from '@/components/admin/settings/tabs';
import type { SettingsTab } from '@/components/admin/settings/types';
import { useAdminSettingsData } from '@/components/admin/settings/useAdminSettingsData';
import SettingsTabList from '@/components/admin/settings/SettingsTabList';
import StoreTab from '@/components/admin/settings/StoreTab';
import DeliveryTab from '@/components/admin/settings/DeliveryTab';
import PaymentTab from '@/components/admin/settings/PaymentTab';
import NotificationsTab from '@/components/admin/settings/NotificationsTab';
import AccountTab from '@/components/admin/settings/AccountTab';
import HistoryTab from '@/components/admin/settings/HistoryTab';
import UnsavedChangesDialog from '@/components/admin/settings/UnsavedChangesDialog';

function AdminSettingsContent() {
  const searchParams = useSearchParams();
  const urlTabParam = searchParams.get('tab');
  const resolvedUrlTab = urlTabParam && VALID_TABS.has(urlTabParam as SettingsTab) ? (urlTabParam as SettingsTab) : null;

  const [activeTab, setActiveTab] = useState<SettingsTab>(resolvedUrlTab ?? 'store');
  const [prevUrlTab, setPrevUrlTab] = useState<SettingsTab | null>(resolvedUrlTab);
  const [pendingTab, setPendingTab] = useState<SettingsTab | null>(null);

  if (resolvedUrlTab !== prevUrlTab) {
    setPrevUrlTab(resolvedUrlTab);
    if (resolvedUrlTab) {
      setActiveTab(resolvedUrlTab);
    }
  }

  // All section state lives here (above the conditionally rendered tabs) so edits survive tab switches.
  const { loading, loadError, loadAll, paystackStatus, changeHistory, store, delivery, notifications, account } =
    useAdminSettingsData();
  const { isStoreDirty } = store;
  const { isDeliveryDirty } = delivery;
  const { isNotificationsDirty } = notifications;
  const { isAccountDirty } = account;

  const dirtyByTab: Record<SettingsTab, boolean> = useMemo(
    () => ({
      store: isStoreDirty,
      delivery: isDeliveryDirty,
      payment: false,
      notifications: isNotificationsDirty,
      account: isAccountDirty,
      history: false,
      diagnostics: false,
    }),
    [isStoreDirty, isDeliveryDirty, isNotificationsDirty, isAccountDirty],
  );

  const hasAnyUnsaved = Object.values(dirtyByTab).some(Boolean);

  // Warn before browser refresh / tab close when unsaved changes exist
  useEffect(() => {
    if (!hasAnyUnsaved) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasAnyUnsaved]);

  // Close confirm dialog on Escape
  useEffect(() => {
    if (!pendingTab) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPendingTab(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingTab]);

  const discardTabChanges = (tab: SettingsTab) => {
    if (tab === 'store') store.discardStoreChanges();
    else if (tab === 'delivery') delivery.discardDeliveryChanges();
    else if (tab === 'notifications') notifications.discardNotificationsChanges();
    else if (tab === 'account') account.discardAccountChanges();
  };

  const handleSelectTab = (next: SettingsTab) => {
    if (next === activeTab) return;
    if (dirtyByTab[activeTab]) {
      setPendingTab(next);
      return;
    }
    setActiveTab(next);
  };

  return (
    <div className="space-y-6 md:space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Store Settings
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1">
            Manage storefront details, delivery fees per region, store availability, alerts, and admin credentials.
          </p>
        </div>

        {/* Live status badge */}
        {!loading && !loadError && (
          <div
            className={`self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
              store.savedStore.storeOpen
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${store.savedStore.storeOpen ? 'bg-emerald-500' : 'bg-amber-500'}`}
              aria-hidden="true"
            />
            {store.savedStore.storeOpen ? 'Store Open' : 'Checkout Paused'}
          </div>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 p-4 flex items-center justify-between gap-4"
        >
          <p className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
          <button
            type="button"
            onClick={loadAll}
            className="shrink-0 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold uppercase tracking-wider hover:bg-rose-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        <SettingsTabList activeTab={activeTab} dirtyByTab={dirtyByTab} onSelectTab={handleSelectTab} />

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <div className="bg-white dark:bg-[#121212] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-8 md:p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
                <Loader2 size={24} className="animate-spin text-[#C5A059]" />
                <p className="text-xs uppercase tracking-widest font-medium">Loading store settings…</p>
              </div>
            ) : (
              <>
                {activeTab === 'store' && (
                  <StoreTab
                    storeForm={store.storeForm}
                    setStoreForm={store.setStoreForm}
                    isDirty={isStoreDirty}
                    saving={store.savingStore}
                    onSave={store.handleSaveStore}
                    onReset={() => discardTabChanges('store')}
                  />
                )}

                {activeTab === 'delivery' && (
                  <DeliveryTab
                    deliveryForm={delivery.deliveryForm}
                    setDeliveryForm={delivery.setDeliveryForm}
                    bulkFeeInput={delivery.bulkFeeInput}
                    setBulkFeeInput={delivery.setBulkFeeInput}
                    enabledCount={delivery.enabledCount}
                    isDirty={isDeliveryDirty}
                    saving={delivery.savingDelivery}
                    onSave={delivery.handleSaveDelivery}
                    onReset={() => discardTabChanges('delivery')}
                    onToggleRegion={delivery.toggleRegion}
                    onUpdateRegionFee={delivery.updateRegionFee}
                    onApplyBulkFee={delivery.applyBulkFee}
                    onEnableAllRegions={delivery.enableAllRegions}
                  />
                )}

                {activeTab === 'payment' && <PaymentTab paystackStatus={paystackStatus} />}

                {activeTab === 'notifications' && (
                  <NotificationsTab
                    notificationsForm={notifications.notificationsForm}
                    setNotificationsForm={notifications.setNotificationsForm}
                    isDirty={isNotificationsDirty}
                    saving={notifications.savingNotifications}
                    onSave={notifications.handleSaveNotifications}
                    onReset={() => discardTabChanges('notifications')}
                  />
                )}

                {activeTab === 'account' && <AccountTab account={account} />}

                {activeTab === 'history' && <HistoryTab changeHistory={changeHistory} />}

                {/* System Diagnostics / Error Log Tab */}
                {activeTab === 'diagnostics' && (
                  <section
                    id="settings-panel-diagnostics"
                    role="tabpanel"
                    aria-labelledby="settings-tab-diagnostics"
                    className="p-5 sm:p-6 md:p-8"
                  >
                    <AdminDiagnosticsPanel />
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Unsaved Changes Tab-Switch Confirmation Modal */}
      {pendingTab && (
        <UnsavedChangesDialog
          onStay={() => setPendingTab(null)}
          onDiscard={() => {
            discardTabChanges(activeTab);
            setActiveTab(pendingTab);
            setPendingTab(null);
          }}
        />
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={null}>
      <AdminSettingsContent />
    </Suspense>
  );
}
