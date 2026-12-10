'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/src/context/AuthContext';

export const CHANGE_PASSWORD_PATH = '/account/settings';
// Pages a customer with a temporary password can still open
const ALLOWED = new Set([CHANGE_PASSWORD_PATH, '/account/change-password', '/login']);

// A customer signed in with a temporary password from the store is sent to
// choose their own before using the rest of the site, so a password that was
// shared over chat never becomes the one they keep.
export function PasswordChangeGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const mustRedirect = !!user?.mustChangePassword && !ALLOWED.has(pathname);

  useEffect(() => {
    if (mustRedirect) router.replace(CHANGE_PASSWORD_PATH);
  }, [mustRedirect, router]);

  // Don't flash the page they're being moved away from
  return mustRedirect ? null : <>{children}</>;
}
