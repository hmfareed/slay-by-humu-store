// The login session itself is an httpOnly cookie that page scripts can't read.
// This module keeps a copy of the signed-in account's public profile (name,
// email, role, avatar) on the device, so the UI can show who is signed in
// straight away and the cart/wishlist stores know whether to sync with the
// server. It holds no secrets; the server re-checks the cookie on every request.

export type SessionUser = {
  _id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
  // Signed in with a temporary password from the store; must choose a new one
  mustChangePassword?: boolean;
};

const USER_KEY = 'sbh_user';
// Where logins were kept before cookie sessions; moved to a cookie on first load
const LEGACY_TOKEN_KEY = 'token';

const hasStorage = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

export function toSessionUser(data: Partial<SessionUser> & { _id?: unknown }): SessionUser {
  return {
    _id: String(data._id ?? ''),
    name: data.name ?? '',
    email: data.email ?? '',
    role: data.role || 'user',
    avatar: data.avatar,
    mustChangePassword: data.mustChangePassword === true,
  };
}

export function getCachedUser(): SessionUser | null {
  if (!hasStorage()) return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    return parsed && typeof parsed._id === 'string' && parsed._id ? toSessionUser(parsed) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: SessionUser | null) {
  if (!hasStorage()) return;
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

// Whether this device believes it is signed in (the server has the final say).
export const hasSession = () => getCachedUser() !== null;

export const hasLegacyToken = () => hasStorage() && !!localStorage.getItem(LEGACY_TOKEN_KEY);

// Returns the pre-cookie login token, if any, and removes it from the device.
export function takeLegacyToken(): string | null {
  if (!hasStorage()) return null;
  const token = localStorage.getItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  return token;
}
