'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

/**
 * Returns `false` during SSR and the hydration render, `true` afterwards.
 * Use to guard UI that depends on client-only state (persisted stores,
 * theme, window APIs) without a setState-in-effect hydration flag.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}
