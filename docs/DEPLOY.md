# Deploying ZeroSignal on Full Vercel + Upstash Redis + MongoDB Atlas

Single source of truth for deploying ZeroSignal as a **single-project Full Vercel (`*.vercel.app`, no custom domain)** app with **Upstash Redis** and **MongoDB Atlas**.

> **Legacy note:** `render.yaml` and `client/vercel.json` remain in the repo as legacy artifacts from the earlier Render+Vercel hybrid setup. For Full Vercel, deploy from the **repository root** using root `vercel.json` and `api/index.js`.

---

## 1. Vercel Project Settings

| Setting | Value |
|---|---|
| **Root Directory** | **`.` (repository root)** — required so `vercel.json`, `api/index.js`, `shared/`, `server/`, and `client/` all resolve |
| **Install Command** | `npm ci` (configured in `vercel.json`) |
| **Build Command** | `npm run build -w client` (configured in `vercel.json`) |
| **Output Directory** | `client/dist` (configured in `vercel.json`) |
| **Cron** | Daily `0 3 * * *` → `/api/cron/cleanup-media` (configured in `vercel.json`) |

- `/api/*` routes to `api/index.js` (`server/src/serverless.js`) with `trust proxy = 1` and cached Mongoose connection pooling.
- Local FFmpeg HLS is automatically disabled on serverless (`VERCEL=1` / `SERVERLESS=1`); **LiveKit** + labelled canvas simulation remain active.
- Upload payloads are capped at `<= 3.5 MB` (under Vercel's `4.5 MB` serverless body limit).
- Realtime delivery auto-switches to **SSE + JSON cursor-poll** (`/api/realtime/events`) on `*.vercel.app` (or when `VITE_REALTIME_TRANSPORT=sse`), while local `npm run dev` keeps Socket.IO.

---

## 2. Environment Variables

All secrets are **backend-only** (never prefix secrets with `VITE_`).

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | **yes** | Atlas SRV string ending with `/zerosignal` |
| `MONGODB_DB_NAME` | recommended | `zerosignal` (prevents falling back to shared `test` DB) |
| `JWT_SECRET` | **yes** | 32+ char hex secret for HS256 access tokens |
| `ALERT_SIGNING_SEED` | **yes** | 64-hex Ed25519 seed (never rotate unless invalidating prior alerts) |
| `CLIENT_ORIGINS` | **yes** | Exact `https://<your-app>.vercel.app` origin (no trailing `/`) |
| `APP_BASE_URL` | recommended | Same `https://<your-app>.vercel.app` URL for email links |
| `UPSTASH_REDIS_REST_URL` | **yes (prod)** | Upstash Redis REST URL for rate limiting, cache, ACK idempotency, and SSE event log |
| `UPSTASH_REDIS_REST_TOKEN` | **yes (prod)** | Upstash Redis REST token |
| `CRON_SECRET` | **yes (prod)** | Fail-closed `Authorization: Bearer <CRON_SECRET>` for `/api/cron/cleanup-media` |
| `MAIL_PROVIDER` | optional | `resend` (or `console` / `smtp`) |
| `MAIL_API_KEY` | optional | Resend API key |
| `MAIL_FROM` | optional | `onboarding@resend.dev` (sandbox mode: non-account emails return `403`, handled gracefully without leaking `/forgot-password` existence) |
| `BHASHINI_USER_ID`, `BHASHINI_API_KEY` | optional | Bhashini Indic NMT/TTS/ASR (`EN/TA/HI/TE/ML/KN/BN`) |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | optional | AI triage & executive summary failover (`Groq → Gemini → Rules`) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | optional | Tier-adaptive hazard photos & cached TTS audio (30-day TTL) |
| `COOKIE_SAMESITE`, `COOKIE_SECURE`, `TRUST_PROXY` | preset | `lax`, `true` (prod), `1` |
| `VITE_REALTIME_TRANSPORT` | optional | Client-only: `sse` or `socket` (auto-detects `sse` on `*.vercel.app`) |

## MongoDB Atlas Network Access (Serverless)

Vercel Functions use dynamic egress IPs. In MongoDB Atlas **Network Access**, add `0.0.0.0/0` to the IP Access List (and rely on strong SCRAM credentials + TLS).

## Manual `CRON_SECRET` Verification

```bash
# Without or with wrong token -> expects 401 (or 503 if CRON_SECRET is unset)
curl -i https://<your-app>.vercel.app/api/cron/cleanup-media

# With valid Bearer token -> expects 200
curl -i -H "Authorization: Bearer $CRON_SECRET" https://<your-app>.vercel.app/api/cron/cleanup-media
```
