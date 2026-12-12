import { handler, json, fail, readJson } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser } from '@/src/server/auth';
import { Subscriber } from '@/src/server/models';
import { isDeliverableEmail, sendNewsletterWelcomeEmail } from '@/src/server/email';

const newsletterLimiter = rateLimit({
  name: 'newsletter-subscribe',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many subscription attempts. Please try again in a few minutes.',
});

// POST /api/newsletter — subscribe an email to the VIP newsletter list
export const POST = handler(async (req) => {
  const limited = await newsletterLimiter(req);
  if (limited) return limited;

  const body = await readJson(req);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const source =
    typeof body.source === 'string' && body.source.trim()
      ? body.source.trim().slice(0, 40)
      : 'footer';

  if (!email || email.length > 254 || !isDeliverableEmail(email)) {
    return fail(400, 'Please enter a valid email address');
  }

  const user = await optionalUser(req);
  const existing = await Subscriber.findOne({ email });

  if (existing) {
    if (existing.isActive) {
      return json({
        subscribed: true,
        alreadySubscribed: true,
        message: "You're already on the VIP list!",
      });
    }
    existing.isActive = true;
    existing.source = source;
    if (user && !existing.user) existing.user = user.id as unknown as typeof existing.user;
    await existing.save();
    return json({
      subscribed: true,
      alreadySubscribed: false,
      message: 'Welcome back to the VIP list!',
    });
  }

  try {
    await Subscriber.create({
      email,
      source,
      user: user?.id ?? null,
      isActive: true,
    });
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return json({
        subscribed: true,
        alreadySubscribed: true,
        message: "You're already on the VIP list!",
      });
    }
    throw error;
  }

  // Non-fatal branded welcome email
  await sendNewsletterWelcomeEmail({ to: email });

  return json(
    {
      subscribed: true,
      alreadySubscribed: false,
      message: "Welcome to the VIP list! Watch your inbox for drops & exclusive offers.",
    },
    201,
  );
});
