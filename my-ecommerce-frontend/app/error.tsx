'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { StatusScreen } from '@/components/StatusScreen';
import { whatsappLink } from '@/src/lib/contact';
import { reportError } from '@/src/lib/reportError';

// Shown in place of any page that crashes. The site's header, cart and menus
// keep working around it.
export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const pathname = usePathname();

  useEffect(() => {
    console.error(error);
    // Server errors are already recorded on the server; this sends browser ones
    reportError(error);
  }, [error]);

  // Server errors carry a digest that matches the entry in Vercel's logs, so
  // a customer can quote it and we can find exactly what went wrong
  const reference = error.digest;
  const helpMessage =
    `Hi Slay by Humu, a page on your site didn't load for me (${pathname}).` + (reference ? ` Reference: ${reference}` : '');

  return (
    <>
      <title>Something went wrong | Slay by Humu</title>
      <StatusScreen
        mark="Oops"
        title="Something went wrong"
        actions={
          <>
            <button type="button" onClick={() => unstable_retry()} className="btn-gold">Try again</button>
            <Link href="/" className="btn-secondary">Go home</Link>
          </>
        }
        footer={
          <>
            Still not working?{' '}
            <a href={whatsappLink(helpMessage)} target="_blank" rel="noopener noreferrer" className="text-brand-accent hover:underline">
              Let us know on WhatsApp
            </a>
            {reference && <p className="mt-3 text-xs font-mono text-brand-muted/80">Reference: {reference}</p>}
          </>
        }
      >
        Sorry, this page didn&apos;t load properly. It&apos;s usually a temporary hiccup, so trying again often fixes it.
      </StatusScreen>
    </>
  );
}
