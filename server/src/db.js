/**
 * Serverless-safe cached Mongoose connection helper.
 * Stores `{ conn, promise }` on `globalThis` so warm Vercel invocations reuse a single pool.
 * Failed connection attempts clear the cached promise so the next request retries cleanly.
 */
import mongoose from 'mongoose';

const GLOBAL_KEY = '__zerosignalMongo';

function getCache() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = { conn: null, promise: null };
  }
  return globalThis[GLOBAL_KEY];
}

export function resetMongoCacheForTests() {
  globalThis[GLOBAL_KEY] = { conn: null, promise: null };
}

export async function connectMongoCached({
  uri,
  dbName,
  connectFn = (u, opts) => mongoose.connect(u, opts),
  readyStateFn = () => mongoose.connection.readyState,
  serverSelectionTimeoutMS = 8000,
} = {}) {
  if (readyStateFn() === 1) return mongoose.connection;
  const cache = getCache();
  if (cache.conn && readyStateFn() === 1) return cache.conn;

  if (!cache.promise) {
    cache.promise = Promise.resolve()
      .then(() => connectFn(uri, { dbName, serverSelectionTimeoutMS }))
      .then((conn) => {
        cache.conn = conn;
        return conn;
      })
      .catch((err) => {
        cache.promise = null;
        cache.conn = null;
        throw err;
      });
  }
  return cache.promise;
}
