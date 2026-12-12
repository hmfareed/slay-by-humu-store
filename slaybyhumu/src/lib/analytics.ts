// Safe client-side ecommerce event helpers for Meta Pixel, TikTok Pixel, and Google Analytics 4.
// Every call is a clean no-op when pixels aren't configured or while inside /admin.

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    ttq?: {
      track?: (event: string, data?: Record<string, unknown>) => void;
      page?: () => void;
    };
    gtag?: (...args: unknown[]) => void;
  }
}

const CURRENCY = 'GHS';
const PURCHASE_SEEN_PREFIX = 'sbh:tracked-purchase:';

function canTrack(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.pathname.startsWith('/admin')) return false;
  return true;
}

export function trackPageView() {
  if (!canTrack()) return;
  try {
    window.fbq?.('track', 'PageView');
    window.ttq?.page?.();
    window.gtag?.('event', 'page_view', {
      page_path: window.location.pathname + window.location.search,
    });
  } catch {
    // Ignore third-party script errors
  }
}

export function trackViewContent(product: {
  id: string;
  name: string;
  price: number;
  category?: string;
}) {
  if (!canTrack()) return;
  const value = Number(product.price) || 0;
  try {
    window.fbq?.('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      content_category: product.category || undefined,
      value,
      currency: CURRENCY,
    });
    window.ttq?.track?.('ViewContent', {
      content_id: product.id,
      content_name: product.name,
      content_type: 'product',
      value,
      currency: CURRENCY,
    });
    window.gtag?.('event', 'view_item', {
      currency: CURRENCY,
      value,
      items: [
        {
          item_id: product.id,
          item_name: product.name,
          item_category: product.category || undefined,
          price: value,
        },
      ],
    });
  } catch {
    // Ignore third-party script errors
  }
}

export function trackAddToCart(product: {
  id: string;
  name: string;
  price: number;
  quantity?: number;
  category?: string;
}) {
  if (!canTrack()) return;
  const quantity = Math.max(1, Number(product.quantity) || 1);
  const value = Math.round((Number(product.price) || 0) * quantity * 100) / 100;
  try {
    window.fbq?.('track', 'AddToCart', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value,
      currency: CURRENCY,
    });
    window.ttq?.track?.('AddToCart', {
      content_id: product.id,
      content_name: product.name,
      content_type: 'product',
      quantity,
      value,
      currency: CURRENCY,
    });
    window.gtag?.('event', 'add_to_cart', {
      currency: CURRENCY,
      value,
      items: [
        {
          item_id: product.id,
          item_name: product.name,
          item_category: product.category || undefined,
          price: Number(product.price) || 0,
          quantity,
        },
      ],
    });
  } catch {
    // Ignore third-party script errors
  }
}

export function trackInitiateCheckout(params: { value: number; itemCount: number }) {
  if (!canTrack()) return;
  const value = Math.round((Number(params.value) || 0) * 100) / 100;
  try {
    window.fbq?.('track', 'InitiateCheckout', {
      value,
      num_items: params.itemCount,
      currency: CURRENCY,
    });
    window.ttq?.track?.('InitiateCheckout', {
      value,
      quantity: params.itemCount,
      currency: CURRENCY,
    });
    window.gtag?.('event', 'begin_checkout', {
      currency: CURRENCY,
      value,
    });
  } catch {
    // Ignore third-party script errors
  }
}

export function trackPurchase(params: {
  orderId: string;
  orderNumber?: string;
  value: number;
}) {
  if (!canTrack() || !params.orderId) return;
  const storageKey = `${PURCHASE_SEEN_PREFIX}${params.orderId}`;
  try {
    if (window.sessionStorage.getItem(storageKey)) return;
    window.sessionStorage.setItem(storageKey, '1');
  } catch {
    // Ignore restricted sessionStorage
  }

  const value = Math.round((Number(params.value) || 0) * 100) / 100;
  const transactionId = params.orderNumber || params.orderId;

  try {
    window.fbq?.('track', 'Purchase', {
      value,
      currency: CURRENCY,
      order_id: transactionId,
    });
    window.ttq?.track?.('CompletePayment', {
      value,
      currency: CURRENCY,
      order_id: transactionId,
    });
    window.gtag?.('event', 'purchase', {
      transaction_id: transactionId,
      value,
      currency: CURRENCY,
    });
  } catch {
    // Ignore third-party script errors
  }
}
