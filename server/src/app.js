import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config as defaultConfig } from './config/env.js';
import { createLimiters } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { mongoSanitize } from './utils/sanitize.js';
import { officialNews } from './services/news.js';
import { presenceRoutes } from './routes/presence.js';
import { mediaRoutes, hlsStaticRoute } from './routes/media.js';
import { createMediaService } from './services/media/index.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { broadcastRoutes } from './routes/broadcasts.js';
import { emergencyRoutes } from './routes/emergency.js';
import { aiRoutes, alertRoutes, analyticsRoutes, mediaAttachmentRoutes, networkRoutes } from './routes/misc.js';
import { createAnalysisCache } from './services/analysisCache.js';
import { createAccountService } from './services/auth/accounts.js';
import { createMongoAccountRepos } from './services/auth/accountRepos.js';
import { createHasher } from './services/auth/passwords.js';
import { createMailer } from './services/auth/mailer.js';
import { createRedisCache } from './services/cache/redis.js';
import { createBhashiniClient } from './services/bhashini.js';
import { createCloudinaryService } from './services/media/cloudinary.js';
import { purgeExpiredCloudinaryMedia } from './services/media/cleanup.js';
import { getDefaultRealtimeBus, readRealtimeEventsSince } from './services/realtimeBus.js';

/**
 * Express app factory. Dependencies are injected so tests can run the real middleware stack
 * (auth, validation, rate limits, sanitisation, error handling) without a database or Groq.
 *
 * @param {{ config?: typeof defaultConfig, ai: object, signer: object, realtime: object, limiters?: object, repos?: object, mailer?: object, accounts?: object, media?: object }} deps
 */
export function createApp({
  config = defaultConfig,
  ai,
  signer,
  realtime,
  cache = createRedisCache(config.redis),
  bhashini = createBhashiniClient(config.bhashini, { cache }),
  cloudinary = createCloudinaryService(config.cloudinary, { cache }),
  limiters = createLimiters(config.rateLimit, cache),
  repos = createMongoAccountRepos(),
  mailer = createMailer(config.mail, { cache }),
  accounts = createAccountService({ repos, config, mailer, hasher: createHasher(config.auth.argon2) }),
  media = createMediaService({ config, cache }),
}) {
  const app = express();
  const startedAt = Date.now();

  app.locals.config = config;
  app.locals.mailer = mailer;
  app.locals.cloudinary = cloudinary;
  app.locals.audit = (type, req, extra = {}) => repos.audit.record({ type, at: Date.now(), ip: req.ip ?? null, userAgent: req.get?.('user-agent') ?? null, actorId: req.user?.id ?? null, targetId: extra.targetId ?? null, meta: extra.meta ?? null }).catch(() => {});
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin / non-browser clients (curl, health pings) send no Origin header.
        if (!origin || config.clientOrigins.includes(origin.replace(/\/$/, ''))) return cb(null, true);
        cb(new Error('CORS_NOT_ALLOWED'));
      },
      // credentials: the httpOnly refresh cookie. Only allowlisted origins are ever echoed (never '*').
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-ZS-CSRF'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.use(mongoSanitize);
  app.use('/api', limiters.general);

  // Cheap public health check — used by clients to detect and wake a sleeping Render instance.
  app.get('/api/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      status: 'ok',
      service: 'zerosignal-api',
      time: new Date().toISOString(),
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    });
  });

  const analysisCache = createAnalysisCache();
  app.use('/api/realtime', (req, res, next) => (req.path === '/events' ? next() : presenceRoutes()(req, res, next)));
  app.get('/api/news', async (_req, res) => {
    try {
      const news = await officialNews();
      res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600').json(news);
    } catch {
      res.status(502).json({ error: { code: 'NEWS_UNAVAILABLE', message: 'Official feed is unavailable' } });
    }
  });
  app.use('/api/auth', authRoutes({ config, limiters, accounts }));
  app.use('/api/broadcasts', broadcastRoutes({ realtime, media, audit: (t, req, x) => app.locals.audit(t, req, x) }));
  app.use('/api/media', mediaRoutes({ media, audit: (type, req, extra) => app.locals.audit(type, req, extra) }));
  app.use('/api/media', mediaAttachmentRoutes({ cloudinary, limiters }));
  app.use('/media/hls', hlsStaticRoute({ media, config }));
  app.use('/api/emergency', emergencyRoutes({ ai, signer, realtime, analysisCache, limiters, audit: (t, req, x) => app.locals.audit(t, req, x) }));
  app.use('/api/ai', aiRoutes({ ai, limiters, bhashini, cloudinary }));
  app.use('/api/alerts', alertRoutes({ signer }));
  app.use('/api/network', networkRoutes());
  app.use('/api/analytics', analyticsRoutes());
  app.use('/api/admin', adminRoutes({ config, ai, realtime, startedAt, limiters, accounts, repos, media, cache, cloudinary }));

  // Vercel Cron 30-day Cloudinary media cleanup — timing-safe Bearer auth, fail closed.
  const cronCleanupHandler = async (req, res) => {
    const secret = config.cronSecret || '';
    if (!secret) return res.status(503).json({ error: 'CRON_SECRET not configured.' });
    const header = String(req.get('authorization') || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const a = Buffer.from(token);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    try {
      const result = await purgeExpiredCloudinaryMedia({ cloudinary });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Cleanup failed.' });
    }
  };
  app.get('/api/cron/cleanup-media', cronCleanupHandler);
  app.post('/api/cron/cleanup-media', cronCleanupHandler);

  // Serverless-safe realtime catch-up & bounded SSE stream (Upstash Redis or memory fallback).
  const realtimeBus = getDefaultRealtimeBus(config.redis);
  app.get('/api/realtime/events', async (req, res) => {
    const since = String(req.get('last-event-id') || req.query.since || '').trim();
    const broadcastId = String(req.query.broadcastId || '').trim();
    const isPoll = req.query.mode === 'poll' || req.get('accept') === 'application/json';
    const raw = await readRealtimeEventsSince(since, 50, realtimeBus);
    const events = broadcastId
      ? raw.events.filter((ev) => {
          const evBroadcastId = ev.payload?.alert?.broadcastId ?? ev.payload?.broadcastId ?? null;
          return !evBroadcastId || String(evBroadcastId) === broadcastId;
        })
      : raw.events;
    const nextCursor = raw.nextCursor;

    if (isPoll) {
      return res.set('Cache-Control', 'no-store').json({ events, nextCursor });
    }

    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write('retry: 3000\n\n');
    for (const ev of events) {
      res.write(`id: ${ev.id}\nevent: ${ev.event}\ndata: ${JSON.stringify(ev.payload)}\n\n`);
    }

    const holdMs = Math.max(10, Math.min(8000, Number.parseInt(String(req.query.holdMs ?? '5000'), 10) || 5000));
    const timer = setTimeout(() => {
      if (!res.writableEnded) res.end();
    }, holdMs);
    req.on('close', () => clearTimeout(timer));
    return undefined;
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
