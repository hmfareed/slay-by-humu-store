import crypto from 'crypto';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { call, createUser } from './helpers';
import { Address, Notification, Order, Product, User } from '@/src/server/models';
import * as me from '@/app/api/users/me/route';
import * as cart from '@/app/api/cart/route';
import * as orders from '@/app/api/orders/route';
import * as allOrders from '@/app/api/orders/all/route';
import * as orderById from '@/app/api/orders/[id]/route';
import * as orderStatus from '@/app/api/orders/[id]/status/route';
import * as orderCancel from '@/app/api/orders/[id]/cancel/route';
import * as orderFulfillment from '@/app/api/orders/[id]/fulfillment/route';
import * as orderRefund from '@/app/api/orders/[id]/refund/route';
import * as cancelStale from '@/app/api/admin/orders/cancel-stale/route';
import * as claim from '@/app/api/orders/claim/route';
import * as track from '@/app/api/orders/track/route';
import * as trackByToken from '@/app/api/orders/track/[token]/route';
import * as initialize from '@/app/api/payments/initialize/route';
import * as verify from '@/app/api/payments/verify/[reference]/route';
import * as webhook from '@/app/api/payments/webhook/route';

const ship = { address: '1 Main St', city: 'Accra', region: 'Greater Accra', country: 'Ghana', postalCode: '00233', phoneNumber: '0241234567' };
const guest = { name: 'Guest', email: 'Guest@Example.com', phone: '0241234567' };

let wig: string; // 500, on sale for 400
let bob: string; // 300
let soldOut: string;

