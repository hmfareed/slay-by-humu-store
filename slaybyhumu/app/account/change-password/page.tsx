'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';
import { toSessionUser } from '@/src/lib/session';

const MIN_PASSWORD_LENGTH = 8;

const inputClass =
  'w-full bg-brand-bg border border-brand-text/10 rounded-xl px-4 py-3 text-sm font-sans focus:outline-none focus:border-brand-accent';

export default function ChangePasswordPage() {
  const { user, isLoggedIn, isLoading, login, logout } = useAuth();
  const { showNotification } = useNotification();
  const router = useRouter();
  const forced = !!user?.mustChangePassword;

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isLoading && !isLoggedIn) router.replace('/login?redirect=/account/change-password');
  }, [isLoading, isLoggedIn, router]);

  const update = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.currentPassword || !form.newPassword) {
      showNotification('Please fill in all password fields', 'error');
      return;
    }
    if (form.newPassword.length < MIN_PASSWORD_LENGTH) {
      showNotification(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 'error');
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      showNotification('New passwords do not match', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/users/me/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // Clears the temporary-password flag on this device too
        if (data.user) login(toSessionUser(data.user));
        showNotification('Your new password is set', 'success');
        router.replace(user?.role === 'admin' ? '/admin' : '/account');
      } else if (res.status === 401) {
        showNotification('Your session has ended. Please sign in again.', 'error');
        logout();
      } else {
        showNotification(data.message || 'Failed to change password', 'error');
      }
    } catch {
      showNotification('Network error. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!isLoggedIn) return null;

  return (
    <div className="min-h-screen bg-brand-bg pb-20">
      <header className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5">
        <div className="max-w-2xl mx-auto px-4 md:px-8 py-5 flex items-center gap-3">
          {!forced && (
            <Link href="/account/settings" className="text-brand-muted hover:text-brand-text transition-colors" aria-label="Back to settings">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          )}
          <h1 className="text-xl font-serif font-bold tracking-tight">{forced ? 'Choose a New Password' : 'Change Password'}</h1>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-8">
        <div className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 md:p-8">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center flex-shrink-0">
              <KeyRound className="w-5 h-5 text-brand-accent" />
            </div>
            <div>
              {forced ? (
                <>
                  <p className="font-sans font-medium text-sm">You signed in with a temporary password</p>
                  <p className="text-brand-muted text-xs font-sans mt-1 leading-relaxed">
                    It was shared with you by message, so please replace it with one only you know before you carry on.
                  </p>
                </>
              ) : (
                <p className="font-sans font-medium text-sm">Enter your current password, then choose a new one.</p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="sr-only" htmlFor="currentPassword">{forced ? 'Temporary password' : 'Current password'}</label>
            <input
              id="currentPassword"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder={forced ? 'Temporary password' : 'Current password'}
              value={form.currentPassword}
              onChange={update('currentPassword')}
              className={inputClass}
            />
            <label className="sr-only" htmlFor="newPassword">New password</label>
            <div className="relative">
              <input
                id="newPassword"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={`New password (min ${MIN_PASSWORD_LENGTH} characters)`}
                value={form.newPassword}
                onChange={update('newPassword')}
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted"
                aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <label className="sr-only" htmlFor="confirmPassword">Confirm new password</label>
            <input
              id="confirmPassword"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              className={inputClass}
            />
            <button type="submit" disabled={saving} className="btn-gold w-full py-3 text-sm disabled:opacity-50">
              {saving ? 'Saving...' : 'Save New Password'}
            </button>
          </form>

          {forced && (
            <p className="text-center mt-6 text-brand-muted font-sans text-xs">
              Not you, or want to do this later?{' '}
              <button type="button" onClick={logout} className="text-brand-accent font-medium hover:text-brand-accent/80 transition-colors">
                Sign out
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
