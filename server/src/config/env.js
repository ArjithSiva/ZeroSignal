/**
 * Environment configuration. Parsed once, validated, and frozen.
 * `node --env-file-if-exists=.env` loads `.env` (see package.json scripts); no dotenv needed.
 */

const DEV_JWT_SECRET = 'dev-only-jwt-secret-do-not-use-in-production';
// sha256('zerosignal-dev-only-signing-seed') — public, so never trust it. Only used when NODE_ENV !== 'production'.
const DEV_SIGNING_SEED = '54f2fd3d72f49c775910a7e56d9225b806854e7bb3d2167b60ed9eb175f9c471';

/** Dashboards make it easy to paste a trailing space or surrounding quotes; neither is part of the value. */
const clean = (v) => (v ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();

const toInt = (v, d) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : d;
};

const toBool = (v, d = false) => (v == null || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

const csv = (v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Format `<host>/<dbName>` without ever exposing credentials or query strings. */
export function redactMongoTarget(uri, dbName = '') {
  const host = String(uri ?? '').replace(/^mongodb(?:\+srv)?:\/\//i, '').replace(/^[^@/]*@/, '').split(/[/?]/)[0] || 'unknown-host';
  const targetDb = dbName || 'default';
  return `${host}/${targetDb}`;
}

/**
 * Safety guard for CLI seed / seed:clean operations: refuses to touch `test` or any database
 * whose name does not start with `zerosignal` (unless `allowOverride` is explicitly set).
 */
export function assertSafeSeedDb(dbName, { allowOverride = false } = {}) {
  const name = String(dbName ?? '').trim();
  if (!name || name === 'test' || (!name.startsWith('zerosignal') && !allowOverride)) {
    throw new Error(`Refusing to seed/clean database "${name || '(empty)'}". Expected a "zerosignal*" database (never "test").`);
  }
  return name;
}

/**
 * Build a config object from an env-like map. Exported for tests.
 * @param {Record<string, string|undefined>} [env]
 */
export function loadConfig(rawEnv = process.env) {
  const env = { ...rawEnv };
  for (const k of ['JWT_SECRET', 'ALERT_SIGNING_SEED', 'MONGODB_URI', 'MONGODB_DB_NAME', 'CLIENT_ORIGINS', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'MAIL_API_KEY', 'CRON_SECRET', 'BHASHINI_USER_ID', 'BHASHINI_API_KEY', 'BHASHINI_PIPELINE_ID', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) if (env[k] != null) env[k] = clean(env[k]);
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const warnings = [];

  const jwtSecret = env.JWT_SECRET || (isProd ? '' : DEV_JWT_SECRET);
  const signingSeed = env.ALERT_SIGNING_SEED || (isProd ? '' : DEV_SIGNING_SEED);

  const missing = [];
  if (isProd) {
    if (!env.MONGODB_URI) missing.push('MONGODB_URI');
    if (!jwtSecret) missing.push('JWT_SECRET');
    if (!signingSeed) missing.push('ALERT_SIGNING_SEED');
    if (!env.CLIENT_ORIGINS) missing.push('CLIENT_ORIGINS');
  }
  if (missing.length) {
    throw new Error(`Missing required environment variables for production: ${missing.join(', ')}`);
  }
  if (isProd && jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production');
  if (!/^[0-9a-fA-F]{64}$/.test(signingSeed)) throw new Error(`ALERT_SIGNING_SEED must be exactly 64 hex characters (0-9, a-f), but it has ${signingSeed.length}. Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`);

  if (!env.JWT_SECRET) warnings.push('JWT_SECRET not set — using an insecure development secret.');
  if (!env.ALERT_SIGNING_SEED) warnings.push('ALERT_SIGNING_SEED not set — using an insecure development signing key.');
  if (!env.GROQ_API_KEY && !env.GEMINI_API_KEY) warnings.push('Neither GROQ_API_KEY nor GEMINI_API_KEY is set — AI runs in rule-based fallback mode.');

  const origins = (env.CLIENT_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  // ── mail ──
  const mailProvider = (env.MAIL_PROVIDER || env.MAIL_TRANSPORT || (env.MAIL_API_KEY ? 'resend' : env.SMTP_URL ? 'smtp' : 'console')).toLowerCase();
  if (!['console', 'smtp', 'resend', 'memory'].includes(mailProvider)) throw new Error('MAIL_PROVIDER/MAIL_TRANSPORT must be console, smtp, resend or memory');
  if (mailProvider === 'smtp' && !env.SMTP_URL) throw new Error('MAIL_TRANSPORT=smtp needs SMTP_URL');
  const mailApiKey = env.MAIL_API_KEY || '';
  const defaultMailFrom = mailProvider === 'resend' ? 'ZeroSignal <onboarding@resend.dev>' : 'ZeroSignal <no-reply@localhost>';
  const mailFrom = env.MAIL_FROM || defaultMailFrom;
  const mailSandbox = mailProvider === 'resend' && /@resend\.dev\b/i.test(mailFrom);
  if (mailProvider === 'resend' && !mailApiKey) warnings.push('MAIL_PROVIDER=resend without MAIL_API_KEY — falling back to console logging.');
  if (isProd && mailProvider === 'console') warnings.push('MAIL_TRANSPORT=console in production — password-reset and invite links are only printed to the server log. Set MAIL_PROVIDER=resend or SMTP_URL.');
  if (mailProvider === 'resend' && mailSandbox) warnings.push('MAIL_FROM uses sandbox sender (resend.dev) — Resend restricts sends to the account owner email until a domain is verified.');

  // ── upstash redis (serverless cache, rate limit, idempotency, realtime fan-out) ──
  const upstashUrl = env.UPSTASH_REDIS_REST_URL || '';
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN || '';
  const upstashConfigured = Boolean(upstashUrl && upstashToken);
  if (!upstashConfigured && isProd) warnings.push('UPSTASH_REDIS_REST_URL/TOKEN not set — using bounded in-memory cache and rate limits.');

  // ── cookies (refresh token) ──
  const sameSite = (env.COOKIE_SAMESITE || 'lax').toLowerCase();
  if (!['lax', 'strict', 'none'].includes(sameSite)) throw new Error('COOKIE_SAMESITE must be lax, strict or none');
  if (sameSite === 'none' && !isProd && !toBool(env.COOKIE_SECURE, false)) warnings.push('COOKIE_SAMESITE=none needs HTTPS (Secure cookies); it will not work over plain http.');

  // ── media (streaming) ──
  const media = {
    /** Provider preference order. `simulated` is always appended as the last resort. */
    providers: csv(env.MEDIA_PROVIDERS || 'livekit,hls,simulated'),
    livekit: {
      url: env.LIVEKIT_URL || '',
      apiKey: env.LIVEKIT_API_KEY || '',
      apiSecret: env.LIVEKIT_API_SECRET || '',
      tokenTtlSec: toInt(env.LIVEKIT_TOKEN_TTL_SEC, 3600),
    },
    hls: {
      /** Public base URL where segments are served (CDN/object storage). Empty = serve from this API (dev/demo only). */
      baseUrl: (env.HLS_BASE_URL || '').replace(/\/$/, ''),
      outputDir: env.HLS_OUTPUT_DIR || '',
      ffmpegPath: env.FFMPEG_PATH || 'ffmpeg',
      sourceFile: env.HLS_SOURCE_FILE || '',
    },
    /** Rooms are named from an HMAC of the broadcast id, so they are unguessable. */
    roomSalt: env.MEDIA_ROOM_SALT || jwtSecret,
  };

  return Object.freeze({
    nodeEnv,
    isProd,
    isTest: nodeEnv === 'test',
    port: toInt(env.PORT, 5000),
    mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/zerosignal',
    mongoDbName: env.MONGODB_DB_NAME || 'zerosignal',
    mongoUriConfigured: Boolean(env.MONGODB_URI),
    jwtSecret,
    /** Short-lived access token. (JWT_EXPIRES_IN is honoured as a legacy alias.) */
    accessTokenTtl: env.ACCESS_TOKEN_TTL || env.JWT_EXPIRES_IN || '15m',
    jwtExpiresIn: env.ACCESS_TOKEN_TTL || env.JWT_EXPIRES_IN || '15m',
    signingSeed: signingSeed.toLowerCase(),
    clientOrigins: origins,
    /** Where links in emails point (reset / invite). Defaults to the first allowed client origin. */
    appBaseUrl: (env.APP_BASE_URL || origins[0] || 'http://localhost:5173').replace(/\/$/, ''),
    trustProxy: toInt(env.TRUST_PROXY, 0),
    auth: {
      refreshTtlDays: toInt(env.REFRESH_TTL_DAYS, 30),
      cookieName: 'zs_rt',
      cookieSameSite: sameSite,
      cookieSecure: toBool(env.COOKIE_SECURE, isProd),
      /** OWASP-recommended argon2id baseline; lowered in tests via ARGON2_* only. */
      argon2: { memoryCost: toInt(env.ARGON2_MEMORY_KIB, 19_456), timeCost: toInt(env.ARGON2_TIME_COST, 2), parallelism: 1 },
      lockout: { threshold: toInt(env.LOCKOUT_THRESHOLD, 5), baseMinutes: toInt(env.LOCKOUT_BASE_MINUTES, 1), maxMinutes: toInt(env.LOCKOUT_MAX_MINUTES, 30) },
      resetTtlMinutes: toInt(env.RESET_TTL_MINUTES, 30),
      inviteTtlHours: toInt(env.INVITE_TTL_HOURS, 72),
      auditRetentionDays: toInt(env.AUDIT_RETENTION_DAYS, 365),
    },
    mail: {
      provider: mailProvider,
      transport: mailProvider,
      apiKey: mailApiKey,
      smtpUrl: env.SMTP_URL || '',
      from: mailFrom,
      sandbox: mailSandbox,
    },
    redis: {
      url: upstashUrl,
      token: upstashToken,
      configured: upstashConfigured,
    },
    cronSecret: env.CRON_SECRET || '',
    media,
    groq: {
      apiKey: env.GROQ_API_KEY || '',
      model: env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      timeoutMs: toInt(env.GROQ_TIMEOUT_MS, 8000),
      baseUrl: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY || '',
      model: env.GEMINI_MODEL || 'gemini-2.0-flash',
      timeoutMs: toInt(env.GEMINI_TIMEOUT_MS, 8000),
      baseUrl: env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta',
    },
    bhashini: {
      userId: env.BHASHINI_USER_ID || '',
      apiKey: env.BHASHINI_API_KEY || '',
      pipelineId: env.BHASHINI_PIPELINE_ID || '64392f96daac500b55c543cd',
      ulcaUrl: env.BHASHINI_ULCA_URL || 'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline',
      inferenceUrl: env.BHASHINI_INFERENCE_URL || 'https://dhruva-api.bhashini.gov.in/services/inference/pipeline',
      timeoutMs: toInt(env.BHASHINI_TIMEOUT_MS, 10_000),
      configured: Boolean(env.BHASHINI_USER_ID && env.BHASHINI_API_KEY),
    },
    cloudinary: {
      cloudName: env.CLOUDINARY_CLOUD_NAME || '',
      apiKey: env.CLOUDINARY_API_KEY || '',
      apiSecret: env.CLOUDINARY_API_SECRET || '',
      retentionDays: Math.max(1, toInt(env.MEDIA_RETENTION_DAYS, 30)),
      configured: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
    },
    rateLimit: {
      windowMs: toInt(env.RATE_LIMIT_WINDOW_MS, 60_000),
      max: toInt(env.RATE_LIMIT_MAX, 300),
      authMax: toInt(env.RATE_LIMIT_AUTH_MAX, 20),
      aiMax: toInt(env.RATE_LIMIT_AI_MAX, 20),
    },
    warnings,
  });
}

export const config = loadConfig();
