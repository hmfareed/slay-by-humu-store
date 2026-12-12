'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, Phone, CheckCircle2, Loader2 } from 'lucide-react';
import { API_URL } from '@/src/lib/api';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import { formatPhoneDisplay, phoneHref } from '@/src/lib/contact';
import { SITE_NAME } from '@/src/lib/site';
import BrandLogo from '@/components/BrandLogo';

export default function Footer() {
  const { settings } = useStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  const displayPhone = formatPhoneDisplay(settings.contactPhone);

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
