import { Types } from 'mongoose';
import { handler, isObjectId, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { rateLimit } from '@/src/server/rateLimit';
import { Order, Product, Review, User } from '@/src/server/models';

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_SEARCH_LENGTH = 100;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;
const RELATED_LOOKUP_LIMIT = 25;

const searchLimiter = rateLimit({
  name: 'admin-search',
  windowMs: 60_000,
  max: 120,
  message: 'Too many search requests. Please wait a moment and try again.',
});

type PopulatedOrderUser = { _id?: Types.ObjectId; name?: string; email?: string; phone?: string } | null;
type PopulatedReviewUser = { _id?: Types.ObjectId; name?: string; email?: string } | null;
type PopulatedReviewProduct = { _id?: Types.ObjectId; name?: string; images?: string[] } | null;

// GET /api/admin/search?q=<query>&limit=5 — quick search across products, orders, customers, and reviews (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);

  const limited = await searchLimiter(req);
  if (limited) return limited;

  const params = req.nextUrl.searchParams;
  const q = (params.get('q') ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
  const parsedLimit = parseInt(params.get('limit') ?? '', 10);
  const limit = Number.isInteger(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

  if (!q) {
    return json({
      query: '',
      products: [],
      orders: [],
      customers: [],
      reviews: [],
    });
  }

  const escaped = escapeRegex(q);
  const cleanedId = q.replace(/^#/, '').trim();
  const escapedId = cleanedId ? escapeRegex(cleanedId) : '';
  const lookupLimit = Math.max(limit, RELATED_LOOKUP_LIMIT);

  const productOr: Record<string, unknown>[] = [
    { name: { $regex: escaped, $options: 'i' } },
    { category: { $regex: escaped, $options: 'i' } },
    { description: { $regex: escaped, $options: 'i' } },
    { badge: { $regex: escaped, $options: 'i' } },
    { texture: { $regex: escaped, $options: 'i' } },
    { lace: { $regex: escaped, $options: 'i' } },
  ];
  if (cleanedId && isObjectId(cleanedId)) {
    productOr.push({ _id: new Types.ObjectId(cleanedId) });
  }

  const userOr: Record<string, unknown>[] = [
    { name: { $regex: escaped, $options: 'i' } },
    { email: { $regex: escaped, $options: 'i' } },
    { phone: { $regex: escaped, $options: 'i' } },
  ];
  if (cleanedId && isObjectId(cleanedId)) {
    userOr.push({ _id: new Types.ObjectId(cleanedId) });
  }

  const [matchedProducts, matchedUsers] = await Promise.all([
    Product.find({ $or: productOr })
      .select('name category price salePrice stock isSoldOut images')
      .sort({ createdAt: -1 })
      .limit(lookupLimit)
      .lean(),
    User.find({ $or: userOr })
      .select('name email phone role isActive avatar createdAt')
      .sort({ createdAt: -1 })
      .limit(lookupLimit)
      .lean(),
  ]);

  const matchedProductIds = matchedProducts.map((p) => p._id);
  const matchedUserIds = matchedUsers.map((u) => u._id);

  const orderOr: Record<string, unknown>[] = [
    { 'contact.name': { $regex: escaped, $options: 'i' } },
    { 'contact.email': { $regex: escaped, $options: 'i' } },
    { 'contact.phone': { $regex: escaped, $options: 'i' } },
    { 'guest.name': { $regex: escaped, $options: 'i' } },
    { 'guest.email': { $regex: escaped, $options: 'i' } },
    { 'guest.phone': { $regex: escaped, $options: 'i' } },
    { 'shippingAddress.address': { $regex: escaped, $options: 'i' } },
    { 'shippingAddress.city': { $regex: escaped, $options: 'i' } },
    { status: { $regex: escaped, $options: 'i' } },
    { paymentStatus: { $regex: escaped, $options: 'i' } },
  ];
  if (escapedId) {
    orderOr.push(
      { orderNumber: { $regex: escapedId, $options: 'i' } },
      { paystackReference: { $regex: escapedId, $options: 'i' } },
    );
  }
  if (cleanedId && isObjectId(cleanedId)) {
    orderOr.push({ _id: new Types.ObjectId(cleanedId) });
  } else if (/^[a-f\d]{4,24}$/i.test(cleanedId)) {
    // Allow matching the 8-character short order ID prefix shown on the dashboard
    orderOr.push({
      $expr: {
        $regexMatch: {
          input: { $toString: '$_id' },
          regex: `^${cleanedId}`,
          options: 'i',
        },
      },
    });
  }
  if (matchedUserIds.length > 0) {
    orderOr.push({ user: { $in: matchedUserIds } });
  }

  const reviewOr: Record<string, unknown>[] = [
    { comment: { $regex: escaped, $options: 'i' } },
  ];
  if (matchedUserIds.length > 0) {
    reviewOr.push({ user: { $in: matchedUserIds } });
  }
  if (matchedProductIds.length > 0) {
    reviewOr.push({ product: { $in: matchedProductIds } });
  }

  const [matchedOrders, matchedReviews] = await Promise.all([
    Order.find({ $or: orderOr })
      .select('orderNumber status paymentStatus totalAmount createdAt isGuest user contact guest items')
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    Review.find({ $or: reviewOr })
      .select('rating comment createdAt user product')
      .populate('user', 'name email')
      .populate('product', 'name images')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
  ]);

  return json({
    query: q,
    products: matchedProducts.slice(0, limit).map((product) => ({
      _id: String(product._id),
      name: product.name,
      category: product.category,
      price: product.price,
      salePrice: product.salePrice ?? null,
      stock: product.stock,
      isSoldOut: Boolean(product.isSoldOut),
      image: product.images?.[0] ?? null,
    })),
    orders: matchedOrders.map((order) => {
      const populatedUser = (order.user && typeof order.user === 'object' ? order.user : null) as PopulatedOrderUser;
      return {
        _id: String(order._id),
        orderNumber: order.orderNumber ?? null,
        status: order.status,
        paymentStatus: order.paymentStatus,
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
        isGuest: Boolean(order.isGuest),
        customerName: order.contact?.name || populatedUser?.name || order.guest?.name || 'Guest Checkout',
        customerEmail: order.contact?.email || populatedUser?.email || order.guest?.email || null,
        itemCount: Array.isArray(order.items)
          ? order.items.reduce((sum, item) => sum + (item.quantity || 0), 0)
          : 0,
      };
    }),
    customers: matchedUsers.slice(0, limit).map((user) => ({
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      isActive: Boolean(user.isActive),
      avatar: user.avatar || '',
      createdAt: user.createdAt,
    })),
    reviews: matchedReviews.map((review) => {
      const populatedUser = (review.user && typeof review.user === 'object' ? review.user : null) as PopulatedReviewUser;
      const populatedProduct = (review.product && typeof review.product === 'object' ? review.product : null) as PopulatedReviewProduct;
      return {
        _id: String(review._id),
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
        userName: populatedUser?.name || 'Deleted User',
        userEmail: populatedUser?.email || null,
        productId: populatedProduct?._id ? String(populatedProduct._id) : null,
        productName: populatedProduct?.name || 'Deleted Product',
      };
    }),
  });
});
