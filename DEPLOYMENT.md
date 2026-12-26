# ZeroSignal Deployment Guide (Vercel Full-Stack)

ZeroSignal deploys as a unified **Vercel** project:
- **Frontend (`client/dist`)**: React + Vite PWA served from Vercel's CDN with SPA rewrites and Service Worker headers (`vercel.json`).
- **Backend (`/api/*`)**: Express control plane wrapped by `api/index.js` → `server/src/serverless.js`, backed by **MongoDB Atlas**, **Upstash Redis** (SSE fan-out, rate limiting, cache, idempotency), **Cloudinary** (hazard photo uploads), **Bhashini** (TTS/translation), **Groq / Gemini** (AI analysis with rule-based fallback), and **Resend** (password reset & invite emails).

---

## 1. Vercel Project Settings & Workspace Behavior

Configure the Vercel project with these exact settings (matching `vercel.json`):

| Setting | Value |
| :--- | :--- |
| **Root Directory** | `.` (repository root) |
| **Framework Preset** | `Vite` |
| **Install Command** | `npm ci` |
| **Build Command** | `npm run build -w client` |
| **Output Directory** | `client/dist` |
| **Node.js Version** | `>= 20` (`package.json` `engines.node`) |

### Why Root Directory `.` and `npm ci` Matter
1. **npm Workspaces (`shared`, `server`, `client`)**: Both `@zerosignal/client` and `@zerosignal/server` depend on `@zerosignal/shared` (`"*"`). Setting Root Directory to `.` lets `npm ci` hoist and link all workspace packages together.
2. **Build `devDependencies`**: `client/package.json` places `vite`, `@vitejs/plugin-react`, `tailwindcss`, and `@tailwindcss/vite` in `devDependencies`. Vercel runs `npm ci` with `NODE_ENV` unset during the install/build phase, so `devDependencies` are installed for `npm run build -w client` to succeed. (Do **not** pass `--omit=dev` or `--production` in Install Command.)
3. **Serverless Function (`/api/*`)**: `vercel.json` rewrites `/api/:path*` to `/api/index.js`, which imports `getServerlessApp` from `../server/src/serverless.js`. Because Root Directory is `.`, Vercel bundles `@zerosignal/server` and `@zerosignal/shared` dependencies into the serverless function automatically.

---

## 2. Environment Variable Checklist

Set all variables in **Vercel Project → Settings → Environment Variables**.
> **Security rule:** Never prefix backend secrets with `VITE_`. Only `VITE_*` variables are inlined into `client/dist` at build time.

### A. Required Backend Variables (Production)
`server/src/config/env.js` throws on startup in `NODE_ENV=production` if any of these are missing or invalid:

| Variable | Notes |
| :--- | :--- |
| `NODE_ENV` | `production` (set automatically by Vercel) |
| `MONGODB_URI` | MongoDB Atlas SRV connection string (`mongodb+srv://...`). Ensure Atlas Network Access allows `0.0.0.0/0` for Vercel's dynamic IPs. |
| `JWT_SECRET` | **Min 32 characters.** Used to sign access/refresh tokens. |
| `ALERT_SIGNING_SEED` | **Exactly 64 hex chars** (`32` bytes) for Ed25519 alert signing. Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CLIENT_ORIGINS` | Comma-separated allowed CORS origins, e.g. `https://your-app.vercel.app` (no trailing slash). |

