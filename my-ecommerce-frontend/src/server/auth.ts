import jwt from 'jsonwebtoken';
import { HttpError } from './http';
import { User, type IUser } from './models';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatar: string;
}

const jwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return secret;
};

export const generateToken = (user: Pick<IUser, '_id' | 'name' | 'email' | 'role' | 'avatar'>) =>
  jwt.sign(
    { id: String(user._id), name: user.name, email: user.email, role: user.role, avatar: user.avatar },
    jwtSecret(),
    { expiresIn: '30d' },
  );

const getBearerToken = (req: Request) => {
  const header = req.headers.get('authorization');
  if (header && header.startsWith('Bearer ')) return header.split(' ')[1];
  return null;
};

// Verifies the JWT, then loads the user from the database so that disabling an
// account or changing its role takes effect immediately instead of when the
// token expires. Returns the request user, or null if the token is not usable.
const resolveUser = async (token: string): Promise<AuthUser | null> => {
  const decoded = jwt.verify(token, jwtSecret());
  if (!decoded || typeof decoded !== 'object' || !decoded.id) return null;

  const user = await User.findById(decoded.id).select('name email role avatar isActive').lean();
  if (!user || !user.isActive) return null;

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role, // always the current role from the DB, never the token's copy
    avatar: user.avatar,
  };
};

// Requires a valid token for an active account (401 otherwise).
export async function requireUser(req: Request): Promise<AuthUser> {
  const token = getBearerToken(req);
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

// Requires an admin (401 without a valid token, 403 for non-admins).
export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await requireUser(req);
  if (user.role !== 'admin') throw new HttpError(403, 'Not authorized as admin');
  return user;
}

// For routes that allow guests but need user info if logged in. An invalid
// token, or one for a disabled account, is treated as a guest.
export async function optionalUser(req: Request): Promise<AuthUser | null> {
  const token = getBearerToken(req);
  if (!token) return null;
  try {
    return await resolveUser(token);
  } catch (error) {
    console.log('Optional Token Error:', error instanceof Error ? error.message : error);
    return null;
  }
}
