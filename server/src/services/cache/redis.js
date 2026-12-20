/**
 * Upstash Redis REST cache, idempotency, and distributed rate-limit helper.
 * Serverless-safe (HTTP REST). Falls back seamlessly to a bounded in-memory Map
 * when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are unset or unreachable.
 */
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

const DEFAULT_MAX_MEMORY_ENTRIES = 5_000;

function createBoundedMemoryStore(maxEntries = DEFAULT_MAX_MEMORY_ENTRIES) {
  /** @type {Map<string, { value: string, expiresAt: number }>} */
  const map = new Map();

  function sweep(now = Date.now()) {
    for (const [k, entry] of map) {
      if (entry.expiresAt <= now) map.delete(k);
    }
    while (map.size > maxEntries) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) return null;
      if (entry.expiresAt <= Date.now()) {
        map.delete(key);
        return null;
      }
      return entry.value;
    },
    set(key, value, ttlSec) {
      if (map.size >= maxEntries) sweep();
      map.set(key, { value, expiresAt: Date.now() + Math.max(1, ttlSec) * 1000 });
    },
    setNx(key, value, ttlSec) {
      const existing = map.get(key);
      if (existing && existing.expiresAt > Date.now()) return false;
      if (existing) map.delete(key);
      if (map.size >= maxEntries) sweep();
      map.set(key, { value, expiresAt: Date.now() + Math.max(1, ttlSec) * 1000 });
      return true;
    },
    del(key) {
      map.delete(key);
    },
    size() {
      sweep();
      return map.size;
    },
    clear() {
      map.clear();
    },
  };
}

/**
 * Create a cache service backed by Upstash Redis REST with bounded in-memory fallback.
 * @param {{ url?: string, token?: string, configured?: boolean }} [redisConfig]
 * @param {{ client?: object, maxMemoryEntries?: number, log?: Function }} [opts]
 */
export function createRedisCache(redisConfig = {}, { client = null, maxMemoryEntries = DEFAULT_MAX_MEMORY_ENTRIES, log = console.warn } = {}) {
  const configured = Boolean(client || (redisConfig.url && redisConfig.token));
  let redis = client;
  if (!redis && configured) {
    try {
      redis = new Redis({ url: redisConfig.url, token: redisConfig.token });
    } catch (err) {
      log(`[redis] init failed, using bounded in-memory fallback: ${err.message}`);
      redis = null;
    }
  }
  const memory = createBoundedMemoryStore(maxMemoryEntries);
  const mode = redis ? 'upstash' : 'memory';

  async function getJson(key) {
    if (redis) {
      try {
        const val = await redis.get(key);
        if (val == null) return null;
        return typeof val === 'string' ? JSON.parse(val) : val;
      } catch (err) {
        log(`[redis] get failed for ${key}, falling back to memory: ${err.message}`);
      }
    }
    const raw = memory.get(key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async function setJson(key, value, ttlSec = 300) {
    const serialized = JSON.stringify(value);
    memory.set(key, serialized, ttlSec);
    if (redis) {
      try {
        await redis.set(key, serialized, { ex: Math.max(1, ttlSec) });
      } catch (err) {
        log(`[redis] set failed for ${key}: ${err.message}`);
      }
    }
  }

  async function del(key) {
    memory.del(key);
    if (redis) {
      try {
        await redis.del(key);
      } catch (err) {
        log(`[redis] del failed for ${key}: ${err.message}`);
      }
    }
  }

  /**
   * Atomically set a key only if it does not exist.
   * Returns `true` if claimed, `false` if already present (duplicate).
   */
  async function setNx(key, value = '1', ttlSec = 300) {
    if (redis) {
      try {
        const res = await redis.set(key, String(value), { nx: true, ex: Math.max(1, ttlSec) });
        return res === 'OK' || res === true;
      } catch (err) {
        log(`[redis] setNx failed for ${key}, falling back to memory: ${err.message}`);
      }
    }
    return memory.setNx(key, String(value), ttlSec);
  }

  /**
   * Deduplicate flushed offline receiver acknowledgments (SAFE / NEED_HELP / RECEIVED).
   * Returns `true` if this ACK should be processed, `false` if already handled recently.
   */
  async function claimAckIdempotency(ackKey, ttlSec = 600) {
    if (!ackKey) return true;
    return setNx(`zs:ack:${ackKey}`, '1', ttlSec);
  }

  /**
   * Build a sliding-window Upstash Ratelimit Express middleware when Upstash is active,
   * otherwise delegate cleanly to `fallbackMiddleware`.
   */
  function createRateLimitMiddleware({ prefix = 'zs:rl', limit = 300, windowSec = 60, fallbackMiddleware }) {
    if (!redis) return fallbackMiddleware;
    let limiter;
    try {
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, `${Math.max(1, windowSec)} s`),
        prefix,
      });
    } catch (err) {
      log(`[redis] ratelimit init failed (${prefix}): ${err.message}`);
      return fallbackMiddleware;
    }

    return async (req, res, next) => {
      try {
        const key = req.ip || req.headers['x-forwarded-for'] || 'unknown';
        const { success, limit: max, remaining, reset } = await limiter.limit(String(key));
        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(reset));
        if (!success) {
          return res.status(429).json({ error: 'Too many requests. Please slow down.' });
        }
        return next();
      } catch (err) {
        log(`[redis] ratelimit check failed (${prefix}), using fallback: ${err.message}`);
        return fallbackMiddleware(req, res, next);
      }
    };
  }

  async function health() {
    if (!redis) {
      return {
        status: 'fallback',
        configured: false,
        mode: 'memory',
        note: 'Using bounded in-memory cache and rate limits.',
        memoryKeys: memory.size(),
      };
    }
    try {
      const t = Date.now();
      await redis.ping();
      return {
        status: 'up',
        configured: true,
        mode: 'upstash',
        latencyMs: Date.now() - t,
        note: 'Upstash Redis REST connected.',
      };
    } catch (err) {
      return {
        status: 'degraded',
        configured: true,
        mode: 'memory',
        note: `Upstash unreachable (${err.message}); using bounded in-memory fallback.`,
        memoryKeys: memory.size(),
      };
    }
  }

  return {
    configured,
    mode,
    getJson,
    setJson,
    del,
    setNx,
    claimAckIdempotency,
    createRateLimitMiddleware,
    health,
    _memory: memory,
  };
}
