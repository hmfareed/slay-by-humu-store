'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, Phone, CheckCircle2, Loader2, MessageCircle } from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { formatPhoneDisplay, phoneHref, whatsappLink } from '@/src/lib/contact';
import { normalizeSocialUrl } from '@/src/lib/storeSettings';
import { SITE_NAME } from '@/src/lib/site';
import BrandLogo from '@/components/BrandLogo';

function InstagramIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function TikTokIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .593.046.87.14V9.4a6.33 6.33 0 0 0-.87-.06A6.34 6.34 0 0 0 3.13 15.7a6.34 6.34 0 0 0 10.86 4.43A6.28 6.28 0 0 0 15.82 15.7V8.72a8.18 8.18 0 0 0 4.77 1.52V6.79a4.82 4.82 0 0 1-1-.1z" />
    </svg>
  );
}

export default function Footer() {
  const { settings } = useStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  const displayPhone = formatPhoneDisplay(settings.contactPhone);
  const instagramHref = normalizeSocialUrl('instagram', settings.socialLinks?.instagram || '') || '';
  const tiktokHref = normalizeSocialUrl('tiktok', settings.socialLinks?.tiktok || '') || '';
  const whatsappHref = whatsappLink(`Hi ${brand}, I have a question about your hair collection.`, settings.contactPhone);

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setErrorMsg('Please enter your email address.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_URL}/newsletter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, source: 'footer' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || 'Could not subscribe right now. Please try again.');
        return;
      }
      setSuccessMsg(data.message || "Welcome to the VIP list!");
      setEmail('');
    } catch {
      setErrorMsg('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-brand-bg text-brand-muted py-16 md:py-24 font-sans border-t border-brand-text/5 mt-auto">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8">
          
          {/* Newsletter Section */}
          <div className="lg:col-span-4 flex flex-col items-start">
            <h3 className="text-brand-accent text-[10px] uppercase tracking-[0.2em] font-bold mb-4">Stay in the know</h3>
            <p className="text-brand-text font-serif text-2xl leading-snug mb-6 max-w-sm">
              Join our community of hair lovers and beauty enthusiasts
            </p>
            {successMsg ? (
              <div
                role="status"
                className="w-full flex items-start gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="w-full space-y-2" noValidate>
                <div className="w-full flex">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Your email address"
                    aria-label="Email address for VIP newsletter"
                    className="bg-transparent border border-brand-text/20 text-brand-text text-sm px-4 py-3 w-full focus:outline-none focus:border-brand-accent transition-colors placeholder:text-brand-muted"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-brand-accent hover:bg-[var(--color-brand-accent-hover)] text-white text-[10px] font-bold tracking-widest uppercase px-6 py-3 transition-colors disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    {submitting ? 'Joining' : 'Subscribe'}
                  </button>
                </div>
                {errorMsg && (
                  <p role="alert" className="text-xs text-rose-500 font-medium">
                    {errorMsg}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Spacer */}
          <div className="hidden lg:block lg:col-span-1"></div>

          {/* Brand Info */}
          <div className="lg:col-span-3">
            <Link
              href="/"
              className="inline-flex items-center mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
            >
              <BrandLogo variant="full" size="footer" alt={brand} />
            </Link>
            <p className="text-sm leading-relaxed max-w-xs text-brand-text mb-4">
              Luxury raw hair and extensions crafted with artistry, worn with elegance.
            </p>
            <div className="flex flex-col gap-2">
              <a href={phoneHref(settings.contactPhone)} className="inline-flex items-center gap-2 text-sm text-brand-text/80 hover:text-brand-accent transition-colors">
                <Phone className="w-4 h-4" />
                <span>{displayPhone}</span>
              </a>
              {settings.contactEmail && (
                <a href={`mailto:${settings.contactEmail}`} className="inline-flex items-center gap-2 text-sm text-brand-text/80 hover:text-brand-accent transition-colors">
                  <Mail className="w-4 h-4" />
                  <span>{settings.contactEmail}</span>
                </a>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-5" aria-label="Social media and messaging links">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat on WhatsApp"
                title="WhatsApp"
                className="w-9 h-9 rounded-full border border-brand-text/15 flex items-center justify-center text-brand-text/80 hover:border-brand-accent hover:text-brand-accent transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
              {instagramHref && (
                <a
                  href={instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow on Instagram"
                  title="Instagram"
                  className="w-9 h-9 rounded-full border border-brand-text/15 flex items-center justify-center text-brand-text/80 hover:border-brand-accent hover:text-brand-accent transition-colors"
                >
                  <InstagramIcon className="w-4 h-4" />
                </a>
              )}
              {tiktokHref && (
                <a
                  href={tiktokHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow on TikTok"
                  title="TikTok"
                  className="w-9 h-9 rounded-full border border-brand-text/15 flex items-center justify-center text-brand-text/80 hover:border-brand-accent hover:text-brand-accent transition-colors"
                >
                  <TikTokIcon className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          {/* Links Grid */}
          <div className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-4 gap-8 sm:gap-4">
            <div>
              <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-muted mb-4">Shop</h4>
              <ul className="space-y-3 text-sm text-brand-text/80">
                <li><Link href="/products?category=Straight" className="hover:text-brand-accent transition-colors">Straight</Link></li>
                <li><Link href="/products?category=Curly" className="hover:text-brand-accent transition-colors">Curly</Link></li>
                <li><Link href="/products?category=Wavy" className="hover:text-brand-accent transition-colors">Wavy</Link></li>
                <li><Link href="/products" className="hover:text-brand-accent transition-colors">All Products</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-muted mb-4">Company</h4>
              <ul className="space-y-3 text-sm text-brand-text/80">
                <li><Link href="/about" className="hover:text-brand-accent transition-colors">About</Link></li>
                <li><Link href="/contact" className="hover:text-brand-accent transition-colors">Contact</Link></li>
                <li><Link href="/faq" className="hover:text-brand-accent transition-colors">FAQ</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-muted mb-4">Account</h4>
              <ul className="space-y-3 text-sm text-brand-text/80">
                <li><Link href="/account" className="hover:text-brand-accent transition-colors">My Account</Link></li>
                <li><Link href="/wishlist" className="hover:text-brand-accent transition-colors">Wishlist</Link></li>
                <li><Link href="/track-order" className="hover:text-brand-accent transition-colors">Track Order</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-muted mb-4">Legal</h4>
              <ul className="space-y-3 text-sm text-brand-text/80">
                <li><Link href="/terms" className="hover:text-brand-accent transition-colors">Terms of Service</Link></li>
                <li><Link href="/refund-policy" className="hover:text-brand-accent transition-colors">Refund Policy</Link></li>
                <li><Link href="/privacy" className="hover:text-brand-accent transition-colors">Privacy Policy</Link></li>
              </ul>
            </div>
          </div>

        </div>

        <div className="mt-20 pt-8 border-t border-brand-text/5 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-brand-muted">
          <p>© 2026 {brand}. All rights reserved.</p>
          <div className="flex flex-row flex-wrap justify-center md:justify-end items-center gap-2 md:gap-4">
            <p>Secured payment by Paystack</p>
            <p className="hidden md:block">•</p>
            <p>Built by <strong className="text-brand-text font-semibold uppercase tracking-wider ml-1 bg-brand-text/5 px-2 py-1 rounded-md">Fareed Core Tech</strong></p>
          </div>
        </div>
      </div>
    </footer>
  );
}
