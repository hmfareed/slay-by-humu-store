import crypto from 'crypto';

// Shared rules for account routes.

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

// Case-insensitive match so accounts created before emails were lower-cased
// can still sign in and are still found by duplicate checks.
export const EMAIL_COLLATION = { locale: 'en', strength: 2 };

export const normalizeEmail = (email: unknown) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

export const passwordError = (password: unknown): string | null => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be at most ${MAX_PASSWORD_LENGTH} characters`;
  }
  return null;
};

// Lower-case letters and digits that can't be mistaken for each other
// (no 0/o, 1/l/i), so a password read out over the phone or typed from a
// WhatsApp message comes through right.
const TEMP_PASSWORD_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

// A temporary password like "k7mx-3qav-9pte": 12 random characters (about 59
// bits), grouped in fours to make it easy to copy by hand.
export const generateTemporaryPassword = () => {
  const chars = Array.from({ length: 12 }, () => TEMP_PASSWORD_ALPHABET[crypto.randomInt(TEMP_PASSWORD_ALPHABET.length)]);
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join('')).join('-');
};