beforeAll(async () => {
  wig = (await Product.create({ name: 'Wig', description: 'x', price: 500, salePrice: 400, category: 'Wigs', stock: 1000 }))._id.toString();
  bob = (await Product.create({ name: 'Bob', description: 'x', price: 300, category: 'Wigs', stock: 1000 }))._id.toString();
  soldOut = (await Product.create({ name: 'Gone', description: 'x', price: 1, category: 'Wigs', isSoldOut: true }))._id.toString();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const placeGuestOrder = (items: unknown, guestInfo: unknown = guest) =>
  call(orders.POST, 'POST', '/api/orders', { body: { shippingAddress: ship, items, guest: guestInfo } });

// Fakes Paystack's API: returns `data` for any call to api.paystack.co
const stubPaystack = (data: Record<string, unknown>, ok = true) => {
  const fetchMock = vi.fn(async () =>
    Response.json(ok ? { status: true, data } : { status: false, message: 'Paystack said no' }, { status: ok ? 200 : 400 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('placing orders', () => {
  it('prices a logged-in order from the database and server cart, then empties the cart', async () => {
    const { token } = await createUser();
    await call(cart.POST, 'POST', '/api/cart', { token, body: { productId: wig, quantity: 2 } });

    // Submitted items and prices are ignored when the server cart has items
    const res = await call(orders.POST, 'POST', '/api/orders', {
      token,
      body: { shippingAddress: ship, items: [{ product: bob, quantity: 1, price: 1 }] },
    });
    expect(res.status).toBe(201);
    expect(res.data.order.totalAmount).toBe(800); // 2 × sale price 400
    expect(res.data.order.orderNumber).toMatch(/^SBH-[2-9A-HJ-NP-Z]{8}$/);
    expect(res.data.guestToken).toBeUndefined();
    expect(res.data.order.accessTokenHash).toBeUndefined();

    const emptied = await call(cart.GET, 'GET', '/api/cart', { token });
    expect(emptied.data.items).toHaveLength(0);
  });

  it('places a guest order, merging duplicate lines', async () => {
    const res = await placeGuestOrder([
      { product: bob, quantity: 1 },
      { product: bob, quantity: 2 },
    ]);
    expect(res.status).toBe(201);
    expect(res.data.order.totalAmount).toBe(900);
    expect(res.data.order.items).toHaveLength(1);
    expect(res.data.order.guest.email).toBe('guest@example.com');
    expect(res.data.guestToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects incomplete guests, bad items and sold-out products', async () => {
    expect((await placeGuestOrder([{ product: bob, quantity: 1 }], { name: 'x', email: 'bad', phone: '1' })).status).toBe(400);
    expect((await placeGuestOrder([])).status).toBe(400);
    expect((await placeGuestOrder([{ product: 'nope', quantity: 1 }])).status).toBe(400);
    expect((await placeGuestOrder([{ product: bob, quantity: 51 }])).status).toBe(400);
    expect((await placeGuestOrder([{ product: '64b000000000000000000099', quantity: 1 }])).status).toBe(400);
    const gone = await placeGuestOrder([{ product: soldOut, quantity: 1 }]);
    expect(gone.status).toBe(400);
    expect(gone.data.message).toContain('sold out');
  });
});

describe('checkout details', () => {
  const placeAs = (token: string | undefined, body: Record<string, unknown>) =>
    call(orders.POST, 'POST', '/api/orders', { token, body: { items: [{ product: bob, quantity: 1 }], ...body } });

  const delivery = { address: '12 Oxford St, Osu', city: 'Accra', region: 'Greater Accra', deliveryInstructions: 'Call at the gate' };

  it('fills a signed-in customer’s blanks from their account and keeps a snapshot', async () => {
    const { id, token, user } = await createUser({ name: 'Ama Mensah' });
    await User.updateOne({ _id: id }, { phone: '0241112222' });

    const res = await placeAs(token, { shippingAddress: delivery });
    expect(res.status).toBe(201);
    expect(res.data.order.user).toBe(id);
    expect(res.data.order.contact).toEqual({ name: 'Ama Mensah', email: user.email, phone: '0241112222' });
    expect(res.data.order.shippingAddress).toMatchObject({
      ...delivery,
      country: 'Ghana',
      phoneNumber: '0241112222',
    });

    // Editing the profile afterwards leaves the order as it was placed
    expect((await call(me.PUT, 'PUT', '/api/users/me', { token, body: { name: 'Ama Owusu', phone: '0200000000' } })).status).toBe(200);
    const stored = await Order.findById(res.data.order._id).lean();
    expect(stored?.contact).toMatchObject({ name: 'Ama Mensah', phone: '0241112222' });
  });

  it('uses details edited at checkout over the account, without changing the account', async () => {
    const { id, token } = await createUser({ name: 'Ama Mensah' });
    const res = await placeAs(token, {
      contact: { name: 'Ama M.', email: 'ama.new@example.com', phone: '+233 24 999 8888' },
      shippingAddress: delivery,
    });
    expect(res.status).toBe(201);
    expect(res.data.order.contact).toEqual({ name: 'Ama M.', email: 'ama.new@example.com', phone: '+233 24 999 8888' });
    expect(res.data.profile).toBeUndefined();
    const account = await User.findById(id).lean();
    expect(account).toMatchObject({ name: 'Ama Mensah', phone: '' });
  });

  it('rejects missing or invalid details with field errors, for guests and accounts', async () => {
    const { token } = await createUser(); // no phone on the account
    const noPhone = await placeAs(token, { shippingAddress: delivery });
    expect(noPhone.status).toBe(400);
    expect(noPhone.data.errors).toEqual({ phone: expect.any(String) });

    const guestRes = await placeAs(undefined, {
      contact: { name: '', email: 'not-an-email', phone: '12' },
      shippingAddress: { address: '', city: 'Accra', region: 'Narnia' },
    });
    expect(guestRes.status).toBe(400);
    expect(Object.keys(guestRes.data.errors).sort()).toEqual(['address', 'email', 'name', 'phone', 'region']);
  });

  it('accepts a guest with only a phone number, who can pay and track by phone', async () => {
    const placed = await placeAs(undefined, {
      contact: { name: 'Kofi', phone: '024 555 6666' },
      shippingAddress: { ...delivery, region: 'greater accra region' },
    });
    expect(placed.status).toBe(201);
    expect(placed.data.order.isGuest).toBe(true);
    expect(placed.data.order.shippingAddress.region).toBe('Greater Accra');
    expect(placed.data.order.guest).toMatchObject({ name: 'Kofi', phone: '024 555 6666' });
    expect(placed.data.order.guest.email).toBeUndefined();
    expect(placed.data.guestToken).toMatch(/^[a-f0-9]{64}$/);

    const fetchMock = stubPaystack({ authorization_url: 'https://checkout.paystack.com/x', access_code: 'ac', reference: 'ref-p' });
    const pay = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId: placed.data.order._id, guestToken: placed.data.guestToken },
    });
    expect(pay.status).toBe(200);
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.email).toBe(`${placed.data.order.orderNumber.toLowerCase()}@slaybyhumu.vercel.app`);
    expect(sent.metadata.customerName).toBe('Kofi');

    const lookup = (contact: string) =>
      call(track.POST, 'POST', '/api/orders/track', { body: { orderNumber: placed.data.order.orderNumber, contact } });
    expect((await lookup('+233245556666')).status).toBe(200);
    expect((await lookup('0245556667')).status).toBe(404);
    expect((await lookup('kofi@example.com')).status).toBe(404);
  });

  it('pays with the email given at checkout for a signed-in customer', async () => {
    const { token } = await createUser();
    const placed = await placeAs(token, {
      contact: { name: 'Ama', email: 'receipts@example.com', phone: '0241234567' },
      shippingAddress: delivery,
    });
    const fetchMock = stubPaystack({ authorization_url: 'https://checkout.paystack.com/x', access_code: 'ac', reference: 'ref-u' });
    const pay = await call(initialize.POST, 'POST', '/api/payments/initialize', { token, body: { orderId: placed.data.order._id } });
    expect(pay.status).toBe(200);
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.email).toBe('receipts@example.com');
  });

  it('saves checkout details to the profile only when asked', async () => {
    const { id, token } = await createUser({ name: 'Ama' });
    const contact = { name: 'Ama Mensah', email: '', phone: '0241234567' };

    const first = await placeAs(token, { contact, shippingAddress: delivery, saveToProfile: true });
    expect(first.data.profile).toEqual({ saved: true });
    expect(await User.findById(id).lean()).toMatchObject({ name: 'Ama Mensah', phone: '0241234567' });
    const [created] = await Address.find({ user: id }).lean();
    expect(created).toMatchObject({ street: '12 Oxford St, Osu', city: 'Accra', region: 'Greater Accra', isDefault: true });

    // Editing the address it started from updates that address in place
    const moved = { ...delivery, address: '4 Ring Rd', city: 'Kumasi', region: 'Ashanti' };
    await placeAs(token, { contact, shippingAddress: moved, saveToProfile: true, addressId: String(created._id) });
    const after = await Address.find({ user: id }).lean();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ street: '4 Ring Rd', city: 'Kumasi', region: 'Ashanti' });

    // Without the option, nothing on the account changes
    await placeAs(token, { contact: { ...contact, name: 'Someone Else' }, shippingAddress: delivery });
    expect((await User.findById(id).lean())?.name).toBe('Ama Mensah');
  });

  it('does not take an email that belongs to another account, or save another user’s address', async () => {
    const other = await createUser();
    const { id, token, user } = await createUser();
    const otherAddress = await Address.create({ user: other.id, name: 'O', phone: '0240000000', region: 'Volta', city: 'Ho', street: 'x' });

    const res = await placeAs(token, {
      contact: { name: 'Me', email: other.user.email, phone: '0241234567' },
      shippingAddress: delivery,
      saveToProfile: true,
      addressId: String(otherAddress._id),
    });
    expect(res.status).toBe(201);
    expect(res.data.profile.saved).toBe(true);
    expect(res.data.profile.message).toMatch(/another account/);
    expect((await User.findById(id).lean())?.email).toBe(user.email);
    expect(await Address.findById(otherAddress._id).lean()).toMatchObject({ street: 'x', city: 'Ho' });
    expect(await Address.countDocuments({ user: id })).toBe(1);
  });

  it('ignores the profile option for guests', async () => {
    const res = await placeAs(undefined, { contact: guest, shippingAddress: delivery, saveToProfile: true });
    expect(res.status).toBe(201);
    expect(res.data.profile).toBeUndefined();
  });
});

