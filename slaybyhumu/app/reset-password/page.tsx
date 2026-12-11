'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, KeyRound, XCircle } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import BrandLogo from '@/components/BrandLogo';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showNotification } = useNotification();
  const token = (searchParams.get('token') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 8) {
      showNotification('Password must be at least 8 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotification('Passwords do not match.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setDone(true);
        showNotification('Password reset successfully!', 'success');
        setTimeout(() => router.push('/login'), 1800);
      } else {
        setErrorMsg(data.message || 'Could not reset password.');
        showNotification(data.message || 'Could not reset password.', 'error');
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
          {!token ? (
            <div className="text-center font-sans">
              <XCircle className="w-14 h-14 text-rose-500 mx-auto mb-5" />
              <h1 className="text-3xl font-serif mb-3 tracking-tight">Invalid Reset Link</h1>
              <p className="text-brand-muted text-sm mb-8">
                This password reset link is missing or incomplete. Please request a fresh link.
              </p>
              <Link href="/forgot-password" className="btn-gold inline-flex items-center justify-center px-8 py-4 text-sm">
                Request New Link
              </Link>
            </div>
          ) : done ? (
            <div className="text-center font-sans">
              <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto mb-5" />
              <h1 className="text-3xl font-serif mb-3 tracking-tight">Password Updated</h1>
              <p className="text-brand-muted text-sm mb-8">
                Your password has been reset. Redirecting you to sign in…
              </p>
              <Link href="/login" className="btn-gold inline-flex items-center justify-center px-8 py-4 text-sm">
                Sign In Now
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center mb-10">
                <div className="w-12 h-12 rounded-full bg-brand-accent/10 flex items-center justify-center mx-auto mb-5">
                  <KeyRound className="w-5 h-5 text-brand-accent" />
                </div>
                <h1 className="text-3xl md:text-4xl font-serif mb-2 tracking-tight">Choose a New Password</h1>
                <p className="text-brand-muted font-sans font-light text-sm">
                  Enter a new password of at least 8 characters.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6 font-sans">
                <div className="flex flex-col gap-2">
                  <label htmlFor="new-password" className="text-xs font-medium tracking-widest uppercase text-brand-muted">
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                    placeholder="Min. 8 characters"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="confirm-password" className="text-xs font-medium tracking-widest uppercase text-brand-muted">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full px-4 py-4 bg-transparent border border-brand-text/10 focus:outline-none focus:border-brand-accent transition-colors text-base font-light rounded-none"
                    placeholder="Re-enter password"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="text-sm text-rose-500">
                    {errorMsg}{' '}
                    <Link href="/forgot-password" className="text-brand-accent underline">
                      Request a new link
                    </Link>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-gold w-full shadow-soft tracking-wide disabled:opacity-60"
                >
                  {loading ? 'UPDATING...' : 'RESET PASSWORD'}
                </button>
              </form>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-bg flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-brand-text/10 border-t-brand-accent rounded-full animate-spin" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
