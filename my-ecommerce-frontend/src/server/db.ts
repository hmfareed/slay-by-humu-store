import dns from 'dns';
import mongoose from 'mongoose';

// Some networks fail MongoDB Atlas SRV lookups over IPv6 or the default
// resolver; these match what the old Express server did.
try {
  dns.setDefaultResultOrder('ipv4first');
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Not fatal: fall back to the system resolver
}

// On Vercel each function instance is reused across requests, and in dev the
// module is re-evaluated on every hot reload. Caching the connection promise
// on globalThis means each instance opens one connection and reuses it.
type MongooseCache = { promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as typeof globalThis & { __mongoose?: MongooseCache };
const cache: MongooseCache = globalForMongoose.__mongoose ?? { promise: null };
globalForMongoose.__mongoose = cache;

export async function connectDB(): Promise<typeof mongoose> {
  if (!cache.promise) {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error('MONGO_URI is not set');
    cache.promise = mongoose.connect(uri, { bufferCommands: false }).catch((error) => {
      // Let the next request try again instead of caching the failure
      cache.promise = null;
      throw error;
    });
  }
  return cache.promise;
}