describe('guest tracking and claiming', () => {
  it('tracks by token or by order number + email, then lets an account claim it once', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const { guestToken } = placed.data;
    const { orderNumber } = placed.data.order;

    const byToken = await call(trackByToken.GET, 'GET', 'x', { params: { token: guestToken } });
    expect(byToken.status).toBe(200);
    expect(byToken.data).toMatchObject({ orderNumber, isClaimed: false });
    expect(byToken.data.items[0].product.name).toBe('Bob');
    expect(byToken.data.guest).toEqual({ name: 'Guest' }); // no email or phone

    const lookup = (email: string) =>
      call(track.POST, 'POST', '/api/orders/track', { body: { orderNumber: orderNumber.toLowerCase(), email } });
    expect((await lookup('guest@example.com')).status).toBe(200);
    expect((await lookup('someone@example.com')).status).toBe(404);
    expect((await call(trackByToken.GET, 'GET', 'x', { params: { token: 'f'.repeat(64) } })).status).toBe(404);

    const { token } = await createUser();
    expect((await call(claim.POST, 'POST', '/api/orders/claim', { token, body: { token: guestToken } })).status).toBe(200);
    expect((await call(claim.POST, 'POST', '/api/orders/claim', { token, body: { token: guestToken } })).status).toBe(404);
  });

  it('lets signed-in customers track orders by order number + email/phone and surfaces fulfillment without adminNotes', async () => {
    const owner = await createUser({ name: 'Akosua' });
    await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: bob, quantity: 1 } });
    const placed = await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } });
    const { _id, orderNumber } = placed.data.order;

    await Order.updateOne(
      { _id },
      {
        fulfillment: { courierName: 'Bolt Rider', courierPhone: '0241112222', trackingNumber: 'BOLT-88' },
        adminNotes: 'Secret staff note',
      },
    );

    const foundByEmail = await call(track.POST, 'POST', '/api/orders/track', {
      body: { orderNumber, contact: owner.user.email },
    });
    expect(foundByEmail.status).toBe(200);
    expect(foundByEmail.data.fulfillment).toEqual({
      courierName: 'Bolt Rider',
      courierPhone: '0241112222',
      trackingNumber: 'BOLT-88',
    });
    expect(foundByEmail.data.adminNotes).toBeUndefined();

    const foundByPhone = await call(track.POST, 'POST', '/api/orders/track', {
      body: { orderNumber, contact: '0241234567' },
    });
    expect(foundByPhone.status).toBe(200);

    const wrong = await call(track.POST, 'POST', '/api/orders/track', {
      body: { orderNumber, contact: 'wrong@example.com' },
    });
    expect(wrong.status).toBe(404);
  });
});

