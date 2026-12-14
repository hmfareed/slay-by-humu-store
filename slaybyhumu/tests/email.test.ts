import bcrypt from 'bcryptjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Order, Product, StoreSettings, User } from '@/src/server/models';
import {
  escapeHtml,
  isDeliverableEmail,
  sendEmail,
  sendOrderStatusEmail,
} from '@/src/server/email';
import { markOrderPaid, markOrderRefunded, placeholderPayerEmail } from '@/src/server/paystack';
import { PUT as updateOrderStatus } from '@/app/api/orders/[id]/status/route';
import { POST as forgotPassword } from '@/app/api/users/forgot-password/route';
import { POST as resetPassword } from '@/app/api/users/reset-password/route';
import { POST as loginUser } from '@/app/api/users/login/route';
import { GET as getMe } from '@/app/api/users/me/route';
import { POST as registerUser } from '@/app/api/users/register/route';
import { PUT as changePassword } from '@/app/api/users/me/password/route';
import { POST as adminResetPassword } from '@/app/api/users/[id]/password-reset/route';
import { call, createUser } from './helpers';

type CapturedResendCall = {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  reply_to?: string;
};

describe('Resend transactional emails & self-service password reset', () => {
  const sentEmails: CapturedResendCall[] = [];
  const originalFetch = global.fetch;

  beforeEach(() => {
    sentEmails.length = 0;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Slay by Humu <orders@slaybyhumu.store>';
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === 'https://api.resend.com/emails') {
        const body = JSON.parse(String(init?.body ?? '{}')) as CapturedResendCall;
        sentEmails.push(body);
        return new Response(JSON.stringify({ id: `email_${sentEmails.length}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('validates deliverable emails and blocks placeholder addresses', () => {
    expect(isDeliverableEmail('ama@example.com')).toBe(true);
    expect(isDeliverableEmail('not-an-email')).toBe(false);
    expect(isDeliverableEmail('')).toBe(false);
    expect(isDeliverableEmail("ama@example.com\r\nBcc:evil@example.com")).toBe(false);
    expect(isDeliverableEmail(placeholderPayerEmail('SBH-12345678'))).toBe(false);
  });

  it('escapes HTML characters safely', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  });

  it('skips cleanly when RESEND_API_KEY is unset and handles Resend API errors without throwing', async () => {
    delete process.env.RESEND_API_KEY;
    const skipped = await sendEmail({ to: 'ama@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' });
    expect(skipped).toMatchObject({ sent: false, skipped: true });
    expect(sentEmails).toHaveLength(0);

    process.env.RESEND_API_KEY = 're_test_key';
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ message: 'Domain not verified' }), { status: 403 })) as typeof fetch;
    const failed = await sendEmail({ to: 'ama@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' });
    expect(failed).toEqual({ sent: false, error: 'Domain not verified' });
  });

  it('sends order confirmation receipt once on markOrderPaid (guest with email + admin alert) and skips phone-only guests', async () => {
    await StoreSettings.deleteMany({});
    await StoreSettings.create({
      storeName: 'Slay by Humu',
      contactEmail: 'owner@slaybyhumu.store',
      notifications: { newOrder: true, statusUpdate: true },
    });

    const product = await Product.create({
      name: '24" Bone Straight <HD>',
      description: 'Raw hair',
      price: 1200,
      category: 'straight',
      stock: 5,
    });

    const guestOrder = await Order.create({
      isGuest: true,
      orderNumber: 'SBH-GUEST001',
      contact: { name: 'Abena', email: 'abena@example.com', phone: '0241234567' },
      guest: { name: 'Abena', email: 'abena@example.com', phone: '0241234567' },
      items: [{ product: product._id, quantity: 1, price: 1200 }],
      subtotal: 1200,
      deliveryFee: 50,
      totalAmount: 1250,
      processingFee: 24.86,
      chargedAmount: 1274.86,
      shippingAddress: { address: 'East Legon', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
      stockTracked: true,
    });

    const first = await markOrderPaid(guestOrder, { amount: 127486, currency: 'GHS' });
    const second = await markOrderPaid(guestOrder, { amount: 127486, currency: 'GHS' });
    expect(first).toBe('paid');
    expect(second).toBe('already-paid');

    // Exactly 1 customer receipt + 1 store owner alert (never duplicated on second call)
    expect(sentEmails).toHaveLength(2);
    const receipt = sentEmails.find((e) => e.to.includes('abena@example.com'))!;
    expect(receipt).toBeDefined();
    expect(receipt.subject).toContain('SBH-GUEST001');
    expect(receipt.html).toContain('24&quot; Bone Straight &lt;HD&gt;');
    expect(receipt.html).toContain('/track-order?order=SBH-GUEST001');
    expect(receipt.reply_to).toBe('owner@slaybyhumu.store');

    const adminAlert = sentEmails.find((e) => e.to.includes('owner@slaybyhumu.store'))!;
    expect(adminAlert).toBeDefined();
    expect(adminAlert.subject).toContain('SBH-GUEST001');

    // Phone-only guest gets no customer email
    sentEmails.length = 0;
    const phoneOnlyOrder = await Order.create({
      isGuest: true,
      orderNumber: 'SBH-PHONE002',
      contact: { name: 'Kojo', phone: '0249999999' },
      guest: { name: 'Kojo', phone: '0249999999' },
      items: [{ product: product._id, quantity: 1, price: 1200 }],
      totalAmount: 1200,
      chargedAmount: 1223.87,
      shippingAddress: { address: 'Madina', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
      stockTracked: true,
    });

    expect(await markOrderPaid(phoneOnlyOrder, { amount: 122387, currency: 'GHS' })).toBe('paid');
    expect(sentEmails.map((e) => e.to)).toEqual([['owner@slaybyhumu.store']]);
  });

  it('sends order status emails to guests & customers, respects preferences, and sends refund emails once', async () => {
    await StoreSettings.deleteMany({});
    await StoreSettings.create({
      storeName: 'Slay by Humu',
      notifications: { newOrder: true, statusUpdate: true },
    });

    const admin = await createUser({ role: 'admin', name: 'Admin' });
    const customer = await createUser({ role: 'user', name: 'Efua' });
    const product = await Product.create({
      name: 'Body Wave Wig',
      description: 'Raw wavy hair',
      price: 900,
      category: 'wavy',
      stock: 4,
    });

    const order = await Order.create({
      user: customer.user._id,
      isGuest: false,
      orderNumber: 'SBH-STAT0001',
      contact: { name: 'Efua', email: customer.user.email, phone: '0240000001' },
      items: [{ product: product._id, quantity: 1, price: 900 }],
      totalAmount: 900,
      status: 'processing',
      paymentStatus: 'paid',
      shippingAddress: { address: 'Osu', city: 'Accra', region: 'Greater Accra', country: 'Ghana' },
    });

    const res = await call(updateOrderStatus, 'PUT', `/api/orders/${order._id}/status`, {
      token: admin.token,
      params: { id: order._id.toString() },
      body: { status: 'shipped' },
    });
    expect(res.status).toBe(200);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual([customer.user.email]);
    expect(sentEmails[0].subject).toContain('Order Shipped');
    expect(sentEmails[0].html).not.toContain('#reviews');

    // Delivered email for a paid order includes direct per-item #reviews invite links
    sentEmails.length = 0;
    const delivered = await sendOrderStatusEmail(order._id, 'delivered');
    expect(delivered).toMatchObject({ sent: true });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].html).toContain(`/products/${product._id}#reviews`);
    expect(sentEmails[0].text).toContain(`/products/${product._id}#reviews`);

    // Picked-up email for a paid order also includes direct review invite links
    sentEmails.length = 0;
    const pickedUp = await sendOrderStatusEmail(order._id, 'picked_up');
    expect(pickedUp).toMatchObject({ sent: true });
    expect(sentEmails[0].html).toContain(`/products/${product._id}#reviews`);

    // Customer opts out of order update notifications
    sentEmails.length = 0;
    await User.findByIdAndUpdate(customer.user._id, { 'notificationPreferences.orderUpdates': false });
    const skipped = await sendOrderStatusEmail(order._id, 'delivered');
    expect(skipped).toMatchObject({ sent: false, skipped: true });
    expect(sentEmails).toHaveLength(0);

    // Refund email sends once even if webhook repeats
    expect(await markOrderRefunded(order._id.toString())).toBe(true);
    expect(await markOrderRefunded(order._id.toString())).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].subject).toContain('Refund Processed');
  });

  it('sends a welcome email on sign-up', async () => {
    const res = await call(registerUser, 'POST', '/api/users/register', {
      body: { name: 'Akosua', email: 'akosua@example.com', password: 'WelcomePass123' },
    });
    expect(res.status).toBe(201);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual(['akosua@example.com']);
    expect(sentEmails[0].subject).toContain('Welcome');
    expect(sentEmails[0].html).toContain('/products');
  });

  it('sends a password-changed alert for self-service, settings and admin resets, never with the password', async () => {
    const admin = await createUser({ role: 'admin', name: 'Admin' });
    const customer = await createUser({ role: 'user', name: 'Yaw' });
    await User.findByIdAndUpdate(customer.user._id, { password: await bcrypt.hash('CurrentPass123', 10) });

    // Change from account settings
    const changeRes = await call(changePassword, 'PUT', '/api/users/me/password', {
      token: customer.token,
      body: { currentPassword: 'CurrentPass123', newPassword: 'BrandNewPass789' },
    });
    expect(changeRes.status).toBe(200);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual([customer.user.email]);
    expect(sentEmails[0].subject).toContain('password was changed');
    expect(sentEmails[0].text).toContain('account settings');
    expect(sentEmails[0].text).not.toContain('BrandNewPass789');

    // Admin sets a temporary password: the customer is alerted, the password is not emailed
    sentEmails.length = 0;
    const adminRes = await call(adminResetPassword, 'POST', `/api/users/${customer.user._id}/password-reset`, {
      token: admin.token,
      params: { id: customer.user._id.toString() },
    });
    expect(adminRes.status).toBe(200);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual([customer.user.email]);
    expect(sentEmails[0].text).toContain('temporary password');
    expect(sentEmails[0].text).not.toContain(adminRes.data.temporaryPassword);
    expect(sentEmails[0].html).not.toContain(adminRes.data.temporaryPassword);
  });

  it('completes self-service forgot-password -> reset-password flow and revokes prior sessions', async () => {
    const oldPassword = 'OldPassword123';
    const user = await User.create({
      name: 'Nana',
      email: 'nana@example.com',
      password: await bcrypt.hash(oldPassword, 10),
      role: 'user',
      isActive: true,
    });

    // Sign in before reset to capture an existing session token
    const loginBefore = await call(loginUser, 'POST', '/api/users/login', {
      body: { email: user.email, password: oldPassword },
    });
    expect(loginBefore.status).toBe(200);
    const oldToken = loginBefore.data.token as string;

    // Unknown email returns the same generic 200 without sending any email
    const unknownRes = await call(forgotPassword, 'POST', '/api/users/forgot-password', {
      body: { email: 'nobody@example.com' },
    });
    expect(unknownRes.status).toBe(200);
    expect(sentEmails).toHaveLength(0);

    // Known email sends reset link and stores only the hash
    const forgotRes = await call(forgotPassword, 'POST', '/api/users/forgot-password', {
      body: { email: 'NANA@EXAMPLE.COM' },
    });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.data.message).toBe(unknownRes.data.message);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toEqual(['nana@example.com']);

    const tokenMatch = sentEmails[0].text.match(/\/reset-password\?token=([a-f0-9]{64})/i);
    expect(tokenMatch).not.toBeNull();
    const rawToken = tokenMatch![1];

    const stored = await User.findById(user._id).select('+passwordResetTokenHash +passwordResetExpiresAt');
    expect(stored?.passwordResetTokenHash).toBeTruthy();
    expect(stored?.passwordResetTokenHash).not.toBe(rawToken);

    // Wait >1s so passwordChangedAt is strictly newer than old JWT iat (in seconds)
    await new Promise((r) => setTimeout(r, 1100));

    // Consume reset token
    const newPassword = 'NewSecurePassword456';
    const resetRes = await call(resetPassword, 'POST', '/api/users/reset-password', {
      body: { token: rawToken, newPassword },
    });
    expect(resetRes.status).toBe(200);
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[1].subject).toContain('password was changed');

    // Reusing the same token is rejected
    const reuseRes = await call(resetPassword, 'POST', '/api/users/reset-password', {
      body: { token: rawToken, newPassword: 'AnotherPassword789' },
    });
    expect(reuseRes.status).toBe(400);

    // Old session token is now revoked
    const meWithOldToken = await call(getMe, 'GET', '/api/users/me', { token: oldToken });
    expect(meWithOldToken.status).toBe(401);

    // New password works for login
    const loginAfter = await call(loginUser, 'POST', '/api/users/login', {
      body: { email: user.email, password: newPassword },
    });
    expect(loginAfter.status).toBe(200);
  });
});
