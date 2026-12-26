import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Acknowledgment, AiUsage, Broadcast, MediaAsset, EmergencyMessage, NetworkMetric, QualityEvent, ReceiverSession, User } from '../models/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { objectId, validate } from '../middleware/validate.js';
import { aiStats } from '../services/analytics.js';
import { asyncHandler } from '../utils/errors.js';
import { sanitizeText } from '../utils/sanitize.js';
import { purgeExpiredCloudinaryMedia } from '../services/media/cleanup.js';
import { HEALTH_ERROR_PROVIDERS, readProviderError } from '../services/healthErrors.js';

const DB_STATES = { 0: 'down', 1: 'up', 2: 'connecting', 3: 'disconnecting' };

/** Live status of every subsystem, for the System Health panel. */
export async function collectHealth({ config, ai: _ai, realtime, startedAt, media, cache }) {
  const dbState = DB_STATES[mongoose.connection.readyState] ?? 'down';
  let dbLatencyMs = null;
  if (dbState === 'up') {
    const t = Date.now();
    try {
      await mongoose.connection.db.admin().ping();
      dbLatencyMs = Date.now() - t;
    } catch {
      return buildHealth('down');
    }
  }

  async function buildHealth(db) {
    const last = db === 'up' ? await AiUsage.findOne().sort({ at: -1 }).lean().catch(() => null) : null;
    const rt = realtime.stats();
    const groqConfigured = Boolean(config.groq?.apiKey);
    const geminiConfigured = Boolean(config.gemini?.apiKey);
    const groqNote = groqConfigured && geminiConfigured
      ? 'Groq configured with Gemini failover; rule-based fallback is always available.'
      : groqConfigured
        ? 'Groq configured; rule-based fallback is always available.'
        : geminiConfigured
          ? 'No GROQ_API_KEY — Gemini failover configured; rule-based fallback is always available.'
          : 'No GROQ_API_KEY or GEMINI_API_KEY — running in rule-based fallback mode.';
    const mailProvider = config.mail?.provider || config.mail?.transport || 'console';
    const mailSandbox = Boolean(config.mail?.sandbox);
    const mailFromDomain = String(config.mail?.from || '').match(/@([^>\s]+)/)?.[1] ?? null;
    const mailNote = mailProvider === 'resend'
      ? mailSandbox
        ? 'Resend active with sandbox sender (resend.dev) — restricted to the account owner email.'
        : 'Resend HTTPS delivery configured.'
      : mailProvider === 'smtp'
        ? 'SMTP delivery configured.'
        : 'Console mail logging active (links printed to server log).';
    const redisHealth = cache
      ? await cache.health()
      : { status: config.redis?.configured ? 'up' : 'fallback', configured: Boolean(config.redis?.configured), mode: config.redis?.configured ? 'upstash' : 'memory', note: config.redis?.configured ? 'Upstash Redis REST configured.' : 'Using bounded in-memory cache and rate limits.' };
    const bhashiniConfigured = Boolean(config.bhashini?.configured);
    const cloudinaryConfigured = Boolean(config.cloudinary?.configured);
    const retentionDays = config.cloudinary?.retentionDays ?? 30;
    return {
      checkedAt: new Date(),
      api: { status: 'up', uptimeSec: Math.round((Date.now() - startedAt) / 1000), env: config.nodeEnv },
      mongodb: { status: db, latencyMs: dbLatencyMs },
      redis: redisHealth,
      mail: { status: mailProvider === 'console' ? 'fallback' : 'up', provider: mailProvider, sandbox: mailSandbox, fromDomain: mailFromDomain, note: mailNote },
      bhashini: {
        status: bhashiniConfigured ? 'up' : 'fallback',
        configured: bhashiniConfigured,
        pipelineId: config.bhashini?.pipelineId ?? null,
        note: bhashiniConfigured
          ? 'Bhashini ULCA/Dhruva configured for NMT, TTS, and ASR across 7 languages.'
          : 'No Bhashini credentials — falling back to Groq, Gemini, and device speech.',
      },
      cloudinary: {
        status: cloudinaryConfigured ? 'up' : 'fallback',
        configured: cloudinaryConfigured,
        retentionDays,
        note: cloudinaryConfigured
          ? `Cloudinary configured with ${retentionDays}-day automatic retention cleanup.`
          : 'No Cloudinary credentials — hazard photos disabled and TTS falls back to inline audio.',
      },
      socketio: { status: 'up', ...rt },
      groq: { status: groqConfigured ? (last && !last.ok && last.source === 'fallback' ? 'degraded' : 'up') : 'fallback', configured: groqConfigured, model: config.groq.model, note: groqNote, lastCall: last ? { at: last.at, ok: last.ok, kind: last.kind } : null },
      gemini: { configured: geminiConfigured, model: config.gemini?.model ?? null },
      streaming: media ? await media.healthAsync() : { status: 'up', provider: 'simulated', note: 'Simulated player only.' },
    };
  }
  return buildHealth(dbState);
}

