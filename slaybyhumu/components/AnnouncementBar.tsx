'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { isValidAnnouncementLink } from '@/src/lib/storeSettings';

const DISMISS_STORAGE_KEY = 'sbh:announcement:dismissed';
const DISMISS_EVENT = 'sbh-announcement-dismiss';

function subscribeDismissed(callback: () => void) {
  window.addEventListener(DISMISS_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(DISMISS_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getDismissedSnapshot(): string {
  try {
    return sessionStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function getDismissedServerSnapshot(): string {
  return '';
}

export default function AnnouncementBar() {
  const pathname = usePathname();
  const { settings } = useStoreSettings();
  const dismissedText = useSyncExternalStore(
    subscribeDismissed,
    getDismissedSnapshot,
    getDismissedServerSnapshot,
  );

  // Never show the customer promo bar inside the admin dashboard
  if (pathname?.startsWith('/admin')) return null;

  const announcement = settings.announcement;
  const text = announcement?.text?.trim() || '';
  if (!announcement?.enabled || !text) return null;
  if (dismissedText === text) return null;

  const rawLink = announcement.link?.trim() || '';
  const safeLink = rawLink && isValidAnnouncementLink(rawLink) ? rawLink : '';
  const isInternal = safeLink.startsWith('/');

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, text);
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  };

  const innerContent = (
    <span className="inline-flex items-center justify-center gap-2 text-center leading-snug">
      <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#C5A059] dark:text-zinc-950" aria-hidden="true" />
      <span>{text}</span>
      {safeLink && (
        <ArrowRight
          className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      )}
    </span>
  );

  return (
    <div
      role="region"
      aria-label="Store announcement"
      className="relative z-40 w-full bg-zinc-950 text-white dark:bg-[#C5A059] dark:text-zinc-950 border-b border-white/10 dark:border-black/10"
    >
      <div className="max-w-7xl mx-auto px-10 py-2 flex items-center justify-center text-xs sm:text-[13px] font-medium tracking-wide">
        {safeLink ? (
          isInternal ? (
            <Link
              href={safeLink}
              className="group inline-flex items-center justify-center hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] dark:focus-visible:ring-zinc-950 rounded-sm"
            >
              {innerContent}
            </Link>
          ) : (
            <a
              href={safeLink}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center justify-center hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] dark:focus-visible:ring-zinc-950 rounded-sm"
            >
              {innerContent}
            </a>
          )
        ) : (
          innerContent
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement"
          className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 dark:text-zinc-950/70 dark:hover:text-zinc-950 dark:hover:bg-black/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] dark:focus-visible:ring-zinc-950"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