### B. Recommended / Feature Backend Variables (Backend-Only)
| Service | Variable(s) | Behavior if Unset |
| :--- | :--- | :--- |
| **MongoDB** | `MONGODB_DB_NAME` | Defaults to database in `MONGODB_URI` |
| **Upstash Redis** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | **Required for multi-instance SSE (`/api/realtime/events`), distributed rate limits, and idempotency.** Falls back to bounded in-memory store if unset. |
| **Cron** | `CRON_SECRET` | `/api/cron/cleanup-media` returns `503` if unset; requires `Authorization: Bearer <CRON_SECRET>`. Vercel Cron sends this automatically when configured. |
| **Resend (Mail)** | `MAIL_PROVIDER=resend`, `MAIL_API_KEY`, `MAIL_FROM` | Falls back to console logging if `MAIL_API_KEY` is unset. Without a verified domain, `MAIL_FROM` defaults to `ZeroSignal <onboarding@resend.dev>` (sandbox mode). |
| **Cloudinary** | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Hazard photo uploads disabled/unavailable. |
| **Bhashini** | `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID` | TTS / regional translation unavailable. |
| **AI (Groq / Gemini)** | `GROQ_API_KEY`, `GEMINI_API_KEY` | Runs in deterministic rule-based fallback mode if both are unset. |
| **LiveKit (Optional)** | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Media falls back to HLS / simulated provider (`MEDIA_PROVIDERS`). |
| **Cookies (Cross-Origin)** | `COOKIE_SAMESITE` (`lax`/`strict`/`none`), `COOKIE_SECURE` | Defaults to `lax`. |

### C. Client Build-Time Variables (`VITE_*`)
These are safe to expose in the browser bundle:

| Variable | Value on Unified Vercel | Notes |
| :--- | :--- | :--- |
| `VITE_REALTIME_TRANSPORT` | `sse` | Forces SSE (`/api/realtime/events`) instead of Socket.IO on serverless. |
| `VITE_API_URL` | *(empty / omit)* | Uses same-origin `/api/*` via `vercel.json` rewrite. |
| `VITE_SOCKET_URL` | *(empty / omit)* | Not used when `VITE_REALTIME_TRANSPORT=sse`. |

---

## 3. Step-by-Step Git Push, Deploy & Smoke Tests

### Step 1: Merge & Push `main`
Ensure your local `main` branch is at the verified HEAD (e.g. `v2-phase-15-optimize-lint`) and push to your Git remote:
```bash
git checkout -B main
git push -u origin main
```

### Step 2: Deploy on Vercel
1. Import the repository in Vercel with **Root Directory = `.`** (Vercel will read `vercel.json` automatically).
2. Add the environment variables from Section 2.
3. Trigger a production deployment (and redeploy if you added `VITE_*` variables after the first build).

### Step 3: Production Smoke-Test Commands
Replace `https://<your-app>.vercel.app` and `<CRON_SECRET>` with your values:

1. **Health check:**
   ```bash
   curl -i https://<your-app>.vercel.app/api/health
   ```
   Expect `200 OK`.

2. **SSE Realtime stream (`/api/realtime/events`):**
   ```bash
   curl -N -H "Accept: text/event-stream" https://<your-app>.vercel.app/api/realtime/events
   ```
   Expect `200 OK` with `Content-Type: text/event-stream` and periodic heartbeat/events. Start a broadcast in the Operator Dashboard and confirm `broadcast:status` (`LIVE` → `ENDED`) updates the Receiver view.

3. **Cron endpoint auth (`/api/cron/cleanup-media`):**
   ```bash
   # Unauthenticated -> 401
   curl -i https://<your-app>.vercel.app/api/cron/cleanup-media

   # Wrong token -> 401
   curl -i -H "Authorization: Bearer wrong-token" https://<your-app>.vercel.app/api/cron/cleanup-media

   # Valid token -> 200 (or 503 if CRON_SECRET is unset)
   curl -i -H "Authorization: Bearer <CRON_SECRET>" https://<your-app>.vercel.app/api/cron/cleanup-media
   ```