describe('viewing and managing orders', () => {
  it('only the owner or an admin can view an order', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const admin = await createUser({ role: 'admin' });
    await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: bob, quantity: 1 } });
    const id = (await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } })).data.order._id;

    const view = (token: string) => call(orderById.GET, 'GET', 'x', { token, params: { id } });
    expect((await view(owner.token)).status).toBe(200);
    expect((await view(stranger.token)).status).toBe(403);
    expect((await view(admin.token)).status).toBe(200);
    expect((await call(orders.GET, 'GET', '/api/orders', { token: owner.token })).data).toHaveLength(1);
  });

  it('lets customers cancel only unpaid pending/processing orders', async () => {
    const owner = await createUser();
    const admin = await createUser({ role: 'admin' });
    const place = async () => {
      await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: bob, quantity: 1 } });
      return (await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } })).data.order._id;
    };
    const cancel = (token: string, id: string) => call(orderCancel.PUT, 'PUT', 'x', { token, params: { id } });

    const unpaid = await place();
    expect((await cancel(owner.token, unpaid)).data.status).toBe('cancelled');

    const paid = await place();
    await Order.updateOne({ _id: paid }, { paymentStatus: 'paid' });
    expect((await cancel(owner.token, paid)).status).toBe(400);
    expect((await cancel(admin.token, paid)).status).toBe(200);

    // Cancelling notifies the registered customer in-app
    const cancelNotifications = await Notification.find({ user: owner.id, title: 'Order Cancelled' });
    expect(cancelNotifications.length).toBeGreaterThanOrEqual(2);

    const shipped = await place();
    await Order.updateOne({ _id: shipped }, { status: 'shipped' });
    expect((await cancel(admin.token, shipped)).status).toBe(400);
  });

  it('admins filter, update status (including picked_up), and cannot delete paid orders or purge all', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const id = placed.data.order._id;

    expect('DELETE' in allOrders).toBe(false);
    expect((await call(allOrders.GET, 'GET', '/api/orders/all', { token: customer.token })).status).toBe(403);
    const filtered = await call(allOrders.GET, 'GET', '/api/orders/all?status=pending&paymentStatus=unpaid', { token: admin.token });
    expect(filtered.data.map((o: { _id: string }) => o._id)).toContain(id);

    const status = (body: unknown) => call(orderStatus.PUT, 'PUT', 'x', { token: admin.token, body, params: { id } });
    expect((await status({})).status).toBe(400);
    expect((await status({ status: 'teleported' })).status).toBe(400);
    expect((await status({ status: 'Shipped' })).data.order.status).toBe('shipped');
    expect((await status({ status: 'picked_up' })).data.order.status).toBe('picked_up');

    // Paid or refunded orders cannot be permanently deleted
    await Order.updateOne({ _id: id }, { paymentStatus: 'paid' });
    expect((await call(orderById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } })).status).toBe(400);
    await Order.updateOne({ _id: id }, { paymentStatus: 'refunded' });
    expect((await call(orderById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } })).status).toBe(400);

    // Unpaid orders can still be cleaned up via API
    await Order.updateOne({ _id: id }, { paymentStatus: 'unpaid' });
    expect((await call(orderById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } })).status).toBe(200);
    expect((await call(orderById.DELETE, 'DELETE', 'x', { token: admin.token, params: { id } })).status).toBe(404);
  });

  it('admins save courier/tracking and private notes without leaking notes to customers', async () => {
    const admin = await createUser({ role: 'admin' });
    const owner = await createUser();
    await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: bob, quantity: 1 } });
    const id = (await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } })).data.order._id;

    // Non-admins cannot update fulfillment or notes
    expect(
      (await call(orderFulfillment.PATCH, 'PATCH', 'x', { token: owner.token, params: { id }, body: { courierName: 'Bolt' } })).status,
    ).toBe(403);

    const saved = await call(orderFulfillment.PATCH, 'PATCH', 'x', {
      token: admin.token,
      params: { id },
      body: {
        courierName: 'Bolt Rider',
        courierPhone: '0241112222',
        trackingNumber: 'TRK-99',
        adminNotes: 'Private staff note',
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.data.order.fulfillment).toMatchObject({
      courierName: 'Bolt Rider',
      courierPhone: '0241112222',
      trackingNumber: 'TRK-99',
    });
    expect(saved.data.order.adminNotes).toBe('Private staff note');

    // Customer cannot see adminNotes on their own order
    const ownerView = await call(orderById.GET, 'GET', 'x', { token: owner.token, params: { id } });
    expect(ownerView.status).toBe(200);
    expect(ownerView.data.adminNotes).toBeUndefined();

    // Admin sees adminNotes on both single order and ledger
    const adminView = await call(orderById.GET, 'GET', 'x', { token: admin.token, params: { id } });
    expect(adminView.data.adminNotes).toBe('Private staff note');
  });

  it('admins can refund paid orders via Paystack and reject unpaid or already-refunded orders', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const id = placed.data.order._id;

    // Non-admin rejected; unpaid rejected
    expect((await call(orderRefund.POST, 'POST', 'x', { token: customer.token, params: { id } })).status).toBe(403);
    expect((await call(orderRefund.POST, 'POST', 'x', { token: admin.token, params: { id } })).status).toBe(400);

    // Paid order with Paystack ref triggers Paystack /refund, marks refunded, and cancels processing order
    await Order.updateOne({ _id: id }, { paymentStatus: 'paid', status: 'processing', paystackReference: 'ref-refund-1' });
    const fetchMock = stubPaystack({ status: 'processed' });
    const refunded = await call(orderRefund.POST, 'POST', 'x', {
      token: admin.token,
      params: { id },
      body: { reason: 'Sold out before dispatch' },
    });
    expect(refunded.status).toBe(200);
    expect(refunded.data.viaPaystack).toBe(true);
    expect(refunded.data.order).toMatchObject({ paymentStatus: 'refunded', status: 'cancelled' });
    expect(refunded.data.order.adminNotes).toContain('Sold out before dispatch');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.paystack.co/refund');
    expect(JSON.parse(String(init.body))).toMatchObject({
      transaction: 'ref-refund-1',
      merchant_note: 'Sold out before dispatch',
    });

    // Second refund attempt is rejected
    expect((await call(orderRefund.POST, 'POST', 'x', { token: admin.token, params: { id } })).status).toBe(400);
  });

  it('cancels only stale unpaid pending orders and leaves recent or paid orders untouched', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const staleUnpaid = (await placeGuestOrder([{ product: bob, quantity: 1 }])).data.order._id;
    const recentUnpaid = (await placeGuestOrder([{ product: bob, quantity: 1 }])).data.order._id;
    const stalePaid = (await placeGuestOrder([{ product: bob, quantity: 1 }])).data.order._id;

    const threeDaysAgo = new Date(Date.now() - 72 * 60 * 60 * 1000);
    await Order.collection.updateOne({ _id: (await Order.findById(staleUnpaid))!._id }, { $set: { createdAt: threeDaysAgo } });
    await Order.collection.updateOne(
      { _id: (await Order.findById(stalePaid))!._id },
      { $set: { createdAt: threeDaysAgo, paymentStatus: 'paid' } },
    );

    expect((await call(cancelStale.POST, 'POST', '/api/admin/orders/cancel-stale', { token: customer.token })).status).toBe(403);
    expect((await call(cancelStale.POST, 'POST', '/api/admin/orders/cancel-stale', { token: admin.token, body: { olderThanHours: 0 } })).status).toBe(400);

    const res = await call(cancelStale.POST, 'POST', '/api/admin/orders/cancel-stale', {
      token: admin.token,
      body: { olderThanHours: 48 },
    });
    expect(res.status).toBe(200);
    expect(res.data.cancelledCount).toBeGreaterThanOrEqual(1);

    expect((await Order.findById(staleUnpaid))?.status).toBe('cancelled');
    expect((await Order.findById(recentUnpaid))?.status).toBe('pending');
    expect((await Order.findById(stalePaid))?.status).toBe('pending');
  });
});

