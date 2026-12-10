import crypto from 'crypto';

// Unambiguous alphabet (no 0/O, 1/I/L) for human-readable order numbers
const ORDER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const generateOrderNumber = () => {
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (const b of bytes) suffix += ORDER_ALPHABET[b % ORDER_ALPHABET.length];
  return `SBH-${suffix}`;
};

// Raw token is handed to the guest once; only its hash is persisted
export const generateAccessToken = () => crypto.randomBytes(32).toString('hex');

export const hashToken = (token: unknown) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

// Constant-time comparison of a presented raw token against a stored hash
export const tokenMatches = (rawToken: unknown, storedHash: string | undefined | null) => {
  if (!rawToken || !storedHash || typeof rawToken !== 'string') return false;
  const a = Buffer.from(hashToken(rawToken), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Shared with the checkout page
export { EMAIL_REGEX } from '@/src/lib/checkout';
