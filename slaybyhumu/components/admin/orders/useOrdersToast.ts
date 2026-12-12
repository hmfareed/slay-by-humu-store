import { useState } from 'react';

export type OrdersNotification = { type: 'success' | 'error'; message: string };

/** In-app floating toast notifications for the orders ledger. */
export function useOrdersToast() {
  const [notification, setNotification] = useState<OrdersNotification | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  return { notification, setNotification, showToast };
}
