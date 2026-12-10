'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/src/context/AuthContext';
import { useNotification } from '@/src/context/NotificationContext';
import { API_URL } from '@/src/lib/api';
import { EMAIL_REGEX, isValidPhone } from '@/src/lib/checkout';
import { compressImage, fitsUploadLimit, TOO_LARGE_MESSAGE } from '@/src/lib/compressImage';
import { toSessionUser } from '@/src/lib/session';
import { ThemeToggle } from '@/components/ThemeToggle';

const MIN_PASSWORD_LENGTH = 8;

type ProfileForm = {
  name: string;
  email: string;
  phone: string;
};

type NotificationPrefs = {
  orderUpdates: boolean;
  promotions: boolean;
};

type SavingState = {
  profile: boolean;
  avatar: boolean;
  notifications: boolean;
  password: boolean;
  deleteAccount: boolean;
};

function AccessibleSwitch({
  id,
  checked,
  onChange,
  labelledBy,
  disabled,
}: {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-panel disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-brand-accent' : 'bg-brand-text/20'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

export default function CustomerSettingsPage() {
  const router = useRouter();
  const { user, isLoggedIn, isLoading: authLoading, login, logout, refreshUser } = useAuth();
  const { showNotification } = useNotification();
  const { resolvedTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const forcedPasswordChange = !!user?.mustChangePassword;
  const isAdmin = user?.role === 'admin';

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Independent loading state for each section
  const [saving, setSaving] = useState<SavingState>({
    profile: false,
    avatar: false,
    notifications: false,
    password: false,
    deleteAccount: false,
  });

  // Profile state + saved snapshot for dirty tracking
  const [savedProfile, setSavedProfile] = useState<ProfileForm>({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
  });
  const [profileForm, setProfileForm] = useState<ProfileForm>({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
  });
  const [avatarUrl, setAvatarUrl] = useState<string>(user?.avatar || '');
  const [emailPassword, setEmailPassword] = useState('');

  // Notification preferences state + saved snapshot
  const [savedPrefs, setSavedPrefs] = useState<NotificationPrefs>({
    orderUpdates: true,
    promotions: true,
  });
  const [prefsForm, setPrefsForm] = useState<NotificationPrefs>({
    orderUpdates: true,
    promotions: true,
  });

  // Password change state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswords, setShowPasswords] = useState(false);

  // Account deletion modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  // Unsaved leave confirmation modal
  const [pendingLeaveHref, setPendingLeaveHref] = useState<string | null>(null);

  const applyFetchedProfile = useCallback(
    (data: {
      name?: string;
      email?: string;
      phone?: string;
      avatar?: string;
      notificationPreferences?: Partial<NotificationPrefs>;
    }) => {
      const nextProfile: ProfileForm = {
        name: data.name || '',
        email: data.email || '',
        phone: data.phone || '',
      };
      const nextPrefs: NotificationPrefs = {
        orderUpdates: data.notificationPreferences?.orderUpdates ?? true,
        promotions: data.notificationPreferences?.promotions ?? true,
      };
      setSavedProfile(nextProfile);
      setProfileForm(nextProfile);
      setAvatarUrl(data.avatar || '');
      setSavedPrefs(nextPrefs);
      setPrefsForm(nextPrefs);
    },
    [],
  );

  useEffect(() => {
    if (!isLoggedIn || forcedPasswordChange) return;
    let cancelled = false;
    (async () => {
      setLoadingProfile(true);
      setLoadError('');
      try {
        const res = await fetch(`${API_URL}/users/me`, { cache: 'no-store' });
        if (cancelled) return;
        if (res.status === 401) {
          logout();
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'Failed to load account settings');
        }
        applyFetchedProfile(data);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to load settings';
        setLoadError(msg);
        showNotification(msg, 'error');
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, forcedPasswordChange, applyFetchedProfile, logout, showNotification]);

  const emailChanged =
    profileForm.email.trim().toLowerCase() !== savedProfile.email.trim().toLowerCase();

  const isProfileDirty = useMemo(
    () =>
      profileForm.name !== savedProfile.name ||
      profileForm.phone !== savedProfile.phone ||
      emailChanged ||
      emailPassword.length > 0,
    [profileForm.name, profileForm.phone, savedProfile.name, savedProfile.phone, emailChanged, emailPassword],
  );

  const isPrefsDirty = useMemo(
    () =>
      prefsForm.orderUpdates !== savedPrefs.orderUpdates ||
      prefsForm.promotions !== savedPrefs.promotions,
    [prefsForm, savedPrefs],
  );

  const isPasswordDirty =
    pwForm.currentPassword.length > 0 ||
    pwForm.newPassword.length > 0 ||
    pwForm.confirmPassword.length > 0;

  const hasUnsavedChanges = !forcedPasswordChange && (isProfileDirty || isPrefsDirty || isPasswordDirty);

  // Warn before closing or reloading page with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Close open dialogs with Escape
  useEffect(() => {
    if (!showDeleteModal && !pendingLeaveHref) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!saving.deleteAccount) setShowDeleteModal(false);
        setPendingLeaveHref(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDeleteModal, pendingLeaveHref, saving.deleteAccount]);

  const handleBackNavigation = (href: string) => {
    if (hasUnsavedChanges) {
      setPendingLeaveHref(href);
      return;
    }
    router.push(href);
  };

  // ── Profile & Avatar handlers ───────────────────────────────────────────

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isLoggedIn) return;

    setSaving((s) => ({ ...s, avatar: true }));
    try {
      const photo = await compressImage(file);
      if (!fitsUploadLimit([photo])) {
        showNotification(TOO_LARGE_MESSAGE, 'error');
        return;
      }
      const formData = new FormData();
      formData.append('avatar', photo);
      const res = await fetch(`${API_URL}/users/me/avatar`, {
        method: 'PUT',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotification(data.message || 'Failed to upload profile photo', 'error');
        return;
      }
      setAvatarUrl(data.avatar || '');
      await refreshUser();
      showNotification('Profile photo updated', 'success');
    } catch {
      showNotification('Network error while uploading photo', 'error');
    } finally {
      setSaving((s) => ({ ...s, avatar: false }));
    }
  };

  const handleAvatarRemove = async () => {
    if (!avatarUrl || !isLoggedIn) return;
    setSaving((s) => ({ ...s, avatar: true }));
    try {
      const res = await fetch(`${API_URL}/users/me/avatar`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotification(data.message || 'Failed to remove profile photo', 'error');
        return;
      }
      setAvatarUrl('');
      await refreshUser();
      showNotification('Profile photo removed', 'success');
    } catch {
      showNotification('Network error while removing photo', 'error');
    } finally {
      setSaving((s) => ({ ...s, avatar: false }));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = profileForm.name.trim();
    const email = profileForm.email.trim().toLowerCase();
    const phone = profileForm.phone.trim();

    if (!name) {
      showNotification('Full name is required', 'error');
      return;
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      showNotification('Please enter a valid email address', 'error');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      showNotification('Please enter a valid phone number', 'error');
      return;
    }
    if (emailChanged && !emailPassword) {
      showNotification('Enter your current password to confirm your new email', 'error');
      return;
    }

    setSaving((s) => ({ ...s, profile: true }));
    try {
      const res = await fetch(`${API_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          email,
          ...(emailChanged ? { currentPassword: emailPassword } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        showNotification('Your session has ended. Please sign in again.', 'error');
        logout();
        return;
      }
      if (!res.ok) {
        showNotification(data.message || 'Failed to update profile', 'error');
        return;
      }
      const updated: ProfileForm = {
        name: data.name ?? name,
        email: data.email ?? email,
        phone: data.phone ?? phone,
      };
      setSavedProfile(updated);
      setProfileForm(updated);
      setEmailPassword('');
      await refreshUser();
      showNotification('Profile saved', 'success');
    } catch {
      showNotification('Network error while saving profile', 'error');
    } finally {
      setSaving((s) => ({ ...s, profile: false }));
    }
  };

  // ── Notification Preferences handler ────────────────────────────────────

  const handleSaveNotifications = async () => {
    setSaving((s) => ({ ...s, notifications: true }));
    try {
      const res = await fetch(`${API_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationPreferences: prefsForm }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        showNotification('Your session has ended. Please sign in again.', 'error');
        logout();
        return;
      }
      if (!res.ok) {
        showNotification(data.message || 'Failed to save notification preferences', 'error');
        return;
      }
      const nextPrefs: NotificationPrefs = {
        orderUpdates: data.notificationPreferences?.orderUpdates ?? prefsForm.orderUpdates,
        promotions: data.notificationPreferences?.promotions ?? prefsForm.promotions,
      };
      setSavedPrefs(nextPrefs);
      setPrefsForm(nextPrefs);
      showNotification('Notification preferences saved', 'success');
    } catch {
      showNotification('Network error while saving notification preferences', 'error');
    } finally {
      setSaving((s) => ({ ...s, notifications: false }));
    }
  };

  // ── Password Change handler (handles both standard & forced temporary pw) ─

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwForm.currentPassword || !pwForm.newPassword || !pwForm.confirmPassword) {
      showNotification('Please fill in all password fields', 'error');
      return;
    }
    if (pwForm.newPassword.length < MIN_PASSWORD_LENGTH) {
      showNotification(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 'error');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showNotification('New passwords do not match', 'error');
      return;
    }
    if (pwForm.newPassword === pwForm.currentPassword) {
      showNotification('Choose a password different from your current one', 'error');
      return;
    }

    setSaving((s) => ({ ...s, password: true }));
    try {
      const res = await fetch(`${API_URL}/users/me/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        showNotification('Your session has ended. Please sign in again.', 'error');
        logout();
        return;
      }
      if (!res.ok) {
        showNotification(data.message || 'Failed to change password', 'error');
        return;
      }
      if (data.user) login(toSessionUser(data.user));
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showNotification(
        forcedPasswordChange ? 'Your new password is set' : 'Password updated successfully',
        'success',
      );
      if (forcedPasswordChange) {
        router.replace(user?.role === 'admin' ? '/admin' : '/account');
      }
    } catch {
      showNotification('Network error while updating password', 'error');
    } finally {
      setSaving((s) => ({ ...s, password: false }));
    }
  };

  // ── Self-Service Account Deletion handler ───────────────────────────────

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim() !== 'DELETE') {
      showNotification('Type DELETE in capital letters to confirm', 'error');
      return;
    }
    if (!deletePassword) {
      showNotification('Enter your current password to confirm deletion', 'error');
      return;
    }

    setSaving((s) => ({ ...s, deleteAccount: true }));
    try {
      const res = await fetch(`${API_URL}/users/me`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmation: deleteConfirmText.trim(),
          currentPassword: deletePassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotification(data.message || 'Could not delete account', 'error');
        return;
      }
      setShowDeleteModal(false);
      showNotification('Your account has been permanently deleted', 'info');
      logout();
    } catch {
      showNotification('Network error while deleting account', 'error');
    } finally {
      setSaving((s) => ({ ...s, deleteAccount: false }));
    }
  };

  const inputClass =
    'w-full bg-brand-bg border border-brand-text/15 rounded-xl px-4 py-3 text-sm font-sans text-brand-text focus:outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/20 transition-colors disabled:opacity-50';
  const labelClass = 'block text-xs font-sans font-semibold uppercase tracking-wider text-brand-muted mb-1.5';

  // ── Focused forced temporary-password flow (merged from /account/change-password) ──
  if (isLoggedIn && forcedPasswordChange) {
    return (
      <div className="min-h-screen bg-brand-bg pb-20">
        <header className="sticky top-0 z-50 bg-brand-bg border-b border-brand-text/5">
          <div className="max-w-2xl mx-auto px-4 md:px-8 py-5 flex items-center gap-3">
            <h1 className="text-xl font-serif font-bold tracking-tight">Choose a New Password</h1>
          </div>
        </header>

        <div className="max-w-2xl mx-auto px-4 md:px-8 pt-8">
          <div className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 md:p-8 shadow-soft">
            <div className="flex items-start gap-4 mb-6">
              <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5 text-brand-accent" />
              </div>
              <div>
                <p className="font-sans font-medium text-sm">You signed in with a temporary password</p>
                <p className="text-brand-muted text-xs font-sans mt-1 leading-relaxed">
                  It was shared with you by message, so please replace it with one only you know before continuing.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="forced-current-password" className={labelClass}>
                  Temporary Password
                </label>
                <input
                  id="forced-current-password"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="forced-new-password" className={labelClass}>
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="forced-new-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-text"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="forced-confirm-password" className={labelClass}>
                  Confirm New Password
                </label>
                <input
                  id="forced-confirm-password"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={saving.password}
                className="btn-gold w-full py-3.5 min-h-[44px] text-sm disabled:opacity-50"
              >
                {saving.password ? 'Saving…' : 'Save New Password'}
              </button>
            </form>

            <p className="text-center mt-6 text-brand-muted font-sans text-xs">
              Not you, or want to do this later?{' '}
              <button
                type="button"
                onClick={logout}
                className="text-brand-accent font-medium hover:underline"
              >
                Sign out
              </button>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg pb-24">
      <header className="sticky top-0 z-40 bg-brand-bg/95 backdrop-blur-md border-b border-brand-text/5">
        <div className="max-w-2xl mx-auto px-4 md:px-8 py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleBackNavigation('/account')}
              aria-label="Back to account"
              className="p-1.5 -ml-1.5 rounded-lg text-brand-muted hover:text-brand-text transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-serif font-bold tracking-tight">Account Settings</h1>
          </div>
          {hasUnsavedChanges && (
            <span className="text-[11px] font-sans font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
              Unsaved changes
            </span>
          )}
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 md:px-8 py-6 space-y-6">
        {loadError && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-500/10 border border-rose-500/20 px-5 py-4 text-sm font-sans text-rose-600 dark:text-rose-400"
          >
            {loadError}
          </div>
        )}

        {/* Signed-out prompt */}
        {!authLoading && !isLoggedIn && (
          <section className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-brand-accent/10 text-brand-accent flex items-center justify-center mx-auto">
              <UserIcon className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-lg font-bold">Sign in to manage your account</h2>
            <p className="text-xs font-sans text-brand-muted max-w-sm mx-auto">
              Update your profile details, notification preferences, password, or delete your account once signed in.
            </p>
            <div className="pt-1">
              <Link
                href="/login?redirect=/account/settings"
                className="btn-gold inline-flex items-center justify-center px-8 py-3 text-sm"
              >
                Sign In
              </Link>
            </div>
          </section>
        )}

        {/* 1. Profile & Avatar */}
        {isLoggedIn && (
          <section
            id="profile"
            aria-labelledby="profile-heading"
            className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 space-y-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center shrink-0">
                  <UserIcon className="w-5 h-5 text-brand-accent" />
                </div>
                <div>
                  <h2 id="profile-heading" className="font-serif text-lg font-bold tracking-tight">
                    Profile
                  </h2>
                  <p className="text-xs font-sans text-brand-muted">
                    Your name, phone number, email, and profile picture.
                  </p>
                </div>
              </div>
              {isProfileDirty && (
                <span className="shrink-0 text-[11px] font-sans font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Unsaved
                </span>
              )}
            </div>

            {/* Avatar controls */}
            <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-brand-text/5">
              <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-brand-accent/30 bg-brand-accent/10 flex items-center justify-center shrink-0">
                {saving.avatar ? (
                  <Loader2 className="w-5 h-5 animate-spin text-brand-accent" />
                ) : avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={profileForm.name || 'Profile photo'} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl font-serif font-bold text-brand-accent">
                    {(profileForm.name || user?.name || '?').charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  id="settings-avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                  disabled={saving.avatar}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={saving.avatar}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-brand-bg border border-brand-text/15 hover:border-brand-accent text-xs font-sans font-semibold transition-colors disabled:opacity-50"
                >
                  <Camera className="w-4 h-4 text-brand-accent" />
                  {avatarUrl ? 'Change Photo' : 'Upload Photo'}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleAvatarRemove}
                    disabled={saving.avatar}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-sans font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>

            {loadingProfile ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs font-sans text-brand-muted">
                <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
                Loading profile…
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="settings-name" className={labelClass}>
                      Full Name
                    </label>
                    <input
                      id="settings-name"
                      type="text"
                      autoComplete="name"
                      maxLength={100}
                      value={profileForm.name}
                      onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-phone" className={labelClass}>
                      Phone Number
                    </label>
                    <input
                      id="settings-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={30}
                      placeholder="024 123 4567"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="settings-email" className={labelClass}>
                      Email Address
                    </label>
                    <input
                      id="settings-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      maxLength={254}
                      value={profileForm.email}
                      onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  {emailChanged && (
                    <div className="sm:col-span-2">
                      <label htmlFor="settings-email-password" className={labelClass}>
                        Current Password <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="settings-email-password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Required to confirm your new email"
                        value={emailPassword}
                        onChange={(e) => setEmailPassword(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={saving.profile || !isProfileDirty}
                    className="btn-gold inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving.profile ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" /> Save Profile
                      </>
                    )}
                  </button>
                  {isProfileDirty && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileForm(savedProfile);
                        setEmailPassword('');
                      }}
                      disabled={saving.profile}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-sans font-semibold text-brand-muted hover:text-brand-text transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>
        )}

        {/* 2. Notification Preferences */}
        {isLoggedIn && (
          <section
            id="notifications"
            aria-labelledby="notifications-heading"
            className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 text-brand-accent" />
                </div>
                <div>
                  <h2 id="notifications-heading" className="font-serif text-lg font-bold tracking-tight">
                    Notifications
                  </h2>
                  <p className="text-xs font-sans text-brand-muted">
                    Choose which in-app notifications you receive in your account.
                  </p>
                </div>
              </div>
              {isPrefsDirty && (
                <span className="shrink-0 text-[11px] font-sans font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Unsaved
                </span>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-brand-bg/70 border border-brand-text/5 px-4 py-3.5">
                <div>
                  <p id="pref-order-updates-label" className="font-sans font-medium text-sm">
                    Order Updates
                  </p>
                  <p className="text-brand-muted text-xs font-sans mt-0.5">
                    Payment confirmations, shipping &amp; delivery status changes, and refunds.
                  </p>
                </div>
                <AccessibleSwitch
                  id="pref-order-updates"
                  checked={prefsForm.orderUpdates}
                  onChange={(checked) => setPrefsForm((p) => ({ ...p, orderUpdates: checked }))}
                  labelledBy="pref-order-updates-label"
                  disabled={loadingProfile}
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-brand-bg/70 border border-brand-text/5 px-4 py-3.5">
                <div>
                  <p id="pref-promotions-label" className="font-sans font-medium text-sm">
                    Store Announcements &amp; Offers
                  </p>
                  <p className="text-brand-muted text-xs font-sans mt-0.5">
                    Restock alerts, special drops, and messages from the store.
                  </p>
                </div>
                <AccessibleSwitch
                  id="pref-promotions"
                  checked={prefsForm.promotions}
                  onChange={(checked) => setPrefsForm((p) => ({ ...p, promotions: checked }))}
                  labelledBy="pref-promotions-label"
                  disabled={loadingProfile}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSaveNotifications}
                disabled={saving.notifications || !isPrefsDirty}
                className="btn-gold inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving.notifications ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" /> Save Preferences
                  </>
                )}
              </button>
              {isPrefsDirty && (
                <button
                  type="button"
                  onClick={() => setPrefsForm(savedPrefs)}
                  disabled={saving.notifications}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-sans font-semibold text-brand-muted hover:text-brand-text transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>
          </section>
        )}

        {/* 3. Appearance (Dark Mode) */}
        <section
          id="appearance"
          aria-labelledby="appearance-heading"
          className="bg-brand-panel rounded-2xl border border-brand-text/5 px-6 py-5 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center shrink-0">
              {resolvedTheme === 'dark' ? (
                <Moon className="w-5 h-5 text-brand-accent" />
              ) : (
                <Sun className="w-5 h-5 text-brand-accent" />
              )}
            </div>
            <div>
              <h2 id="appearance-heading" className="font-sans font-medium text-sm">
                Dark Mode
              </h2>
              <p className="text-brand-muted text-xs font-sans">
                Switch between light and dark appearance
              </p>
            </div>
          </div>
          <ThemeToggle />
        </section>

        {/* 4. Change Password (merged with /account/change-password) */}
        {isLoggedIn && (
          <section
            id="password"
            aria-labelledby="password-heading"
            className="bg-brand-panel rounded-2xl border border-brand-text/5 p-6 space-y-5 scroll-mt-24"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-brand-accent/10 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-brand-accent" />
              </div>
              <div>
                <h2 id="password-heading" className="font-serif text-lg font-bold tracking-tight">
                  Password &amp; Security
                </h2>
                <p className="text-xs font-sans text-brand-muted">
                  Changing your password signs out your other devices automatically.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="settings-current-password" className={labelClass}>
                  Current Password
                </label>
                <input
                  id="settings-current-password"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="settings-new-password" className={labelClass}>
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="settings-new-password"
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={MIN_PASSWORD_LENGTH}
                      placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`}
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-text"
                      aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    >
                      {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="settings-confirm-password" className={labelClass}>
                    Confirm New Password
                  </label>
                  <input
                    id="settings-confirm-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    placeholder="Re-enter new password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving.password || !isPasswordDirty}
                className="btn-gold inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving.password ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Updating…
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" /> Update Password
                  </>
                )}
              </button>
            </form>
          </section>
        )}

        {/* 5. Danger Zone: Self-Service Account Deletion */}
        {isLoggedIn && !isAdmin && (
          <section
            id="delete-account"
            aria-labelledby="delete-account-heading"
            className="bg-brand-panel rounded-2xl border border-rose-500/20 p-6 space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-500" />
              </div>
              <div>
                <h2 id="delete-account-heading" className="font-serif text-lg font-bold tracking-tight text-rose-600 dark:text-rose-400">
                  Delete Account
                </h2>
                <p className="text-xs font-sans text-brand-muted mt-1 leading-relaxed">
                  Permanently deletes your account, saved addresses, cart, wishlist, notifications, reviews, and profile photo. Past order records are kept for accounting and legal requirements as described in our{' '}
                  <Link href="/privacy" className="text-brand-accent hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText('');
                setDeletePassword('');
                setShowDeleteModal(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500 hover:text-white text-rose-600 dark:text-rose-400 text-xs font-sans font-semibold uppercase tracking-wider transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete My Account
            </button>
          </section>
        )}
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div className="bg-brand-panel border border-brand-text/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-modal-title" className="font-serif text-lg font-bold">
                  Permanently delete your account?
                </h3>
                <p className="text-xs font-sans text-brand-muted mt-1 leading-relaxed">
                  This action cannot be undone. Your account and personal data will be erased immediately and you will be signed out.
                </p>
              </div>
            </div>

            <form onSubmit={handleDeleteAccount} className="space-y-4">
              <div>
                <label htmlFor="delete-confirm-text" className={labelClass}>
                  Type <span className="font-mono text-rose-500">DELETE</span> to confirm
                </label>
                <input
                  id="delete-confirm-text"
                  type="text"
                  autoComplete="off"
                  placeholder="DELETE"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="delete-confirm-password" className={labelClass}>
                  Current Password
                </label>
                <input
                  id="delete-confirm-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={saving.deleteAccount}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-brand-text/15 text-xs font-sans font-semibold uppercase tracking-wider hover:bg-brand-text/5 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    saving.deleteAccount ||
                    deleteConfirmText.trim() !== 'DELETE' ||
                    !deletePassword
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-sans font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving.deleteAccount ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Deleting…
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" /> Permanently Delete
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unsaved Changes Leave Confirmation Modal */}
      {pendingLeaveHref && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div className="bg-brand-panel border border-brand-text/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="leave-modal-title" className="font-serif text-lg font-bold">
                  Unsaved changes
                </h3>
                <p className="text-xs font-sans text-brand-muted mt-1">
                  You have unsaved changes on this page. Leaving now will discard them.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingLeaveHref(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-brand-text/15 text-xs font-sans font-semibold uppercase tracking-wider hover:bg-brand-text/5 transition-colors"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  const dest = pendingLeaveHref;
                  setPendingLeaveHref(null);
                  router.push(dest);
                }}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-sans font-semibold uppercase tracking-wider transition-colors"
              >
                Discard &amp; Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
