import { handler, json, fail, readJson, isObjectId } from '@/src/server/http';
import { rateLimit } from '@/src/server/rateLimit';
import { optionalUser } from '@/src/server/auth';
import { Product, RestockAlert } from '@/src/server/models';
import { isDeliverableEmail } from '@/src/server/email';
import { isProductAvailable } from '@/src/server/restock';

const notifyLimiter = rateLimit({
  name: 'restock-notify',
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many waitlist requests. Please try again in a few minutes.',
});

type Params = { id: string };

// POST /api/products/:id/notify — subscribe an email to be notified when a sold-out product is restocked
export const POST = handler<Params>(async (req, { id }) => {
  const limited = await notifyLimiter(req);
  if (limited) return limited;

  if (!isObjectId(id)) return fail(400, 'Invalid product');

  const body = await readJson(req);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !isDeliverableEmail(email)) {
    return fail(400, 'Please enter a valid email address');
  }

  const product = await Product.findById(id).select('name stock isSoldOut').lean();
  if (!product) return fail(404, 'Product not found');

  if (isProductAvailable(product)) {
    return fail(400, 'This piece is currently in stock and ready to order!');
  }

  const user = await optionalUser(req);

  const existing = await RestockAlert.findOne({
    product: id,
    email,
    notifiedAt: null,
  }).lean();

  if (existing) {
    return json({
      subscribed: true,
      alreadySubscribed: true,
      message: "You're already on the waitlist — we'll email you as soon as this piece is restocked.",
    });
  }

  await RestockAlert.create({
    product: id,
    email,
    user: user?.id ?? null,
    notifiedAt: null,
  });

  return json(
    {
      subscribed: true,
      alreadySubscribed: false,
      message: "You're on the waitlist! We'll email you the moment this piece is back in stock.",
    },
    201,
  );
});