export function adminRoutes({ config, ai, realtime, startedAt, limiters, accounts, repos, media, cache, cloudinary }) {
  const r = Router();
  r.use(authenticate, requireRole('admin'));
  const ctxOf = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') ?? null });
  const ROLE = z.enum(['admin', 'broadcaster', 'receiver']);

  r.get('/health', asyncHandler(async (_req, res) => {
    const health = await collectHealth({ config, ai, realtime, startedAt, media, cache });
    const errors = await Promise.all(HEALTH_ERROR_PROVIDERS.map(async (name) => [name, await readProviderError(cache, name)]));
    for (const [name, err] of errors) {
      if (health[name]) health[name].lastError = err;
      else if (name === 'livekit' && health.streaming) health.streaming.lastError = err;
    }
    res.json(health);
  }));

  r.get('/media/preview', asyncHandler(async (_req, res) => {
    const [row] = await MediaAsset.aggregate([{ $match: { expiresAt: { $lte: new Date() } } }, { $group: { _id: null, count: { $sum: 1 }, bytes: { $sum: '$bytes' } } }]);
    res.json({ count: row?.count ?? 0, bytes: row?.bytes ?? 0 });
  }));

  // Models each provider offers to our keys right now.
  r.get('/models', asyncHandler(async (_req, res) => {
    const list = async (key, current, url, headers, pick) => {
      if (!key) return { current, models: [], error: 'API key not set' };
      try {
        const out = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
        if (!out.ok) return { current, models: [], error: `HTTP ${out.status}` };
        return { current, models: pick(await out.json()).sort() };
      } catch (err) {
        return { current, models: [], error: err.name === 'TimeoutError' ? 'Timed out' : 'Request failed' };
      }
    };
    const [groq, gemini] = await Promise.all([
      list(config.groq?.apiKey, config.groq?.model, 'https://api.groq.com/openai/v1/models', { Authorization: `Bearer ${config.groq?.apiKey}` }, (j) => (j.data ?? []).map((m) => m.id)),
      list(config.gemini?.apiKey, config.gemini?.model, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { 'x-goog-api-key': config.gemini?.apiKey }, (j) => (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', ''))),
    ]);
    res.json({ groq, gemini });
  }));

  r.get('/today', asyncHandler(async (_req, res) => {
    const IST = 5.5 * 3600_000;
    const since = new Date(Math.floor((Date.now() + IST) / 86_400_000) * 86_400_000 - IST); // midnight in India
    const [alerts, broadcasts, safe, needHelp] = await Promise.all([
      EmergencyMessage.countDocuments({ sentAt: { $gte: since } }),
      Broadcast.countDocuments({ startedAt: { $gte: since } }),
      Acknowledgment.countDocuments({ status: 'SAFE', at: { $gte: since } }),
      Acknowledgment.countDocuments({ status: 'NEED_HELP', at: { $gte: since } }),
    ]);
    res.json({ alerts, broadcasts, safe, needHelp });
  }));

  r.post('/media/cleanup', asyncHandler(async (_req, res) => {
    const out = await purgeExpiredCloudinaryMedia({ cloudinary });
    res.json({ deletedCount: out.deleted, freedBytes: out.freedBytes, failedCount: out.failed, checked: out.checked });
  }));

  r.get(
    '/users',
    asyncHandler(async (_req, res) => {
      const users = await repos.users.list({ limit: 200 });
      res.json({ users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, invitePending: u.invitePending, twoFactorEnabled: Boolean(u.totp?.enabled), lastLoginAt: u.lastLoginAt ?? null, createdAt: u.createdAt })) });
    }),
  );

  // Staff and receiver accounts are created by an admin; the person sets their own password through an invite link.
  r.post(
    '/users',
    limiters.auth,
    validate({ body: z.object({ name: z.string().trim().min(2).max(80).transform((s) => sanitizeText(s, 80)), email: z.string().trim().toLowerCase().email().max(120), role: ROLE }) }),
    asyncHandler(async (req, res) => {
      const { user, inviteUrl, sandboxBlocked, mailNote } = await accounts.createAccount(req.user, req.body, ctxOf(req));
      res.status(201).json({ user, inviteUrl, ...(sandboxBlocked ? { sandboxBlocked, mailNote } : {}) });
    }),
  );

  r.post(
    '/users/:id/invite',
    limiters.auth,
    validate({ params: z.object({ id: objectId }) }),
    asyncHandler(async (req, res) => {
      const inv = await accounts.sendInvite(req.params.id, req.user, ctxOf(req));
      if (typeof inv === 'object' && inv.sandboxBlocked) return res.json(inv);
      return res.json({ inviteUrl: typeof inv === 'string' ? inv : inv.inviteUrl });
    }),
  );

  r.patch(
    '/users/:id/role',
    validate({ params: z.object({ id: objectId }), body: z.object({ role: ROLE }) }),
    asyncHandler(async (req, res) => res.json({ user: await accounts.setRole(req.user, req.params.id, req.body.role, ctxOf(req)) })),
  );

  r.patch(
    '/users/:id/active',
    validate({ params: z.object({ id: objectId }), body: z.object({ active: z.boolean() }) }),
    asyncHandler(async (req, res) => res.json({ user: await accounts.setActive(req.user, req.params.id, req.body.active, ctxOf(req)) })),
  );

  r.post(
    '/users/:id/logout',
    validate({ params: z.object({ id: objectId }) }),
    asyncHandler(async (req, res) => {
      await accounts.logoutEverywhere(req.params.id, { ...ctxOf(req), actorId: req.user.id });
      res.json({ ok: true });
    }),
  );

  r.get(
    '/audit',
    validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(100), before: z.coerce.number().int().optional(), type: z.string().trim().max(40).optional() }) }),
    asyncHandler(async (req, res) => res.json({ events: await repos.audit.list(req.query) })),
  );

  r.get(
    '/overview',
    asyncHandler(async (_req, res) => {
      const [users, broadcasts, messages, aiUsage, avgNet, events] = await Promise.all([
        User.countDocuments(), Broadcast.find().sort({ createdAt: -1 }).limit(50).lean(), EmergencyMessage.countDocuments(), AiUsage.find().sort({ at: -1 }).limit(5000).lean(),
        NetworkMetric.aggregate([{ $group: { _id: null, bandwidthKbps: { $avg: '$bandwidthKbps' }, latencyMs: { $avg: '$latencyMs' }, packetLoss: { $avg: '$packetLoss' }, jitterMs: { $avg: '$jitterMs' }, samples: { $sum: 1 } } }]),
        QualityEvent.countDocuments(),
      ]);
      const live = realtime.getReceivers();
      res.json({
        counts: { users, broadcasts: broadcasts.length, liveBroadcasts: broadcasts.filter((b) => b.status === 'LIVE').length, messages, qualityEvents: events, activeReceivers: live.length },
        activeReceivers: live,
        ai: aiStats(aiUsage),
        network: avgNet[0] ? { bandwidthKbps: Math.round(avgNet[0].bandwidthKbps), latencyMs: Math.round(avgNet[0].latencyMs), packetLoss: Math.round(avgNet[0].packetLoss * 10) / 10, jitterMs: Math.round(avgNet[0].jitterMs), samples: avgNet[0].samples } : null,
        broadcasts: broadcasts.map((b) => ({ id: String(b._id), title: b.title, status: b.status, startedAt: b.startedAt ?? null })),
        sessions: await ReceiverSession.countDocuments(),
      });
    }),
  );

  return r;
}
