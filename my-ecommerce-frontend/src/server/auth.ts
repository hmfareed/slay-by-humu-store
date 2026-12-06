import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import { HttpError } from './http';
import { User, type IUser } from './models';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatar: string;
}

// The login session lives in an httpOnly cookie, so page scripts (and anything
// injected into them) can never read the token.
export const SESSION_COOKIE = 'sbh_session';
const SESSION_DAYS = 30;

const jwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return secret;
};

export const generateToken = (user: Pick<IUser, '_id'>) =>
  jwt.sign({ id: String(user._id) }, jwtSecret(), { expiresIn: `${SESSION_DAYS}d` });

// The account fields the frontend shows; never the password or the token.
export const publicUser = (user: Pick<IUser, '_id' | 'name' | 'email' | 'role' | 'avatar' | 'mustChangePassword'>) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  mustChangePassword: !!user.mustChangePassword,
});

// Starts (or renews) the user's login session on a response.
export function setSession(res: NextResponse, user: Pick<IUser, '_id'>) {
  res.cookies.set(SESSION_COOKIE, generateToken(user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}

// A JSON response with the account that also starts the user's login session.
export function sessionResponse(
  user: Pick<IUser, '_id' | 'name' | 'email' | 'role' | 'avatar' | 'mustChangePassword'>,
  status = 200,
) {
  return setSession(NextResponse.json(publicUser(user), { status }), user);
}

// Whether a token was issued before the account's password last changed.
// Token times are whole seconds, so a session issued in the same second as the
// change (the fresh one the change hands out) still counts.
export const issuedBeforePasswordChange = (issuedAt: unknown, passwordChangedAt: Date | undefined) =>
  !!passwordChangedAt &&
  (typeof issuedAt !== 'number' || issuedAt < Math.floor(passwordChangedAt.getTime() / 1000));

export function clearSession(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}

const getCookie = (req: Request, name: string) => {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
};

export const getBearerToken = (req: Request) => {
  const header = req.headers.get('authorization');
  if (header && header.startsWith('Bearer ')) return header.slice('Bearer '.length).trim() || null;
  return null;
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Browsers attach the session cookie automatically, so a request that changes
// data with only the cookie must come from this site (CSRF protection). The
// SameSite=Lax cookie already isn't sent on cross-site POSTs; this also blocks
// requests from other subdomains and older browsers.
const assertSameOrigin = (req: Request) => {
  if (SAFE_METHODS.has(req.method)) return;
  const origin = req.headers.get('origin');
  if (!origin) {
    // Every current browser sends Origin on POST/PUT/PATCH/DELETE; fall back to Fetch Metadata
    if (req.headers.get('sec-fetch-site') === 'same-origin') return;
    throw new HttpError(403, 'Cross-site request blocked');
  }
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || new URL(req.url).host;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Cross-site request blocked');
  }
  if (originHost !== host) throw new HttpError(403, 'Cross-site request blocked');
};

// The token for this request: the session cookie, or an Authorization header
// (used by API clients and tests). Cookie-authenticated writes must be same-origin.
const getToken = (req: Request) => {
  const cookie = getCookie(req, SESSION_COOKIE);
  if (cookie) {
    assertSameOrigin(req);
    return cookie;
  }
  return getBearerToken(req);
};

// Verifies the JWT, then loads the user from the database so that disabling an
// account or changing its role takes effect immediately instead of when the
// token expires. Returns the request user, or null if the token is not usable.
export const resolveUser = async (token: string): Promise<AuthUser | null> => {
  const decoded = jwt.verify(token, jwtSecret());
  if (!decoded || typeof decoded !== 'object' || !decoded.id) return null;

  const user = await User.findById(decoded.id).select('name email role avatar isActive passwordChangedAt').lean();
  if (!user || !user.isActive) return null;
  // Signed out by a password change since this session began
  if (issuedBeforePasswordChange(decoded.iat, user.passwordChangedAt)) return null;

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role, // always the current role from the DB, never the token's copy
    avatar: user.avatar,
  };
};

// Requires a valid session for an active account (401 otherwise).
export async function requireUser(req: Request): Promise<AuthUser> {
  const token = getToken(req);
  if (!token) throw new HttpError(401, 'Not authorized, no token');

  let user: AuthUser | null;
  try {
    user = await resolveUser(token);
  } catch (error) {
    console.log('Token Error:', error instanceof Error ? error.message : error);
    throw new HttpError(401, 'Not authorized, token failed');
  }
  if (!user) throw new HttpError(401, 'Not authorized, account unavailable');
  return user;
}

// Requires an admin (401 without a valid session, 403 for non-admins).
export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await requireUser(req);
  if (user.role !== 'admin') throw new HttpError(403, 'Not authorized as admin');
  return user;
}

// For routes that allow guests but need user info if logged in. An invalid
// token, or one for a disabled account, is treated as a guest.
export async function optionalUser(req: Request): Promise<AuthUser | null> {
  const token = getToken(req);
  if (!token) return null;
  try {
    return await resolveUser(token);
  } catch (error) {
    console.log('Optional Token Error:', error instanceof Error ? error.message : error);
    return null;
  }
}
