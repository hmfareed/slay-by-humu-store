'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageVisit, trackVisitActivity } from '@/src/lib/visits';

// Counts each storefront page a visitor opens, for the admin Visitors page.
// Admin pages aren't counted.
export function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) void trackPageVisit(pathname);
  }, [pathname]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && !window.location.pathname.startsWith('/admin')) trackVisitActivity();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  return null;
}
