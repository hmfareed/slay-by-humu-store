'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import { Inter, Playfair_Display } from 'next/font/google';
import './globals.css';
import { StatusScreen } from '@/components/StatusScreen';
import { whatsappLink } from '@/src/lib/contact';
import { reportError } from '@/src/lib/reportError';

// The last resort, shown when the root layout itself fails. It replaces the
// whole document, so it brings its own <html>, fonts and styles.
const playfair = Playfair_Display({ subsets: ['latin'], variable: '--font-playfair' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    // Server errors are already recorded on the server; this sends browser ones
    reportError(error);
  }, [error]);

  const reference = error.digest;

  return (
    <html lang="en">
      <body className={`${inter.variable} ${playfair.variable} font-sans`}>
        <title>Something went wrong | Slay by Humu</title>
        <StatusScreen
          mark="Oops"
          title="Something went wrong"
          actions={
            <>
              <button type="button" onClick={() => unstable_retry()} className="btn-gold">Try again</button>
              {/* A full page load on purpose, in case the app itself is what broke */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="btn-secondary">Go home</a>
            </>
          }
          footer={
            <>
              Still not working?{' '}
              <a
                href={whatsappLink('Hi Slay by Humu, your site isn\'t loading for me.' + (reference ? ` Reference: ${reference}` : ''))}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-accent hover:underline"
              >
                Let us know on WhatsApp
              </a>
              {reference && <p className="mt-3 text-xs font-mono text-brand-muted/80">Reference: {reference}</p>}
            </>
          }
        >
          Sorry, the store didn&apos;t load properly. Please try again in a moment.
        </StatusScreen>
      </body>
    </html>
  );
}
