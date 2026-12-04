// Sale price (discount) regression tests.
// Runs without a database: Mongoose model methods are stubbed.
// Usage: node scripts/test-sale-pricing.js
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const assert = require('assert');
const Order = require('../src/models/Order');
const Cart = require('../src/models/Cart');
const Product = require('../src/models/Product');
const { createOrder } = require('../src/controllers/orderController');
const { createProduct, updateProduct, getProducts } = require('../src/controllers/productController');
const { hasActiveSale, getEffectivePrice, assertValidPricing } = require('../src/utils/pricing');

const SALE_PID = '64b000000000000000000011';
const REGULAR_PID = '64b000000000000000000012';
const store = {
  [SALE_PID]: { _id: SALE_PID, name: 'Sale Wig', price: 1000, salePrice: 800, isSoldOut: false },
  [REGULAR_PID]: { _id: REGULAR_PID, name: 'Regular Wig', price: 500, salePrice: null, isSoldOut: false },
};

// ---- stubs -----------------------------------------------------------------
let createdOrder = null;
let createdProduct = null;
let lastUpdate = null;
let lastPipeline = null;
Product.find = (q) => ({ select: async () => q._id.$in.map((id) => store[id]).filter(Boolean) });
Product.findById = (id) => ({ select: async () => store[id] || null });
Product.create = async (doc) => {
  const p = new Product(doc);
  await p.validate();
  createdProduct = p.toObject();
  return createdProduct;
};
Product.findByIdAndUpdate = async (id, updates) => {
  lastUpdate = updates;
  return { ...store[id], ...updates };
};
Product.aggregate = async (pipeline) => { lastPipeline = pipeline; return []; };
Cart.findOne = async () => null;
Cart.findOneAndUpdate = async () => null;
Order.create = async (doc) => {
  const order = new Order(doc);
  await order.validate();
  createdOrder = order;
  return order;
};

const mockRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
};

const baseProduct = { name: 'Body Wave', description: 'Lovely', category: 'Wavy', stock: '5' };
const address = { address: '1 Oxford St', city: 'Accra', country: 'Ghana', postalCode: 'GA-1', phoneNumber: '0240000000' };
const guest = { name: 'Ama Mensah', email: 'ama@example.com', phone: '0240000000' };

let passed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log(`  ✔ ${name}`); }
  catch (e) { console.error(`  ✘ ${name}\n    ${e.message}`); process.exitCode = 1; }
};

