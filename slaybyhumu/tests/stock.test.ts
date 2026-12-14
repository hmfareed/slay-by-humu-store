import crypto from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Notification, Order, Product } from '@/src/server/models';
import * as cart from '@/app/api/cart/route';
import * as orders from '@/app/api/orders/route';
import * as orderStatus from '@/app/api/orders/[id]/status/route';
import * as orderCancel from '@/app/api/orders/[id]/cancel/route';
import * as verify from '@/app/api/payments/verify/[reference]/route';
import * as webhook from '@/app/api/payments/webhook/route';

const ship = { address: '1 Main St', city: 'Accra', region: 'Greater Accra', country: 'Ghana', postalCode: '00233', phoneNumber: '0241234567' };
const guest = { name: 'Guest', email: 'guest@example.com', phone: '0241234567' };

afterEach(() => {
  vi.unstubAllGlobals();
});

const makeProduct = async (stock: number, name = 'Wig') =>
  (await Product.create({ name, description: 'x', price: 100, category: 'Wigs', stock }))._id.toString();

const stockOf = async (id: string) => (await Product.findById(id))!.stock;

const placeOrder = (items: { product: string; quantity: number }[]) =>
  call(orders.POST, 'POST', '/api/orders', { body: { shippingAddress: ship, items, guest } });

const placeOrderId = async (items: { product: string; quantity: number }[]) => {
  const res = await placeOrder(items);
  expect(res.status).toBe(201);
  return res.data.order._id as string;
};

// Paystack confirms the payment through the verify call...
const payViaVerify = (orderId: string) => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: true, data: { status: 'success', amount: 1_000_000, currency: 'GHS', metadata: { orderId } } })));
  return call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
};

// ...and through its webhook, often at the same moment
const payViaWebhook = (orderId: string) => {
  const rawBody = JSON.stringify({ event: 'charge.success', data: { amount: 1_000_000, currency: 'GHS', metadata: { orderId } } });
  const signature = crypto.createHmac('sha512', 'sk_test_dummy').update(rawBody).digest('hex');
  return call(webhook.POST, 'POST', '/api/payments/webhook', { rawBody, headers: { 'x-paystack-signature': signature } });
};

describe('checking stock at checkout', () => {
  it('refuses more than is left, and treats no stock as sold out', async () => {
    const twoLeft = await makeProduct(2);
    const none = await makeProduct(0, 'Empty');

    const tooMany = await placeOrder([{ product: twoLeft, quantity: 3 }]);
    expect(tooMany.status).toBe(400);
    expect(tooMany.data.message).toBe('Only 2 of Wig left. Please lower the quantity.');

    const empty = await placeOrder([{ product: none, quantity: 1 }]);
    expect(empty.status).toBe(400);
    expect(empty.data.message).toContain('sold out');

    // Duplicate lines count together
    const split = await placeOrder([
      { product: twoLeft, quantity: 2 },
      { product: twoLeft, quantity: 1 },
    ]);
    expect(split.status).toBe(400);

    expect((await placeOrder([{ product: twoLeft, quantity: 2 }])).status).toBe(201);
  });

  it('will not add an out-of-stock product to the cart', async () => {
    const { token } = await createUser();
    const none = await makeProduct(0);
    const res = await call(cart.POST, 'POST', '/api/cart', { token, body: { productId: none, quantity: 1 } });
    expect(res.status).toBe(400);
    expect(res.data.message).toContain('sold out');
  });

  it('does not take stock until the order is paid', async () => {
    const product = await makeProduct(5);
    await placeOrderId([{ product, quantity: 2 }]);
    expect(await stockOf(product)).toBe(5);
  });
});

