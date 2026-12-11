// app/login/page.tsx
'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

import { useNotification } from '@/src/context/NotificationContext';
import { useAuth } from '@/src/context/AuthContext';
import { useCartStore } from '@/src/store/cartStore';
import { useWishlistStore } from '@/src/store/wishlistStore';
import { API_URL } from '@/src/lib/api';
import { claimGuestOrder } from '@/src/lib/guestOrders';

export default function LoginPage() {
  const { showNotification } = useNotification();
  const { login } = useAuth();
  const clearCart = useCartStore((s) => s.clearCart);
  const clearWishlist = useWishlistStore((s) => s.clearWishlist);
  
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('expired=true')) {
      showNotification('Your session has expired. Please sign in again.', 'info');
    }
  }, [showNotification]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Strict email validation
    const emailStr = formData.email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(emailStr)) {
      showNotification('Please enter a valid email address.', 'error');
      return;
    }

    // Phone validation for registration
    if (!isLogin && (!formData.phone || formData.phone.length < 10)) {
      showNotification('Please enter a valid phone number.', 'error');
      return;
    }

    // Password length for registration (matches the server's rule)
    if (!isLogin && formData.password.length < 8) {
      showNotification('Password must be at least 8 characters.', 'error');
      return;
    }

    setLoading(true);

    const url = isLogin 
      ? `${API_URL}/users/login` 
      : `${API_URL}/users/register`;

    const body = isLogin 
      ? { email: emailStr, password: formData.password }
      : { ...formData, email: emailStr };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (res.ok) {
        const params = new URLSearchParams(window.location.search);
        // Only allow same-site relative redirects (blocks open redirects like //evil.com)
        const rawRedirect = params.get('redirect') || '';
        const redirectTo = /^\/(?!\/)[\w\-/?=&.%]*$/.test(rawRedirect) ? rawRedirect : '';
        const claimOrderId = params.get('claim') || '';

        // Keep the guest's cart when they're logging in mid-checkout
        if (!isLogin && !redirectTo.startsWith('/checkout')) {
          clearCart();
          clearWishlist();
        }

        // The server has set the session cookie; keep the account's profile for the UI
        login({ _id: data._id, name: data.name, email: data.email, role: data.role || 'user', avatar: data.avatar, mustChangePassword: data.mustChangePassword === true });

        // Link the guest order the customer explicitly chose to save
        if (claimOrderId) {
          const linked = await claimGuestOrder(claimOrderId);
          showNotification(
            linked ? 'Your order has been saved to your account.' : 'Signed in, but we could not link that order.',
            linked ? 'success' : 'info'
          );
        } else {
          showNotification(isLogin ? 'Login successful! Redirecting...' : 'Account created successfully!', 'success');
        }
        
        setTimeout(() => {
          if (data.mustChangePassword) {
            // Signed in with a temporary password from the store
            router.push('/account/settings');
          } else if (data.role === 'admin') {
            router.push('/admin');
          } else {
            router.push(redirectTo || '/');
          }
        }, 1200);
      } else {
        showNotification(data.message || 'Something went wrong', 'error');
      }
    } catch (error) {
      showNotification('Network error. Make sure backend is running.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const inputBase =
    'w-full px-0 py-3 bg-transparent border-0 border-b border-brand-text/20 focus:outline-none focus:border-brand-accent transition-colors text-base font-light text-brand-text placeholder:text-brand-muted/60 caret-brand-accent rounded-none';

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text grid grid-cols-1 lg:grid-cols-2 overflow-x-clip">
      {/* Left Side — Fixed Official Brand Showcase (independent of right-side height) */}
      <aside className="relative bg-brand-bg text-brand-text flex flex-col justify-between overflow-hidden px-6 py-6 sm:px-10 sm:py-8 lg:px-12 lg:py-10 lg:sticky lg:top-0 lg:h-screen lg:self-start">
        {/* Top Bar on Brand Side */}
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-sans uppercase tracking-[0.18em] text-brand-muted hover:text-brand-accent transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to store
          </Link>

          {/* Mobile quick actions */}
          <div className="flex items-center gap-5 lg:hidden">
            <Link
              href="/products"
              className="text-xs font-sans uppercase tracking-[0.18em] text-brand-muted hover:text-brand-accent transition-colors"
            >
              Shop
            </Link>
            <ThemeToggle variant="icon" />
          </div>
        </div>

        {/* Centered Official Logo (transparent cutouts matched to light & dark themes) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 my-6 sm:my-8 lg:my-auto flex items-center justify-center"
        >
          <div className="w-full max-w-[320px] sm:max-w-[400px] lg:max-w-[500px]">
            <Image
              src="/logo-light-v2.png"
              alt="Slay By Humu — Premium Wigs"
              width={1167}
              height={829}
              priority
              sizes="(max-width: 1024px) 85vw, 42vw"
              className="w-full h-auto select-none block dark:hidden"
            />
            <Image
              src="/logo-dark-v2.png"
              alt="Slay By Humu — Premium Wigs"
              width={1167}
              height={829}
              priority
              sizes="(max-width: 1024px) 85vw, 42vw"
              className="w-full h-auto select-none hidden dark:block"
            />
          </div>
        </motion.div>

        {/* Quiet Brand Footer (desktop) */}
        <div className="relative z-10 hidden lg:flex items-center justify-between text-[11px] font-sans tracking-[0.2em] uppercase text-brand-muted/70">
          <span>Luxury Raw &amp; Virgin Hair</span>
          <span>Accra, Ghana</span>
        </div>
      </aside>

      {/* Right Side — Flat on the Page Form */}
      <main className="bg-brand-bg flex flex-col lg:min-h-screen lg:border-l lg:border-brand-text/10">
        {/* Desktop Top Utility Bar */}
        <header className="hidden lg:flex items-center justify-end gap-8 px-12 py-10">
          <Link
            href="/"
            className="text-xs font-sans font-medium uppercase tracking-[0.18em] text-brand-muted hover:text-brand-accent transition-colors"
          >
            Home
          </Link>
          <Link
            href="/products"
            className="text-xs font-sans font-medium uppercase tracking-[0.18em] text-brand-muted hover:text-brand-accent transition-colors"
          >
            Shop
          </Link>
          <ThemeToggle variant="icon" />
        </header>

        {/* Centered Flat Form Area (no card, no box shadow, no floating container) */}
        <div className="flex-1 flex items-center justify-center px-6 py-10 sm:px-10 md:px-16 lg:px-16 lg:pb-16 lg:pt-2">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[420px]"
          >
            {/* Heading */}
            <div className="mb-8">
              <h1 className="text-4xl sm:text-[42px] leading-[1.1] font-serif font-bold tracking-tight text-brand-text">
                {isLogin ? 'Sign In' : 'Create Account'}
              </h1>
              <p className="text-brand-muted font-sans font-light text-sm mt-2.5">
                {isLogin ? 'Access your luxury collection' : 'Join the Slay By Humu community'}
              </p>
            </div>

            {/* Flat Underline Mode Tabs */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 border-b border-brand-text/10 mb-9 font-sans"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isLogin}
                onClick={() => setIsLogin(true)}
                className={`pb-3 text-xs font-medium uppercase tracking-[0.18em] transition-colors relative cursor-pointer ${
                  isLogin ? 'text-brand-text' : 'text-brand-muted hover:text-brand-text'
                }`}
              >
                Sign In
                {isLogin && (
                  <motion.span
                    layoutId="auth-tab-indicator"
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-brand-accent"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isLogin}
                onClick={() => setIsLogin(false)}
                className={`pb-3 text-xs font-medium uppercase tracking-[0.18em] transition-colors relative cursor-pointer ${
                  !isLogin ? 'text-brand-text' : 'text-brand-muted hover:text-brand-text'
                }`}
              >
                Create Account
                {!isLogin && (
                  <motion.span
                    layoutId="auth-tab-indicator"
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-brand-accent"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 font-sans">
              <AnimatePresence initial={false}>
                {!isLogin && (
                  <motion.div
                    key="signup-fields"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden space-y-6"
                  >
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="auth-name"
                        className="text-[11px] font-sans font-medium tracking-[0.16em] uppercase text-brand-muted"
                      >
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        name="name"
                        autoComplete="name"
                        value={formData.name}
                        onChange={handleChange}
                        required
                        className={inputBase}
                        placeholder="e.g. Humu Salma"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="auth-phone"
                        className="text-[11px] font-sans font-medium tracking-[0.16em] uppercase text-brand-muted"
                      >
                        Phone Number
                      </label>
                      <input
                        id="auth-phone"
                        type="tel"
                        inputMode="tel"
                        name="phone"
                        autoComplete="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        required
                        className={inputBase}
                        placeholder="+233 24 000 0000"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-[11px] font-sans font-medium tracking-[0.16em] uppercase text-brand-muted"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  name="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className={inputBase}
                  placeholder="humu@example.com"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-4">
                  <label
                    htmlFor="auth-password"
                    className="text-[11px] font-sans font-medium tracking-[0.16em] uppercase text-brand-muted"
                  >
                    Password
                  </label>
                  {isLogin && (
                    <Link
                      href="/forgot-password"
                      className="text-xs font-sans font-medium text-brand-accent hover:text-brand-accent/80 transition-colors"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    value={formData.password}
                    onChange={handleChange}
                    required
                    className={`${inputBase} pr-10`}
                    placeholder="Min. 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-1/2 -translate-y-1/2 p-1.5 text-brand-muted hover:text-brand-text transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-gold w-full py-4 tracking-[0.2em] disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-3">
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Processing...
                    </span>
                  ) : isLogin ? 'SIGN IN' : 'CREATE ACCOUNT'}
                </button>
              </div>

              {!isLogin && (
                <p className="text-center text-xs text-brand-muted font-light leading-relaxed">
                  By creating an account you agree to our{' '}
                  <Link href="/terms" className="text-brand-accent hover:underline underline-offset-4">Terms</Link> and{' '}
                  <Link href="/privacy" className="text-brand-accent hover:underline underline-offset-4">Privacy Policy</Link>.
                </p>
              )}
            </form>

            <p className="text-center mt-8 pt-6 border-t border-brand-text/10 text-brand-muted font-sans font-light text-sm">
              {isLogin ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
                className="text-brand-accent font-medium hover:text-brand-accent/80 transition-colors ml-1 cursor-pointer"
              >
                {isLogin ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