(async () => {
  console.log('pricing utils');
  await test('effective price uses an active sale price only', () => {
    assert.strictEqual(getEffectivePrice({ price: 100, salePrice: 80 }), 80);
    assert.strictEqual(getEffectivePrice({ price: 100, salePrice: null }), 100);
    assert.strictEqual(getEffectivePrice({ price: 100 }), 100);
    // Invalid stored values never raise the price or make it free
    assert.strictEqual(getEffectivePrice({ price: 100, salePrice: 120 }), 100);
    assert.strictEqual(getEffectivePrice({ price: 100, salePrice: 0 }), 100);
    assert.ok(hasActiveSale({ price: 100, salePrice: 99.99 }));
    assert.ok(!hasActiveSale({ price: 100, salePrice: 100 }));
  });
  await test('assertValidPricing enforces sale < regular', () => {
    assert.doesNotThrow(() => assertValidPricing(100, 80));
    assert.doesNotThrow(() => assertValidPricing(100, null));
    assert.throws(() => assertValidPricing(100, 100), /lower than the regular price/);
    assert.throws(() => assertValidPricing(100, 150), /lower than the regular price/);
    assert.throws(() => assertValidPricing(100, 0), /greater than 0/);
    assert.throws(() => assertValidPricing(0, null), /greater than 0/);
  });

  console.log('Product model');
  await test('document validation rejects sale >= regular price', async () => {
    await assert.rejects(new Product({ ...baseProduct, price: 100, salePrice: 100 }).validate());
    await new Product({ ...baseProduct, price: 100, salePrice: 75 }).validate();
    await new Product({ ...baseProduct, price: 100 }).validate();
  });

  console.log('createProduct');
  await test('accepts a valid sale price (multipart strings)', async () => {
    const res = mockRes();
    await createProduct({ body: { ...baseProduct, price: '1000', salePrice: '800' }, files: [] }, res);
    assert.strictEqual(res.statusCode, 201, JSON.stringify(res.body));
    assert.strictEqual(createdProduct.price, 1000);
    assert.strictEqual(createdProduct.salePrice, 800);
  });
  await test('empty sale price is stored as null', async () => {
    const res = mockRes();
    await createProduct({ body: { ...baseProduct, price: '1000', salePrice: '' }, files: [] }, res);
    assert.strictEqual(res.statusCode, 201, JSON.stringify(res.body));
    assert.strictEqual(createdProduct.salePrice, null);
  });
  await test('rejects sale price >= regular price with 400', async () => {
    for (const salePrice of ['1000', '1200']) {
      const res = mockRes();
      await createProduct({ body: { ...baseProduct, price: '1000', salePrice }, files: [] }, res);
      assert.strictEqual(res.statusCode, 400, `salePrice ${salePrice}`);
      assert.match(res.body.message, /lower than the regular price/);
    }
  });
  await test('rejects non-numeric sale price with 400', async () => {
    const res = mockRes();
    await createProduct({ body: { ...baseProduct, price: '1000', salePrice: 'abc' }, files: [] }, res);
    assert.strictEqual(res.statusCode, 400);
  });

  console.log('updateProduct');
  await test('sets a sale price validated against the stored regular price', async () => {
    const res = mockRes();
    await updateProduct({ params: { id: REGULAR_PID }, body: { salePrice: '400' } }, res);
    assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
    assert.strictEqual(lastUpdate.salePrice, 400);
  });
  await test('rejects a sale price above the stored regular price', async () => {
    lastUpdate = null;
    const res = mockRes();
    await updateProduct({ params: { id: REGULAR_PID }, body: { salePrice: '600' } }, res);
    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(lastUpdate, null, 'must not write');
  });
  await test('rejects lowering the regular price below the existing sale price', async () => {
    lastUpdate = null;
    const res = mockRes();
    await updateProduct({ params: { id: SALE_PID }, body: { price: '700' } }, res);
    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(lastUpdate, null, 'must not write');
  });
  await test('clears the sale price with an empty value', async () => {
    const res = mockRes();
    await updateProduct({ params: { id: SALE_PID }, body: { price: '1000', salePrice: '' } }, res);
    assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
    assert.strictEqual(lastUpdate.salePrice, null);
  });
  await test('updates without price fields leave pricing untouched', async () => {
    const res = mockRes();
    await updateProduct({ params: { id: SALE_PID }, body: { name: 'Renamed' } }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.ok(!('price' in lastUpdate) && !('salePrice' in lastUpdate));
  });

  console.log('getProducts');
  await test('price filter and sort use the effective (sale) price', async () => {
    const res = mockRes();
    await getProducts({ query: { minPrice: '100', maxPrice: '900', sort: 'price_asc', limit: '4' } }, res);
    assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
    const stages = lastPipeline.map((s) => Object.keys(s)[0]);
    assert.deepStrictEqual(stages, ['$match', '$addFields', '$match', '$sort', '$limit', '$project']);
    assert.deepStrictEqual(lastPipeline[2].$match, { effectivePrice: { $gte: 100, $lte: 900 } });
    assert.strictEqual(lastPipeline[3].$sort.effectivePrice, 1);
  });

  console.log('createOrder');
  await test('charges the sale price for discounted products', async () => {
    const res = mockRes();
    await createOrder({ user: null, body: { shippingAddress: address, guest, items: [
      { product: SALE_PID, quantity: 2, price: 1 },
      { product: REGULAR_PID, quantity: 1 },
    ] } }, res);
    assert.strictEqual(res.statusCode, 201, JSON.stringify(res.body));
    assert.strictEqual(createdOrder.items.find((i) => String(i.product) === SALE_PID).price, 800);
    assert.strictEqual(createdOrder.items.find((i) => String(i.product) === REGULAR_PID).price, 500);
    assert.strictEqual(createdOrder.totalAmount, 2100);
  });

  console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
})();
