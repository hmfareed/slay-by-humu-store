'use client';

import { useState, useMemo, useCallback } from 'react';
import { API_URL } from '@/src/lib/api';
import { useAuth } from '@/src/context/AuthContext';
import { useNotification } from '@/src/context/NotificationContext';
import { EMAIL_REGEX } from '@/src/lib/checkout';
import type { AdminProfileState } from './types';

/** Admin Account tab state: profile form, email-change confirmation and password change. */
export function useAdminAccountForm() {
  const { refreshUser } = useAuth();
  const { showNotification } = useNotification();

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [savedProfile, setSavedProfile] = useState<AdminProfileState>({ name: '', email: '' });

  // Admin account & password state
  const [profileForm, setProfileForm] = useState<AdminProfileState>({ name: '', email: '' });
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const applyServerProfile = useCallback((nextProfile: AdminProfileState) => {
    setSavedProfile(nextProfile);
    setProfileForm(nextProfile);
  }, []);

  const emailChanged =
    profileForm.email.trim().toLowerCase() !== savedProfile.email.trim().toLowerCase();

  const isAccountDirty = useMemo(
    () =>
      profileForm.name !== savedProfile.name ||
      emailChanged ||
      emailConfirmPassword.length > 0 ||
      currentPassword.length > 0 ||
      newPassword.length > 0 ||
      confirmPassword.length > 0,
    [profileForm.name, savedProfile.name, emailChanged, emailConfirmPassword, currentPassword, newPassword, confirmPassword],
  );

  const discardAccountChanges = () => {
    setProfileForm(savedProfile);
    setEmailConfirmPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleSaveProfile = async () => {
    const trimmedName = profileForm.name.trim();
    const trimmedEmail = profileForm.email.trim().toLowerCase();

    if (!trimmedName) {
      showNotification('Full name is required', 'error');
      return;
    }
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      showNotification('Please provide a valid email address', 'error');
      return;
    }
    if (emailChanged && !emailConfirmPassword) {
      showNotification('Enter your current password to confirm the email change', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch(`${API_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          ...(emailChanged ? { currentPassword: emailConfirmPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to update admin profile', 'error');
        return;
      }
      const nextProfile = { name: data.name || trimmedName, email: data.email || trimmedEmail };
      setSavedProfile(nextProfile);
      setProfileForm(nextProfile);
      setEmailConfirmPassword('');
      await refreshUser();
      showNotification('Admin profile updated', 'success');
    } catch {
      showNotification('Network error while updating profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showNotification('Fill in your current, new, and confirmation password', 'error');
      return;
    }
    if (newPassword.length < 8) {
      showNotification('New password must be at least 8 characters', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotification('New password and confirmation do not match', 'error');
      return;
    }
    if (newPassword === currentPassword) {
      showNotification('Choose a new password different from your current one', 'error');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch(`${API_URL}/users/me/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.message || 'Failed to update password', 'error');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showNotification('Password updated successfully', 'success');
    } catch {
      showNotification('Network error while updating password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return {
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
    isAccountDirty,
    applyServerProfile,
    discardAccountChanges,
    handleSaveProfile,
    handleChangePassword,
  };
}
