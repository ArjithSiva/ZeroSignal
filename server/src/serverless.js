/**
 * Serverless-safe Express app factory for Vercel Functions.
 * Never calls `httpServer.listen()`, never spawns local FFmpeg HLS, and uses cached Mongoose pooling.
 */
import express from 'express';
import mongoose from 'mongoose';
import { config } from './config/env.js';
import { createApp } from './app.js';
import { connectMongoCached } from './db.js';
import { createAiService } from './services/ai.js';
import { createGroqClient } from './services/groq.js';
import { createGeminiClient } from './services/gemini.js';
import { createRedisCache } from './services/cache/redis.js';
import { createBhashiniClient } from './services/bhashini.js';
import { createCloudinaryService } from './services/media/cloudinary.js';
import { getSigner } from './services/signing.js';
import { createMediaService } from './services/media/index.js';
import { publishRealtimeEvent } from './services/realtimeBus.js';
import { AiUsage } from './models/index.js';

let cachedApp = null;

/** No-op realtime fallback until Phase 14B wires Upstash Redis SSE fan-out. */
function createServerlessRealtimeNoop() {
  return {
    attach() {},
    shutdown() {},
    async dispatchMessage() {
      return { targeted: 0, receivers: 0, notTargeted: 0 };
    },
    broadcast() {},
    broadcastStatus(broadcast) {
      const id = String(broadcast?._id ?? broadcast?.id ?? '');
      if (!id) return;
      publishRealtimeEvent('broadcast:status', {
        broadcastId: id,
        id,
        title: broadcast.title,
        status: broadcast.status,
        startedAt: broadcast.startedAt ?? null,
        endedAt: broadcast.endedAt ?? null,
      }).catch(() => {});
    },
    getReceivers() {
      return [];
    },
  };
}

export function isHlsDisabledOnServerless(env = process.env) {
  return env.VERCEL === '1' || env.VERCEL === 'true' || env.SERVERLESS === '1';
}

export function getServerlessApp({ env = process.env } = {}) {
  if (cachedApp) return cachedApp;

  const signer = getSigner();
  const cache = createRedisCache(config.redis);
  const bhashini = createBhashiniClient(config.bhashini, { cache });
  const groq = createGroqClient(config.groq);
  const gemini = createGeminiClient(config.gemini);
  const ai = createAiService(groq, {
    gemini,
    bhashini,
    cache,
    recordUsage: async (u) => {
      if (mongoose.connection.readyState === 1) await AiUsage.create(u);
    },
  });

  const mediaConfig = isHlsDisabledOnServerless(env)
    ? { ...config, media: { ...config.media, hls: { ...(config.media?.hls ?? {}), enabled: false, baseUrl: '' } } }
    : config;
  const media = createMediaService({ config: mediaConfig });
  const cloudinary = createCloudinaryService(config.cloudinary);
  const realtime = createServerlessRealtimeNoop();

  mongoose.set('bufferTimeoutMS', 4000);

  const innerApp = createApp({ config, ai, signer, realtime, media, cache, bhashini, cloudinary });
  innerApp.set('trust proxy', 1);

  const app = express();
  app.set('trust proxy', 1);
  // Ensure DB is connected BEFORE any createApp() route runs (skip lightweight health probes).
  app.use('/api', async (req, _res, next) => {
    if (req.path === '/health') return next();
    if (!config.mongoUriConfigured) return next();
    try {
      await connectMongoCached({ uri: config.mongoUri, dbName: config.mongoDbName });
    } catch {
      /* routes handle disconnected DB cleanly */
    }
    return next();
  });
  app.use(innerApp);

  cachedApp = app;
  return app;
}

export function resetServerlessAppForTests() {
  cachedApp = null;
}