describe('taking stock when an order is paid', () => {
  it('takes each line once, however many times the payment is confirmed', async () => {
    const a = await makeProduct(5, 'A');
    const b = await makeProduct(5, 'B');
    const orderId = await placeOrderId([
      { product: a, quantity: 2 },
      { product: b, quantity: 1 },
    ]);

    expect((await payViaVerify(orderId)).status).toBe(200);
    expect(await stockOf(a)).toBe(3);
    expect(await stockOf(b)).toBe(4);

    await payViaWebhook(orderId);
    await payViaVerify(orderId);
    expect(await stockOf(a)).toBe(3);
    expect(await stockOf(b)).toBe(4);

    const saved = await Order.findById(orderId);
    expect(saved!.items.every((i) => i.stockDeducted)).toBe(true);
    expect(saved!.stockShortfall).toBe(false);
  });

  it('takes stock once when the webhook and verify call arrive together', async () => {
    const product = await makeProduct(10);
    const orderId = await placeOrderId([{ product, quantity: 3 }]);

    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: true, data: { status: 'success', amount: 1_000_000, currency: 'GHS', metadata: { orderId } } })));
    await Promise.all([
      call(verify.GET, 'GET', 'x', { params: { reference: 'r' } }),
      call(verify.GET, 'GET', 'x', { params: { reference: 'r' } }),
      payViaWebhook(orderId),
      payViaWebhook(orderId),
    ]);

    expect(await stockOf(product)).toBe(7);
  });

  it('flags a paid order whose items sold out before payment, and tells the admins', async () => {
    const admin = await createUser({ role: 'admin' });
    const lastOne = await makeProduct(1, 'Last One');
    const plenty = await makeProduct(5, 'Plenty');

    // Both customers check out while one is still left
    const first = await placeOrderId([{ product: lastOne, quantity: 1 }]);
    const second = await placeOrderId([
      { product: lastOne, quantity: 1 },
      { product: plenty, quantity: 1 },
    ]);

    await payViaVerify(first);
    const late = await payViaVerify(second);

    // The money was taken, so the payment still counts
    expect(late.status).toBe(200);
    expect(late.data.order.paymentStatus).toBe('paid');

    expect(await stockOf(lastOne)).toBe(0); // never negative
    expect(await stockOf(plenty)).toBe(4);
    const saved = await Order.findById(second);
    expect(saved!.stockShortfall).toBe(true);
    expect(saved!.items.map((i) => i.stockDeducted)).toEqual([false, true]);

    const alerts = await Notification.find({ user: admin.id, title: /short on stock/i });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain(saved!.orderNumber);

    // Cancelling the short order returns what it took and clears the flag
    await call(orderCancel.PUT, 'PUT', 'x', { token: admin.token, params: { id: second } });
    expect(await stockOf(plenty)).toBe(5);
    expect(await stockOf(lastOne)).toBe(0);
    expect((await Order.findById(second))!.stockShortfall).toBe(false);
  });
});

describe('returning stock', () => {
  it('returns stock when a paid order is cancelled, and takes it again if reopened', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await makeProduct(5);
    const orderId = await placeOrderId([{ product, quantity: 2 }]);
    await payViaVerify(orderId);
    expect(await stockOf(product)).toBe(3);

    const cancelled = await call(orderCancel.PUT, 'PUT', 'x', { token: admin.token, params: { id: orderId } });
    expect(cancelled.status).toBe(200);
    expect(cancelled.data.items[0].stockDeducted).toBe(false);
    expect(await stockOf(product)).toBe(5);

    // Cancelling again through the status route returns nothing more
    const setStatus = (status: string) =>
      call(orderStatus.PUT, 'PUT', 'x', { token: admin.token, body: { status }, params: { id: orderId } });
    await setStatus('cancelled');
    expect(await stockOf(product)).toBe(5);

    await setStatus('processing');
    expect(await stockOf(product)).toBe(3);

    await setStatus('shipped');
    expect(await stockOf(product)).toBe(3);
  });

  it('leaves stock alone when an unpaid order is cancelled', async () => {
    const product = await makeProduct(5);
    const owner = await createUser();
    await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: product, quantity: 2 } });
    const orderId = (await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } })).data.order._id;

    expect((await call(orderCancel.PUT, 'PUT', 'x', { token: owner.token, params: { id: orderId } })).status).toBe(200);
    expect(await stockOf(product)).toBe(5);
  });

  it('never touches stock for orders placed before stock tracking', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await makeProduct(5);
    const old = await Order.create({
      items: [{ product, quantity: 2, price: 100 }],
      totalAmount: 200,
      shippingAddress: ship,
      guest,
    });
    const id = old._id.toString();

    await payViaVerify(id);
    expect(await stockOf(product)).toBe(5);
    await call(orderCancel.PUT, 'PUT', 'x', { token: admin.token, params: { id } });
    expect(await stockOf(product)).toBe(5);
  });
});