4. **Password reset (`/api/auth/forgot-password`) with Resend:**
   ```bash
   curl -i -X POST https://<your-app>.vercel.app/api/auth/forgot-password \
     -H "Content-Type: application/json" \
     -d '{"email":"user@example.com"}'
   ```
   Expect a graceful `200` response even if Resend is in `onboarding@resend.dev` sandbox mode (which restricts delivery to the Resend account owner's email until a custom domain is verified).

---

## 4. Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| **`vite: command not found`** during build | `NODE_ENV=production` was set in build env or `--omit=dev` was used in Install Command, skipping `client/package.json` `devDependencies`. | Keep Install Command as `npm ci` and do not set `NODE_ENV=production` as a build-time override that skips `devDependencies`. |
| **Cannot find module `@zerosignal/shared`** | Vercel Root Directory was set to `client` or `server` instead of `.`. | Set Vercel **Root Directory** to `.`. |
| **`500` on `/api/*` immediately after deploy** | Missing/invalid required prod env var (`MONGODB_URI`, `JWT_SECRET` < 32 chars, `ALERT_SIGNING_SEED` != 64 hex chars, or `CLIENT_ORIGINS`). | Check Vercel Function Logs for the exact `loadConfig` error message and fix the env var. |
| **`504` / Mongoose `ServerSelectionError`** | MongoDB Atlas IP Access List blocks Vercel's dynamic egress IPs. | Add `0.0.0.0/0` in MongoDB Atlas → Network Access. |
| **Receiver misses `LIVE`/`ENDED` or alerts in SSE mode** | `VITE_REALTIME_TRANSPORT=sse` not set at build time, or `UPSTASH_REDIS_REST_URL`/`TOKEN` missing. | Set `VITE_REALTIME_TRANSPORT=sse` + Upstash Redis vars, then **redeploy** so Vite rebuilds `client/dist`. |
| **`/api/cron/cleanup-media` returns `503`** | `CRON_SECRET` is not set in Vercel Environment Variables. | Add `CRON_SECRET` in Vercel and redeploy. |


## 2026-12-25: Vercel stage 1 fixes
- Admin health no longer returns 500 (serverless `stats()`).
- Broadcast page no longer goes blank; added an error screen with Reload.
- Service worker `clone` errors fixed (shell cache v4).
- Receivers only accept their own broadcast's alerts and get recent ones on join.
- Not yet on Vercel: receiver presence, acknowledgements, delivery status, network control, quality tiers.

## 2026-12-25: stage 2a
- Page switching no longer waits for an exit animation (likely cause of blank pages).
- Relay banner only shows when the connection stays down.
- Mobile header: Settings replaces the duplicate menu; theme switch lives in Settings.
- Solid popups (shortcuts, Ctrl+K); role dropdown spacing.
- Installed app: zoom, long-press and pull-to-refresh disabled.
- Admin: live Groq/Gemini model list (`GET /api/admin/models`).
- Decided: LiveKit for live media, drop HLS, SMS and mesh as labelled simulations (not built yet).
- Pending: receiver presence/acks, simulation labels, splash/reload, icon, offline news.
- Files: Layout.jsx, Admin.jsx, admin.js, socket.js, index.css, main.jsx, lib/appShell.js (new).

## 2026-12-25: stage 2b
- Vercel: receiver list, received / safe / need-help replies (refresh every few seconds).
- Signal-bar splash; unclipped Android icon (`icon-maskable.png`).
- Pending: delivery ticks, network control, quality tiers, simulation labels, LiveKit, HLS removal, themed reload/update button, admin panels, offline news (proposed: NDMA SACHET, not confirmed).
- Files: routes/presence.js (new), app.js, socket.js, useOps.js, ActivityLog.jsx, index.html, manifests.

## 2026-12-25: stage 2c
- Default Groq model is now `openai/gpt-oss-120b` (llama-3.3-70b-versatile shut down 2026-08-16). A `GROQ_MODEL` env var overrides it.
- Settings: "Update app" button with signal-bar screen.
- Files: env.js, .env.example, groq.js, Settings.jsx.

## 2026-12-25: stage 2d
- On Vercel the media chain is LiveKit then simulated (HLS removed there).
- Official NDMA SACHET alerts on the Receiver page, saved for offline use (`GET /api/news`).
- Admin: today's summary (`GET /api/admin/today`).
- Simulation-only notice on Broadcast and Demo.
- Pending: provider last error, storage cleanup preview, offline cold start check; HLS code not yet deleted.
- Files: news.js, news.test.js, OfficialNews.jsx (new), app.js, admin.js, serverless.js, Admin.jsx, Layout.jsx, Receiver.jsx.

## 2026-12-25: stage 2e
- System health shows the last Groq and Gemini error (kept 7 days).
- Storage cleanup shows file count and size and asks before deleting.
- Pending: live delivery ticks, network control, quality tiers, mesh/SMS, HLS code removal.
- Files: ai.js, admin.js, Admin.jsx.

## 2026-12-25: stage 3 (Vercel realtime)
- Delivery status, sent-alert list, remote network controls and quality tiers work by polling.
- SMS and mesh relay are SIMULATED on the receiver.
- Pending: HLS code kept (used by local development and tests); four-receiver Demo and offline cold start not verified.
- Files: serverlessSim.js, serverlessSim.test.js (new), socket.js, presence.js, useOps.js, Layout.jsx, realtimeAdapter.test.js.

## 2026-12-25: stage 4
- Default limits: 1500 requests and 100 AI calls per minute (env vars override).
- Offline opening: cached basic profile and visited screens.
- Installed app: themed reload button; autocomplete off on non-sign-in fields (Chrome may still show its bar).
- Tab, button and option transitions.
- Pending: last error for Bhashini, Cloudinary and mail; performance pass.
- Files: env.js, AuthContext.jsx, sw.js, appShell.js, Layout.jsx, index.css.

## 2026-12-26: Stage 8 verification & hardening
- System health now records and displays sanitized 7-day last errors for Bhashini, Cloudinary, Resend/SMTP mail, and LiveKit alongside Groq and Gemini (`server/src/services/healthErrors.js`).
- `/api/realtime/events` supports optional `?broadcastId=<id>` server-side filtering (used by receiver replay in `client/src/lib/socket.js`).
- Background polling pauses when `document.hidden` and refreshes immediately on `visibilitychange` (`Admin.jsx`, `useOps.js`, `socket.js` presence heartbeat).
- Added route and unit test suites: `server/tests/healthErrors.test.js` and `server/tests/presence.test.js`.
- Verified live endpoints on `https://zerosignals.vercel.app` (`/api/health` 200 DB up, `/api/alerts/public-key` 200 Ed25519, `/api/news` 200, `/api/admin/*` 401, `/api/cron/cleanup-media` 401 unauthenticated).
- Pending manual checks: Vercel env vars (`GROQ_MODEL`, `CRON_SECRET`), real Resend inbox delivery, phone PWA/offline cold start, LiveKit video call, and authenticated `CRON_SECRET` 200 run.

## Native App Releases (GitHub Actions)

`.github/workflows/release-native-apps.yml` builds and publishes signed Android APKs and Windows x64 bundles automatically whenever a tag matching `v*` is pushed (or via manual **Run workflow** dispatch with a version input).

### Required GitHub Actions Secrets (Android Signing)

Add these 4 repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Description |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded contents of your release `.jks` keystore (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.jks"))` on Windows, or `base64 -w0 release.jks` on Linux/macOS). |
| `ANDROID_KEYSTORE_PASSWORD` | Password for the `.jks` keystore (`storePassword`). |
| `ANDROID_KEY_ALIAS` | Alias name of the signing key inside the keystore (`keyAlias`). |
| `ANDROID_KEY_PASSWORD` | Password for the signing key (`keyPassword`). |

Generate a new release keystore (one-time, keep it backed up offline — never commit it):

```powershell
keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias zerosignal
```

All signing artifacts (`*.jks`, `*.keystore`, `*.p12`, `*.b64`, `mobile/android/key.properties`) are strictly ignored in `.gitignore`.

### Cutting a Release
Once the 4 secrets are configured:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions will:
1. Run `flutter pub get`, `flutter analyze`, and `flutter test` on `ubuntu-latest`.
2. Decode the signing secrets into `mobile/android/app/release.jks` + `mobile/android/key.properties`, build `ZeroSignal-v1.0.0-android.apk`, compute its SHA-256 checksum, and delete the signing files in an `if: always()` cleanup step.
3. Build the Windows x64 release bundle on `windows-latest`, archive it as `ZeroSignal-v1.0.0-windows-x64.zip`, and compute its SHA-256 checksum.
4. Publish both artifacts and `.sha256` files to GitHub Releases via `softprops/action-gh-release@v2`.
