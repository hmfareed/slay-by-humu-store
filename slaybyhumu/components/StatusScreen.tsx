import Link from 'next/link';
import type { ReactNode } from 'react';
import BrandLogo from '@/components/BrandLogo';

// The shared look of the "page not found" and error pages: the store's
// wordmark, a large serif mark, a short explanation and clear ways onward.
// No hooks, so both server pages and client error boundaries can use it.
export function StatusScreen({
  mark,
  title,
  children,
  actions,
  footer,
}: {
  mark: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="min-h-screen flex flex-col bg-brand-bg text-brand-text font-sans">
      <header className="border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-2.5 md:py-3">
          <Link
            href="/"
            className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
          >
            <BrandLogo variant="compact" size="nav" highPriority />
          </Link>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-20 pb-32 md:pb-20">
        <div className="w-full max-w-lg text-center">
          <p className="font-serif text-brand-accent text-7xl md:text-8xl leading-none tracking-tight mb-6" aria-hidden="true">
            {mark}
          </p>
          <h1 className="font-serif text-3xl md:text-4xl tracking-tight mb-4">{title}</h1>
          <div className="text-brand-muted font-light leading-relaxed mb-10">{children}</div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">{actions}</div>
          {footer && <div className="mt-10 text-sm text-brand-muted">{footer}</div>}
        </div>
      </div>
    </main>
  );
}