describe('payments', () => {
  it('initializes a Paystack payment with the 1.95% fee passed on', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]); // 300
    const orderId = placed.data.order._id;
    const fetchMock = stubPaystack({ authorization_url: 'https://checkout.paystack.com/x', access_code: 'ac', reference: 'ref-1' });

    const wrongToken = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId, guestToken: 'f'.repeat(64) },
    });
    expect(wrongToken.status).toBe(403);

    const res = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId, guestToken: placed.data.guestToken },
    });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ reference: 'ref-1', chargedAmount: 305.97, processingFee: 5.97 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.paystack.co/transaction/initialize');
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ email: 'guest@example.com', amount: 30597, currency: 'GHS' });
    expect(sent.callback_url).toBe('http://localhost:3000/checkout/success');

    const saved = await Order.findById(orderId);
    expect(saved).toMatchObject({ paystackReference: 'ref-1', chargedAmount: 305.97 });
  });

  it('reports Paystack failures as a 500', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    stubPaystack({}, false);
    const res = await call(initialize.POST, 'POST', '/api/payments/initialize', {
      body: { orderId: placed.data.order._id, guestToken: placed.data.guestToken },
    });
    expect(res.status).toBe(500);
    expect(res.data.error).toBe('Paystack said no');
  });

  it('verifies a payment once, refusing underpayment', async () => {
    const owner = await createUser();
    await call(cart.POST, 'POST', '/api/cart', { token: owner.token, body: { productId: bob, quantity: 1 } });
    const orderId = (await call(orders.POST, 'POST', '/api/orders', { token: owner.token, body: { shippingAddress: ship } })).data.order._id;
    await Order.updateOne({ _id: orderId }, { chargedAmount: 305.97 });

    stubPaystack({ status: 'success', amount: 30000, currency: 'GHS', metadata: { orderId } });
    const under = await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
    expect(under.status).toBe(400);

    stubPaystack({ status: 'success', amount: 30597, currency: 'GHS', metadata: { orderId } });
    const ok = await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
    expect(ok.status).toBe(200);
    expect(ok.data.order).toMatchObject({ paymentStatus: 'paid', status: 'processing' });

    const again = await call(initialize.POST, 'POST', '/api/payments/initialize', { token: owner.token, body: { orderId } });
    expect(again.status).toBe(400);

    // Refunded orders cannot be initialized for payment either
    await Order.updateOne({ _id: orderId }, { paymentStatus: 'refunded' });
    const refundedInit = await call(initialize.POST, 'POST', '/api/payments/initialize', { token: owner.token, body: { orderId } });
    expect(refundedInit.status).toBe(400);
  });

  it('allows retrying payment initialization on an existing unpaid order', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;
    const guestToken = placed.data.guestToken;

    stubPaystack({ authorization_url: 'https://checkout.paystack.com/1', access_code: 'ac1', reference: 'ref-try-1' });
    const first = await call(initialize.POST, 'POST', '/api/payments/initialize', { body: { orderId, guestToken } });
    expect(first.status).toBe(200);
    expect(first.data.reference).toBe('ref-try-1');

    stubPaystack({ authorization_url: 'https://checkout.paystack.com/2', access_code: 'ac2', reference: 'ref-try-2' });
    const second = await call(initialize.POST, 'POST', '/api/payments/initialize', { body: { orderId, guestToken } });
    expect(second.status).toBe(200);
    expect(second.data.reference).toBe('ref-try-2');
  });

  it('does not revive a cancelled order when its payment arrives', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;
    await Order.updateOne({ _id: orderId }, { status: 'cancelled' });
    stubPaystack({ status: 'success', amount: 30597, currency: 'GHS', metadata: { orderId } });
    const res = await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
    expect(res.data.order).toMatchObject({ paymentStatus: 'paid', status: 'cancelled' });
  });

  // Whoever starts a Paystack payment chooses its metadata, so a payment can
  // name any order. It only counts if it covers that order.
  it('refuses a cheap payment naming an order that never reached checkout', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;
    expect((await Order.findById(orderId))?.chargedAmount).toBe(0);

    stubPaystack({ status: 'success', amount: 100, currency: 'GHS', metadata: { orderId } });
    const cheap = await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
    expect(cheap.status).toBe(400);
    expect(cheap.data.message).toBe('Payment amount does not match order total');
    expect((await Order.findById(orderId))?.paymentStatus).toBe('unpaid');

    // The order total without Paystack's fee isn't enough either
    stubPaystack({ status: 'success', amount: 30000, currency: 'GHS', metadata: { orderId } });
    expect((await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } })).status).toBe(400);
    expect((await Order.findById(orderId))?.paymentStatus).toBe('unpaid');
  });

  it('refuses a payment in another currency or with no amount', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;

    stubPaystack({ status: 'success', amount: 30597, currency: 'NGN', metadata: { orderId } });
    const naira = await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } });
    expect(naira.status).toBe(400);
    expect(naira.data.message).toBe('Payment currency does not match order');

    stubPaystack({ status: 'success', currency: 'GHS', metadata: { orderId } });
    expect((await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } })).status).toBe(400);
    expect((await Order.findById(orderId))?.paymentStatus).toBe('unpaid');
  });
});

