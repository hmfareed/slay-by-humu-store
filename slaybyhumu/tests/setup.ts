import crypto from 'crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';
import { connectDB } from '@/src/server/db';

// Defaults to the container started by `bun run test:db`
const baseUri = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27099';

// Never let the tests near a real database
if (/mongodb\.net|\+srv/i.test(baseUri)) {
  throw new Error('MONGO_TEST_URI points at a hosted database. Use a local or CI MongoDB for tests.');
}

process.env.JWT_SECRET = 'test-jwt-secret';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_dummy';
process.env.CLOUDINARY_CLOUD_NAME = 'test';
process.env.CLOUDINARY_API_KEY = 'test';
process.env.CLOUDINARY_API_SECRET = 'test';
// Keep outbound Resend calls disabled by default during tests
delete process.env.RESEND_API_KEY;

beforeAll(async () => {
  // A fresh database per test file
  const dbName = `sbh_test_${crypto.randomBytes(4).toString('hex')}`;
  const url = new URL(baseUri);
  url.pathname = `/${dbName}`;
  process.env.MONGO_URI = url.toString();
  await connectDB();
  // Build indexes up front so unique constraints apply from the first request
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  (globalThis as { __mongoose?: unknown }).__mongoose = undefined;
});
