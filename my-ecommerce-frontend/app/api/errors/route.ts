import { handler, json, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { recordError } from '@/src/server/errorLog';

// Generous enough for a customer on a broken page, low enough to stop floods
const reportLimiter = rateLimit({ name: 'error-report', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many error reports' });

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : undefined);

// POST /api/errors — an error from a customer's browser (public). Always
// answers 202 so a failing report never surfaces to the customer.
export const POST = handler(async (req) => {
  const limited = await reportLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const message = text(body.message, 500);
  if (message) {
    await recordError({
      source: 'client',
      name: text(body.name, 100),
      message,
      stack: text(body.stack, 4000),
      path: text(body.path, 300),
    });
  }
  return json({ received: true }, 202);
});
