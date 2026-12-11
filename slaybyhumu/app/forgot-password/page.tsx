'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import BrandLogo from '@/components/BrandLogo';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';

export default function ForgotPasswordPage() {
  const { showNotification } = useNotification();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(cleaned)) {
      showNotification('Please enter a valid email address.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubmitted(true);
      } else {
        showNotification(data.message || 'Could not process your request.', 'error');
      }
    } catch {
      showNotification('Network error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col">
      <nav className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5">
        <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-12 py-2.5 md:py-3 flex justify-between items-center">
          <Link
            href="/"
            className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/60 rounded-sm"
          >
            <BrandLogo variant="compact" size="nav" highPriority />
          </Link>
          <div className="flex gap-6 md:gap-10 text-[15px] font-sans font-medium items-center">
            <Link href="/products" className="hover:text-brand-accent transition-colors">Shop</Link>
            <Link href="/login" className="hover:text-brand-accent transition-colors">Sign In</Link>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </nav>

      <div className="flex-1 flex items-center justify-center py-20 px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="bg-brand-panel p-10 md:p-14 rounded-3xl shadow-soft border border-brand-text/5 w-full max-w-lg"
        >
          {submitted ? (
            <div className="text-center font-sans">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-6">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <h1 className="text-3xl font-serif mb-3 tracking-tight">Check your email</h1>
              <p className="text-brand-muted text-sm leading-relaxed mb-8">
                If an account exists for <strong className="text-brand-text">{email.trim()}</strong>, we&apos;ve sent a password reset link. The link expires in 30 minutes.
              </p>
              <div className="space-y-3">
                <Link href="/login" className="btn-gold w-full inline-flex items-center justify-center py-4 text-sm tracking-wide">
                  Return to Sign In
                </Link>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="text-xs text-brand-muted hover:text-brand-accent transition-colors"
                >
                  Use a different email address
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center mb-10">
                <div className="w-12 h-12 rounded-full bg-brand-accent/10 flex items-center justify-center mx-auto mb-5">
                  <Mail className="w-5 h-5 text-brand-accent" />
                </div>
                <h1 className="text-3xl md:text-4xl font-serif mb-2 tracking-tight">Forgot Password</h1>
                <p className="text-brand-muted font-sans font-light text-sm">
                  Enter the email address on your account and we&apos;ll send you a reset link.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-8 font-sans">
                <div className="flex flex-col gap-2">
                  <label htmlFor="forgot-email" className="text-xs font-medium tracking-widest uppercase text-brand-muted">
                    Email Address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                    placeholder="humu@example.com"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-gold w-full shadow-soft tracking-wide disabled:opacity-60"
                >
                  {loading ? 'SENDING LINK...' : 'SEND RESET LINK'}
                </button>
              </form>

              <div className="text-center mt-8">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 text-sm font-sans text-brand-muted hover:text-brand-accent transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
