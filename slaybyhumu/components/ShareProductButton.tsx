'use client';

import { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import { useNotification } from '@/src/context/NotificationContext';
import { SITE_NAME, SITE_URL } from '@/src/lib/site';

export default function ShareProductButton({
  productId,
  productName,
  price,
  variant = 'pill',
  className = '',
}: {
  productId: string;
  productName: string;
  price?: number;
  variant?: 'icon' | 'pill';
  className?: string;
}) {
  const { showNotification } = useNotification();
  const [copied, setCopied] = useState(false);

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL;
    const url = `${origin}/products/${productId}`;
    const text =
      price != null
        ? `Check out ${productName} (₵${Number(price).toFixed(2)}) at ${SITE_NAME}`
        : `Check out ${productName} at ${SITE_NAME}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: productName, text, url });
        return;
      } catch (err) {
        // User cancelled native share sheet; do not show an error
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showNotification('Product link copied — ready to share!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotification('Could not copy link. Copy it from your browser address bar.', 'error');
    }
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={(e) => void handleShare(e)}
        aria-label={`Share ${productName}`}
        title={copied ? 'Link copied' : 'Share product'}
        className={`w-9 h-9 rounded-full bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md border border-black/5 dark:border-white/10 shadow-sm flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${className}`}
      >
        {copied ? (
          <Check className="w-4 h-4 text-emerald-500" />
        ) : (
          <Share2 className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => void handleShare(e)}
      aria-label={`Share ${productName}`}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-brand-text/15 bg-brand-panel/60 text-brand-text hover:border-brand-accent/50 hover:text-brand-accent text-xs font-sans font-semibold uppercase tracking-wider transition-all active:scale-95 ${className}`}
    >
      {copied ? (
        <>
          <Check className="w-4 h-4 text-emerald-500" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </>
      )}
    </button>
  );
}
