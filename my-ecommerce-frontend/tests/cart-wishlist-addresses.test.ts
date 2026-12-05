import { Types } from 'mongoose';
import { beforeAll, describe, expect, it } from 'vitest';
import { call, createUser } from './helpers';
import { Cart, Product } from '@/src/server/models';
import * as cart from '@/app/api/cart/route';
import * as cartItem from '@/app/api/cart/[productId]/route';
import * as wishlist from '@/app/api/wishlist/route';
import * as wishlistItem from '@/app/api/wishlist/[productId]/route';
import * as addresses from '@/app/api/addresses/route';
import * as addressById from '@/app/api/addresses/[id]/route';
import * as addressDefault from '@/app/api/addresses/[id]/default/route';

let wig: string;
let soldOut: string;

beforeAll(async () => {
  wig = (await Product.create({ name: 'Wig', description: 'x', price: 100, category: 'Wigs', stock: 100 }))._id.toString();
  soldOut = (
    await Product.create({ name: 'Gone', description: 'x', price: 100, category: 'Wigs', isSoldOut: true })
  )._id.toString();
});

describe('cart', () => {
  it('requires login', async () => {
    expect((await call(cart.GET, 'GET', '/api/cart')).status).toBe(401);
  });

  it('adds, sets and removes quantities', async () => {
    const { token } = await createUser();
    const add = (body: unknown) => call(cart.POST, 'POST', '/api/cart', { token, body });

    expect((await add({ productId: wig, quantity: 2 })).data.items[0].quantity).toBe(2);
    expect((await add({ productId: wig, quantity: 3 })).data.items[0].quantity).toBe(5);
    // Adding is capped at 50 per item
    expect((await add({ productId: wig, quantity: 50 })).data.items[0].quantity).toBe(50);

    const set = await call(cartItem.PUT, 'PUT', `/api/cart/${wig}`, { token, body: { quantity: 7 }, params: { productId: wig } });
    expect(set.data.items[0].quantity).toBe(7);

    const got = await call(cart.GET, 'GET', '/api/cart', { token });
    expect(got.data.items[0].product.name).toBe('Wig');

    const removed = await call(cartItem.DELETE, 'DELETE', `/api/cart/${wig}`, { token, params: { productId: wig } });
    expect(removed.data.items).toHaveLength(0);
  });

  it('rejects bad quantities, unknown and sold-out products', async () => {
    const { token } = await createUser();
    const add = (body: unknown) => call(cart.POST, 'POST', '/api/cart', { token, body });
    expect((await add({ productId: wig, quantity: 1.5 })).status).toBe(400);
    expect((await add({ productId: wig, quantity: 0 })).status).toBe(400);
    expect((await add({ productId: wig, quantity: 51 })).status).toBe(400);
    expect((await add({ productId: 'nope' })).status).toBe(400);
    expect((await add({ productId: '64b000000000000000000099' })).status).toBe(404);
    expect((await add({ productId: soldOut })).status).toBe(400);
    const missing = await call(cartItem.PUT, 'PUT', `/api/cart/${wig}`, { token, body: {}, params: { productId: wig } });
    expect(missing.status).toBe(400);
  });

  it('repairs carts saved with invalid quantities', async () => {
    const { token, id } = await createUser();
    await Cart.collection.insertOne({
      user: new Types.ObjectId(id),
      items: [
        { product: new Types.ObjectId(wig), quantity: 0 },
        { product: new Types.ObjectId(soldOut), quantity: 80.5 },
      ],
    });
    const res = await call(cart.POST, 'POST', '/api/cart', { token, body: { productId: wig, quantity: 1 } });
    expect(res.status).toBe(200);
    const quantities = Object.fromEntries(
      res.data.items.map((i: { product: string; quantity: number }) => [i.product, i.quantity]),
    );
    expect(quantities).toEqual({ [soldOut]: 50, [wig]: 1 });
  });
});

describe('wishlist', () => {
  it('adds once, lists and removes', async () => {
    const { token } = await createUser();
    expect((await call(wishlist.POST, 'POST', '/api/wishlist', { token, body: { productId: wig } })).status).toBe(201);
    await call(wishlist.POST, 'POST', '/api/wishlist', { token, body: { productId: wig } });
    const listed = await call(wishlist.GET, 'GET', '/api/wishlist', { token });
    expect(listed.data.items).toHaveLength(1);
    expect(listed.data.items[0].product.name).toBe('Wig');

    const removed = await call(wishlistItem.DELETE, 'DELETE', `/api/wishlist/${wig}`, { token, params: { productId: wig } });
    expect(removed.data.items).toHaveLength(0);
    expect((await call(wishlist.POST, 'POST', '/api/wishlist', { token, body: { productId: 'bad' } })).status).toBe(400);
  });
});

describe('addresses', () => {
  const home = { name: 'Home', phone: '024', region: 'Greater Accra', city: 'Accra', street: '1 Main St' };

  it('ignores attempts to assign the address to someone else', async () => {
    const me = await createUser();
    const other = await createUser();
    const res = await call(addresses.POST, 'POST', '/api/addresses', { token: me.token, body: { ...home, user: other.id } });
    expect(res.status).toBe(201);
    expect(res.data.user).toBe(me.id);
  });

  it('keeps exactly one default address', async () => {
    const { token } = await createUser();
    const a = await call(addresses.POST, 'POST', '/api/addresses', { token, body: { ...home, isDefault: true } });
    const b = await call(addresses.POST, 'POST', '/api/addresses', { token, body: { ...home, name: 'Work', isDefault: true } });
    let list = await call(addresses.GET, 'GET', '/api/addresses', { token });
    expect(list.data.filter((x: { isDefault: boolean }) => x.isDefault).map((x: { _id: string }) => x._id)).toEqual([b.data._id]);

    await call(addressDefault.PUT, 'PUT', 'x', { token, params: { id: a.data._id } });
    list = await call(addresses.GET, 'GET', '/api/addresses', { token });
    expect(list.data[0]._id).toBe(a.data._id);
    expect(list.data.filter((x: { isDefault: boolean }) => x.isDefault)).toHaveLength(1);
  });

  it('validates fields and only lets the owner edit or delete', async () => {
    const me = await createUser();
    const other = await createUser();
    expect((await call(addresses.POST, 'POST', '/api/addresses', { token: me.token, body: { ...home, city: '' } })).status).toBe(400);

    const created = await call(addresses.POST, 'POST', '/api/addresses', { token: me.token, body: home });
    const id = created.data._id;
    expect((await call(addressById.PUT, 'PUT', 'x', { token: me.token, body: { street: '' }, params: { id } })).status).toBe(400);
    expect((await call(addressById.PUT, 'PUT', 'x', { token: other.token, body: { city: 'Kumasi' }, params: { id } })).status).toBe(404);
    expect((await call(addressById.DELETE, 'DELETE', 'x', { token: other.token, params: { id } })).status).toBe(404);

    const edited = await call(addressById.PUT, 'PUT', 'x', { token: me.token, body: { city: 'Kumasi' }, params: { id } });
    expect(edited.data.city).toBe('Kumasi');
    expect((await call(addressById.DELETE, 'DELETE', 'x', { token: me.token, params: { id } })).status).toBe(200);
  });
});
