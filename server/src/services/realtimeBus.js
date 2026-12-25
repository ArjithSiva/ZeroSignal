/**
 * Serverless-safe realtime event log backed by Upstash Redis REST
 * with a bounded in-memory ring-buffer fallback when Upstash is unconfigured.
 */
import { Redis } from '@upstash/redis';

const EVENTS_KEY = 'zs:realtime:events';
const DEFAULT_MAX_EVENTS = 100;
const DEFAULT_TTL_SEC = 3600;

export function createRealtimeBus({
  redisConfig = {},
  client = null,
  maxEvents = DEFAULT_MAX_EVENTS,
  ttlSec = DEFAULT_TTL_SEC,
} = {}) {
  let redis = client;
  if (!redis && redisConfig.url && redisConfig.token) {
    try {
      redis = new Redis({ url: redisConfig.url, token: redisConfig.token });
    } catch {
      redis = null;
    }
  }

  let seq = 0;
  const memory = [];

  const nextCursor = async () => {
    if (redis && typeof redis.incr === 'function') {
      try {
        const n = await redis.incr('zs:realtime:seq');
        return `${Date.now()}-${n}`;
      } catch {
        /* fall back to local counter */
      }
    }
    seq += 1;
    return `${Date.now()}-${seq}`;
  };

  async function publish(event, payload) {
    const entry = {
      id: await nextCursor(),
      event: String(event || 'message'),
      payload: payload ?? {},
      ts: Date.now(),
    };

    if (redis) {
      try {
        await redis.rpush(EVENTS_KEY, JSON.stringify(entry));
        await redis.ltrim(EVENTS_KEY, -maxEvents, -1);
        await redis.expire(EVENTS_KEY, ttlSec);
        return entry;
      } catch {
        /* fall back to memory ring buffer */
      }
    }

    memory.push(entry);
    if (memory.length > maxEvents) {
      memory.splice(0, memory.length - maxEvents);
    }
    return entry;
  }

  async function readSince(since = '', limit = 50) {
    let all = memory;
    if (redis) {
      try {
        const raw = await redis.lrange(EVENTS_KEY, -maxEvents, -1);
        all = (raw || [])
          .map((item) => (typeof item === 'string' ? JSON.parse(item) : item))
          .filter(Boolean);
      } catch {
        all = memory;
      }
    }

    // No cursor (new listener): send the newest events, not the oldest.
    let startIdx = since ? 0 : Math.max(0, all.length - limit);
    if (since) {
      const idx = all.findIndex((e) => e.id === since);
      if (idx >= 0) startIdx = idx + 1;
    }

    const events = all.slice(startIdx, startIdx + Math.max(1, Math.min(100, limit)));
    const next = events.length ? events[events.length - 1].id : since || (all.length ? all[all.length - 1].id : '');
    return { events, nextCursor: next };
  }

  function clearMemoryForTests() {
    memory.length = 0;
    seq = 0;
  }

  return {
    mode: redis ? 'upstash' : 'memory',
    publish,
    readSince,
    clearMemoryForTests,
  };
}

let defaultBus = null;

export function getDefaultRealtimeBus(redisConfig) {
  if (!defaultBus) {
    defaultBus = createRealtimeBus({ redisConfig });
  }
  return defaultBus;
}

export async function publishRealtimeEvent(eventName, payload, bus = getDefaultRealtimeBus()) {
  return bus.publish(eventName, payload);
}

export async function readRealtimeEventsSince(cursor = '', limit = 50, bus = getDefaultRealtimeBus()) {
  return bus.readSince(cursor, limit);
}
