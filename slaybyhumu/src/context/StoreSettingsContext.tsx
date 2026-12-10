'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_URL } from '@/src/lib/api';
import { DEFAULT_PUBLIC_STORE_SETTINGS, type PublicStoreSettings } from '@/src/lib/storeSettings';

interface StoreSettingsContextType {
  settings: PublicStoreSettings;
  refreshSettings: () => Promise<void>;
  setSettings: (next: PublicStoreSettings) => void;
}

const StoreSettingsContext = createContext<StoreSettingsContextType>({
  settings: DEFAULT_PUBLIC_STORE_SETTINGS,
  refreshSettings: async () => {},
  setSettings: () => {},
});

export function StoreSettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings?: PublicStoreSettings;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<PublicStoreSettings>(
    initialSettings ?? DEFAULT_PUBLIC_STORE_SETTINGS,
  );

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/settings`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object' && typeof data.storeName === 'string') {
        setSettings(data);
      }
    } catch {
      // Keep existing or fallback settings if network fails
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/settings`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && data && typeof data === 'object' && typeof data.storeName === 'string') {
          setSettings(data);
        }
      } catch {
        // Keep existing or fallback settings if network fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <StoreSettingsContext.Provider value={{ settings, refreshSettings, setSettings }}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export function useStoreSettings() {
  return useContext(StoreSettingsContext);
}
