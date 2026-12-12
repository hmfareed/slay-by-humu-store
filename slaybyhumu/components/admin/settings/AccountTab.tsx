'use client';

import { Loader2, Shield } from 'lucide-react';
import { SaveButton, inputClass, labelClass } from './shared';
import type { useAdminAccountForm } from './useAdminAccountForm';

/** Admin Account tab panel: profile (name / email) and password change. */
export default function AccountTab({ account }: { account: ReturnType<typeof useAdminAccountForm> }) {
  const {
    savedProfile,
    profileForm,
    setProfileForm,
    emailConfirmPassword,
    setEmailConfirmPassword,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    emailChanged,
    savingProfile,
    savingPassword,
    handleSaveProfile,
    handleChangePassword,
  } = account;

  return (
    <section
      id="settings-panel-account"
      role="tabpanel"
      aria-labelledby="settings-tab-account"
      className="p-5 sm:p-6 md:p-8 space-y-8"
    >
      {/* Profile subsection */}
      <div className="space-y-5">
        <div>
          <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
            Admin Profile
          </h2>
          <p className="text-xs text-zinc-500">
            Update your name or sign-in email. Changing your email requires your current password.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="admin-name" className={labelClass}>
              Full Name
            </label>
            <input
              id="admin-name"
              type="text"
              autoComplete="name"
              maxLength={100}
              value={profileForm.name}
              onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="admin-email" className={labelClass}>
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={profileForm.email}
              onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
              className={inputClass}
            />
          </div>
          {emailChanged && (
            <div className="md:col-span-2">
              <label htmlFor="email-confirm-password" className={labelClass}>
                Current Password <span className="text-rose-500">*</span>
              </label>
              <input
                id="email-confirm-password"
                type="password"
                autoComplete="current-password"
                value={emailConfirmPassword}
                onChange={(e) => setEmailConfirmPassword(e.target.value)}
                placeholder="Enter your current password to confirm email change"
                className={inputClass}
              />
            </div>
          )}
        </div>

        <SaveButton
          onClick={handleSaveProfile}
          disabled={savingProfile || (profileForm.name === savedProfile.name && !emailChanged)}
          saving={savingProfile}
          label="Save Profile"
        />
      </div>

      <hr className="border-zinc-100 dark:border-zinc-800/60" />

      {/* Password subsection */}
      <div className="space-y-5">
        <div>
          <h3 className="font-serif text-lg font-bold text-zinc-900 dark:text-white mb-1">
            Change Password
          </h3>
          <p className="text-xs text-zinc-500">
            Must be at least 8 characters. Updating your password signs out your other devices.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label htmlFor="current-password" className={labelClass}>
              Current Password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="new-password" className={labelClass}>
              New Password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className={labelClass}>
              Confirm New Password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleChangePassword}
          disabled={savingPassword || (!currentPassword && !newPassword && !confirmPassword)}
          className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-xl font-semibold text-xs uppercase tracking-wider hover:border-[#C5A059] hover:text-[#C5A059] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {savingPassword ? (
            <>
              <Loader2 size={15} className="animate-spin" /> Updating…
            </>
          ) : (
            <>
              <Shield size={15} /> Update Password
            </>
          )}
        </button>
      </div>
    </section>
  );
}
