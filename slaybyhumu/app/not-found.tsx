import Link from 'next/link';
import { StatusScreen } from '@/components/StatusScreen';
import { whatsappLink } from '@/src/lib/contact';

// Shown for any URL that isn't a page, and wherever notFound() is called
export default function NotFound() {
  return (
    <>
      <title>Page not found | Slay by Humu</title>
      <StatusScreen
        mark="404"
        title="We couldn't find that page"
        actions={
          <>
            <Link href="/products" className="btn-gold">Shop the collection</Link>
            <Link href="/" className="btn-secondary">Go home</Link>
          </>
        }
        footer={
          <>
            Looking for an order?{' '}
            <Link href="/track-order" className="text-brand-accent hover:underline">Track it here</Link>
            {' · '}
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="text-brand-accent hover:underline">
              Message us on WhatsApp
            </a>
          </>
        }
      >
        The link may be old, or the page may have moved. Everything in our collection is still right where you left it.
      </StatusScreen>
    </>
  );
}