describe('Paystack webhook', () => {
  const sign = (body: string) => crypto.createHmac('sha512', 'sk_test_dummy').update(body).digest('hex');
  const send = (payload: unknown, signature?: string) => {
    const rawBody = JSON.stringify(payload);
    return call(webhook.POST, 'POST', '/api/payments/webhook', {
      rawBody,
      headers: { 'x-paystack-signature': signature ?? sign(rawBody) },
    });
  };

  it('rejects a bad signature', async () => {
    expect((await send({ event: 'charge.success', data: {} }, 'bad')).status).toBe(401);
  });

  it('marks orders paid and refunded', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;

    expect((await send({ event: 'charge.success', data: { amount: 30597, currency: 'GHS', metadata: { orderId } } })).status).toBe(200);
    expect(await Order.findById(orderId)).toMatchObject({ paymentStatus: 'paid', status: 'processing' });

    await send({ event: 'refund.processed', data: { metadata: { orderId } } });
    expect((await Order.findById(orderId))?.paymentStatus).toBe('refunded');
  });

  it('acknowledges, but does not apply, a payment that does not cover the order', async () => {
    const placed = await placeGuestOrder([{ product: bob, quantity: 1 }]);
    const orderId = placed.data.order._id;

    expect((await send({ event: 'charge.success', data: { amount: 100, currency: 'GHS', metadata: { orderId } } })).status).toBe(200);
    expect((await send({ event: 'charge.success', data: { amount: 30597, currency: 'NGN', metadata: { orderId } } })).status).toBe(200);
    expect((await send({ event: 'charge.success', data: { currency: 'GHS', metadata: { orderId } } })).status).toBe(200);
    expect(await Order.findById(orderId)).toMatchObject({ paymentStatus: 'unpaid', status: 'pending' });
  });

  it('acknowledges events it cannot use', async () => {
    expect((await send({ event: 'charge.success', data: { metadata: { orderId: 'nope' } } })).status).toBe(200);
    expect((await send({ event: 'charge.success', data: {} })).status).toBe(200);
  });

  it('rejects signed bodies that are not JSON', async () => {
    const rawBody = 'not json';
    const res = await call(webhook.POST, 'POST', '/api/payments/webhook', {
      rawBody,
      headers: { 'x-paystack-signature': sign(rawBody) },
    });
    expect(res.status).toBe(400);
  });

  it('rejects every event when no secret is configured', async () => {
    const saved = process.env.PAYSTACK_SECRET_KEY;
    process.env.PAYSTACK_SECRET_KEY = '';
    try {
      const rawBody = JSON.stringify({ event: 'charge.success', data: {} });
      const forged = crypto.createHmac('sha512', '').update(rawBody).digest('hex');
      const res = await call(webhook.POST, 'POST', '/api/payments/webhook', {
        rawBody,
        headers: { 'x-paystack-signature': forged },
      });
      expect(res.status).toBe(401);
    } finally {
      process.env.PAYSTACK_SECRET_KEY = saved;
    }
  });

  it('answers 500 on a failure so Paystack retries, and the retry finishes the job once', async () => {
    const { token, user } = await createUser();
    const placed = await call(orders.POST, 'POST', '/api/orders', {
      token,
      body: { shippingAddress: ship, items: [{ product: bob, quantity: 2 }] },
    });
    const orderId = placed.data.order._id;
    const stockBefore = (await Product.findById(bob))!.stock;
    const confirmations = () => Notification.countDocuments({ user: user._id, title: 'Payment Confirmed ✅' });
    const charge = { event: 'charge.success', data: { amount: 61200, currency: 'GHS', metadata: { orderId } } };

    // The database fails while taking stock, after the order was marked paid
    const spy = vi.spyOn(Product, 'updateOne').mockRejectedValueOnce(new Error('database unavailable'));
    try {
      expect((await send(charge)).status).toBe(500);
    } finally {
      spy.mockRestore();
    }
    expect(await Order.findById(orderId)).toMatchObject({ paymentStatus: 'paid', status: 'processing' });
    expect((await Product.findById(bob))!.stock).toBe(stockBefore);
    expect(await confirmations()).toBe(0);

    // Paystack's retry takes the stock and sends the confirmation
    expect((await send(charge)).status).toBe(200);
    expect((await Product.findById(bob))!.stock).toBe(stockBefore - 2);
    expect(await confirmations()).toBe(1);

    // Later retries and the verify call repeat nothing
    expect((await send(charge)).status).toBe(200);
    stubPaystack({ status: 'success', amount: 61200, currency: 'GHS', metadata: { orderId } });
    expect((await call(verify.GET, 'GET', 'x', { params: { reference: 'r' } })).status).toBe(200);
    expect((await Product.findById(bob))!.stock).toBe(stockBefore - 2);
    expect(await confirmations()).toBe(1);
  });
});
