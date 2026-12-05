import { handler, fail } from '@/src/server/http';
import { getBearerToken, resolveUser, sessionResponse } from '@/src/server/auth';
import { User } from '@/src/server/models';

// POST /api/users/session — swap a login token from before cookie sessions
// (sent as "Authorization: Bearer <token>") for an httpOnly session cookie, so
// customers who were already logged in stay logged in. Returns the account.
export const POST = handler(async (req) => {
  const token = getBearerToken(req);
  if (!token) return fail(401, 'Not authorized, no token');

  let userId: string | null = null;
  try {
    userId = (await resolveUser(token))?.id ?? null;
  } catch {
    // expired or invalid
  }
  if (!userId) return fail(401, 'Not authorized, token failed');

  const user = await User.findById(userId);
  if (!user) return fail(401, 'Not authorized, account unavailable');
  return sessionResponse(user);
});
