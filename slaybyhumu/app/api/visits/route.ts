import { handler, json, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser } from '@/src/server/auth';
import { isVisitId, recordActivity, recordPageView } from '@/src/server/visits';

// Plenty for someone browsing quickly, low enough to stop floods
const visitLimiter = rateLimit({ name: 'visit', windowMs: 15 * 60 * 1000, max: 150, message: 'Too many requests' });

// POST /api/visits — a page a visitor opened, or { ping: true } while they're
// still on one (public). Always answers 202 so tracking never surfaces to the
// customer. Admins' own visits aren't counted.
export const POST = handler(async (req) => {
  const limited = await visitLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  if (!isVisitId(body.sessionId)) return json({ received: false }, 202);

  if (body.ping === true) {
    await recordActivity(body.sessionId);
    return json({ received: true }, 202);
  }
  if (!isVisitId(body.visitorId)) return json({ received: false }, 202);

  let user = null;
  try {
    user = await optionalUser(req);
  } catch {
    // a cross-site request: count it as a guest
  }
  if (user?.role === 'admin') return json({ received: false }, 202);

  const recorded = await recordPageView(req.headers, {
    sessionId: body.sessionId,
    visitorId: body.visitorId,
    path: body.path,
    referrer: body.referrer,
    utmSource: body.utmSource,
    model: body.model,
    userId: user?.id,
  });
  return json({ received: recorded }, 202);
});
