# ZeroSignal — Project Log & Decisions (`headsup.md`)

Tracks locked decisions, phase progress, change log, files touched, and resume notes.
Plan of record: [zerosignal_implementation_plan.md](zerosignal_implementation_plan.md).

> **Style Lock (Non-Negotiable):** Preserve ZeroSignal's existing visual identity, semantic CSS tokens (`client/src/index.css`), typography, and Light/Dark/System theme system as-is.

---

## Locked Decisions (2026-12-19)

| ID | Topic | Locked Choice |
|---|---|---|
| Q1 | Backend deployment (Phase 6) | **A** — *(SUPERSEDED by v2/Revision 3)* Keep Vercel + Render hybrid |
| Q2 | Public Demo Mode (Phase 3) | **A** — Both: interactive mini-simulator on Hero + One-Click Split-Screen Guest Demo with zero login |
| Q3 | Hero sections (Phase 2) | **All 8 sections** |
| Q4 | Back to Home & `/` access (Phase 1) | **A** — Top-left `← Back to Home` ghost link above auth card + keep logo link + logged-in users can visit `/` |
| Q5 | Animation intensity (Phase 4) | **A** — Subtle & snappy, with `<MotionConfig reducedMotion="user">` |
| Q6 | PWA scope (Phase 5) | **A** — Installable + offline shell + cached alert + prompt update toast + logout cache purge (no Web Push) |
| Q7 | Field-resilience upgrades (Phase 7) | **All 6** — Air-Gapped QR Relay, Offline Ack/"Safe" Queue, Survival Mode, Offline Phrase Packs, Bandwidth Telemetry, Groq→Gemini AI Failover |
| Q8 | Portfolio & UX polish (Phase 8) | **All 4** — Mobile bottom tab bar, `?` shortcuts modal, print/JSON incident report, accessibility panel |
| Q9 | General preferences | Audience = **Both** · Keep CLI-only seeding = **Yes** · Live `/api/health` status badge on Hero = **Yes** |
| R1 | Git workflow | Initialize git (`git init`) and commit baseline in Phase 0; one branch per phase thereafter |
| R2 | Change log file | Create and maintain `headsup.md` from Phase 0 onward |
| R3 | Dual manifest | Keep `theme.js`'s light/dark manifest swap (`manifest.webmanifest` / `manifest-light.webmanifest`) and harden both in Phase 5 |

## Locked Decisions — Revision 3 / v2 (2026-12-20)

| ID | Topic | Locked Choice |
|---|---|---|
| V2-HOST | Hosting *(supersedes Q1)* | Migrate **off Render** to **Full Vercel + Upstash Redis** (`*.vercel.app`, no custom domain). Drop local FFmpeg HLS on serverless production; keep LiveKit + labelled canvas simulation. Archive `render.yaml` as legacy fallback only. |
| V2-MAIL | Email (`Resend`) | `MAIL_PROVIDER=resend` (backward compatible with `MAIL_TRANSPORT`), `MAIL_API_KEY`, `MAIL_FROM=onboarding@resend.dev`. Admin invites, password resets, opt-in CRITICAL digests. Sandbox-safe `403` handling (never crash auth flows; log link server-side + non-sensitive Admin notice). |
| V2-BHASHINI | Bhashini (`BHASHINI_USER_ID`, `BHASHINI_API_KEY`) | Online NMT + Indian-language TTS + optional broadcaster ASR dictation for **EN, TA, HI, TE, ML, KN, BN** (keep bundled offline phrase packs for EN, TA, HI, TE). |
| V2-CLOUDINARY | Cloudinary | Hazard photos / evacuation maps + cached Bhashini TTS audio clips. **Mandatory 30-day retention auto-deletion** (`MediaAsset` + daily Vercel Cron + Admin action + CLI). |
| V2-REDIS | Upstash Redis REST | Distributed rate limiting (`@upstash/ratelimit`), Bhashini/AI response caching, offline ACK idempotency (`setNx`), and serverless real-time event fan-out. |
| V2-AI | Groq + Gemini | Keep Groq → Gemini → Rules failover and extend to `<1 KB` alert distillation and AI Post-Incident Executive Summaries. |
| V2-PWA | PWA Install Visibility | Visible in **both** Hero page and mobile top navbar (`LandingNav.jsx` + `Layout.jsx`), always usable on mobile (native prompt + OS-aware bottom sheet), and **permanently hidden once installed**. |
| V2-GATE | Final Quality Gate | Dedicated app performance optimization pass + flat-config **ESLint** across the entire monorepo (0 errors, 0 warnings). |

---

## Phase Status

| Phase | Scope | Status |
|---|---|---|
| Phase 0 | Baseline audit, record decisions, `headsup.md`, `npm test` + `npm run build`, `git init` + initial commit | Done |
| Phase 1 | Navigation Fix: Back to Home & Auth Polish | Done (`phase-1-auth-nav`) |
| Phase 2 | Expanded Hero / Landing Page (8 sections) | Done (`phase-2-hero-page`) |
| Phase 3 | Accessible Demo Mode & Split-Screen Guest Sandbox | Done (`phase-3-guest-demo`) |
| Phase 4 | Motion System & Fluid Transitions | Done (`phase-4-motion`) |
| Phase 5 | PWA Hardening & Offline Experience | Done (`phase-5-pwa`) |
| Phase 6 | Deployment Optimization & Docs (Vercel + Render Hybrid) | Done (`phase-6-deploy`) |
| Phase 7 | Field-Resilience & Adaptive Upgrades (all 6) | Done (`phase-7-resilience`) |
| Phase 8 | Portfolio & UX Polish Extras + Final Verification | Done (`phase-8-polish`, merged to `main`) |
| Audit | DB Isolation, Seed Guards, Schema/Contract Fixes & Mobile Layering | Done (`audit-db-isolation`, merged to `main`) |
| Final Sweep | First-visit SW guard, Gemini header auth, offlineQueue single-flight, admin Gemini health, QR rAF cleanup | Done (`final-sweep-fixes`, merged to `main`) |
| Final Hygiene | Static lint pass, centralized Gemini defaults, mobile `320px`–`430px` alignment & safe-area pass | Done (`final-lint-cleanup`, merged to `main`) |
| Hero & Sim UX | Remove Hero relay pill, smooth scroll + section animations, restore visual broadcast sim, polish Register/Install buttons, shared PWA install button | Done (`fix-hero-and-sim`, merged to `main`) |
| Deploy Blockers | Restore `bcryptjs@^2.4.3`, Render `singapore` region & `RATE_LIMIT_MAX=1500`, clean-install & prod boot verification | Done (`fix-deploy-blockers`, merged to `main`) |
| Phase 9 (v2) | Infrastructure Backbone: Upstash Redis REST (`@upstash/redis`, `@upstash/ratelimit`) + Resend Email (sandbox-safe `403`, templates) + `CRON_SECRET` + Admin Health | Done (`v2-phase-9-infra`; **31/31 files, 551/551 tests**, build 5.13s) |
| Phase 10B (v2) | Wired `dispatchCriticalDigestAsync()`, `playAlertTts()` + 7-lang offline markers (`Receiver.jsx`), visible **Dictate (15s)** ASR mic (`Composer.jsx`), visible **Generate AI Summary** button & printable card (`Analytics.jsx`) | Done (`v2-phase-10-bhashini-ai`; **34/34 files, 563/563 tests**, build 5.78s) |
| Phase 11A (v2) | Cloudinary v2 SDK, `cloudinary.js` (tier-adaptive URLs, `<= 3.5 MB` MIME validation, 30d TTL tag), `MediaAsset` model, `cleanup.js` + `media:cleanup` CLI, `collectHealth()` row | Done (`v2-phase-11-cloudinary`; **35/35 files, 568/568 tests**, build 4.92s) |
| Phase 11C (v2) | `selectAttachmentUrl()` helper (`mediaDisplay.js`), `OfflineReadinessCard.jsx` mounted in `Settings.jsx`, client unit tests | Done (`v2-phase-11-cloudinary`; **37/37 files, 573/573 tests**, build 7.87s) |
| Phase 11 Step 0 (v2) | Closed UI & broadcast gaps: `attachment.urls` + `altText <= 200` schema & `https://` URL validation, `toWire()` / `safe()` broadcast & API fields, `Composer.jsx` photo picker + `All Clear` toggle, `Receiver.jsx` tier-adaptive `<img>` / suppression notice + `ALL CLEAR` banner, Step 0 tests | Done (`v2-phase-11-cloudinary`; **39/39 files, 580/580 tests**, build 6.47s) |
| Phase 12A (v2) | Shared PWA install store (`isInstalled`, `canNativePrompt`, `platform`, `guideOpen`, `triggerInstall()`, `subscribeDisplayModeChange`), unified OS-aware **Install Guide Bottom Sheet** (`PwaManager.jsx`), Hero CTA + PWA strip (`Landing.jsx`), mobile navbar `Install` buttons (`LandingNav.jsx` + `Layout.jsx`) auto-hidden when installed, real component tests (`pwa.ui.test.jsx`) | Done (`v2-phase-12-pwa`; **40/40 files, 585/585 tests**, build 6.43s) |
| Phase 12B (v2) | Mobile PWA head/CSS polish (`mobile-web-app-capable`, `apple-mobile-web-app-*`, `overscroll-behavior-y: contain`, `env(safe-area-inset-top)`), `sw.js` v3 bounded LRU media cache (max 20, skips `Range`/`206`/`no-store`/`private`/`/api/*`), Screen Wake Lock (`wakeLock.js` + `Receiver.jsx` toggle on active `CRITICAL`), unit tests (`phase12B.test.js`) | Done (`v2-phase-12-pwa`; **41/41 files, 591/591 tests**, build 6.79s) |
| Phase 13A (v2) | Expanded Hero sections: 7-language `speechSynthesis` showcase + live Ed25519 tamper sandbox (`MultilingualTamperShowcase.jsx`), tier payload breakdown + interactive AI/Delivery failover stack map (`TierAndFailoverSections.jsx`), accessible Engineering FAQ accordion (`EngineeringFaq.jsx`), real DOM tests (`landingHero.test.jsx`) | Done (`v2-phase-13-hero-motion`; **42/42 files, 595/595 tests**, build 6.92s) |
| Phase 13B (v2) | Reactive `useMotionDisabled()` (`prefers-reduced-motion` + `MutationObserver` on `data-survival`), Hero `useScroll`/`useSpring` progress bar, draggable `drag="y"` Install Guide Bottom Sheet (`PwaManager.jsx`), `layoutId` pills + `whileTap`, `speechSynthesis.cancel()` on switch/unmount, clear WebCrypto fallback note, tests (`phase13BMotion.test.jsx`) | Done (`v2-phase-13-hero-motion`; **43/43 files, 598/598 tests**, build 8.19s) |
| Phase 14A (v2) | Serverless foundation + fix-ups: cached Mongoose pool (`server/src/db.js`), outer Express DB middleware before `createApp()` routes + `trust proxy = 1` + `config.media.hls` disabled on Vercel (`server/src/serverless.js`), Vercel entrypoint (`api/index.js`), root `vercel.json` (`/api/*` rewrite, `sw.js` `no-store`, daily Cron `0 3 * * *`), `/api/cron/cleanup-media` fail-closed tests (`vercelServerless.test.js`) | Done (`v2-phase-14-vercel`; **44/44 files, 603/603 tests**, build 5.28s) |
| Phase 14B (v2) | Serverless realtime transport + fix-ups: Upstash Redis atomic `INCR` cursor + memory fallback (`realtimeBus.js`), awaited `publishRealtimeEvent` (`alert:received`, `alert:superseded`) in `createEmergencyMessage()`, bounded SSE + JSON cursor-poll `/api/realtime/events` (`app.js`), client `createSseSocketShim()` + named SSE listeners (`alert:received`, `alert:superseded`, `broadcast:status`) in `socket.js`/`realtimeAdapter.js`, tests (`realtimeBus.test.js`, `realtimeAdapter.test.js`) | Done (`v2-phase-14-vercel`; **46/46 files, 609/609 tests**, build 7.35s) |
| Phase 14C (v2) | `createEmergencyMessage()` `io: null` + bus-rejection resilience tests (`realtimeBus.test.js`), Full Vercel + Upstash Redis + MongoDB Atlas deployment docs & env matrix (`docs/DEPLOY.md`, `README.md`) | Done (`v2-phase-14-vercel`; **46/46 files, 610/610 tests**, build 5.12s) |
| Phase 15A-1 (v2) | Root ESLint flat config (`eslint.config.js`) with strict `shared/`/`server/`/`client/`/`tests/` boundaries + `"lint": "eslint . --max-warnings 0"` in `package.json`; fixed all `shared/` & `server/` lint issues (`sanitize.js` targeted disable, `errors.js`, `bootstrap.js`, `admin.js`, `accountRepos.js`, `security.test.js`) | Done (`v2-phase-15-optimize-lint`; `shared`+`server`+`api` **0 errors, 0 warnings**; **46/46 files, 610/610 tests**, build 5.31s) |
| Phase 15A-2a (v2) | Mechanical `client/src/` ESLint cleanup: `Composer.jsx` (`usePreset` → `applyPreset`), `ActivityLog.jsx` & `OfflineReadinessCard.jsx` (`no-useless-assignment`), `FeedLog.jsx` (`no-unused-vars`), and all 10 `react-refresh/only-export-components` warnings (`authContextValue.js`, `demoAction.js`, `networkPresets.js`, `formatKbps.js`, `ThemedToaster.jsx`, `Receiver.jsx`) | Done (`v2-phase-15-optimize-lint`; **0 warnings**, **17 `react-hooks/*` errors** held for 15A-2b; **46/46 files, 610/610 tests**, build 7.90s) |
| Phase 15A-2b (v2) | **Phase 15A complete (0 lint errors, 0 warnings)**: Batch 15A-2b-1 (`AlertList.jsx`, `Receiver.jsx`, `QualityPlayer.jsx`, `useMediaPlayback.js`, `wakeLock.js`, `Demo.jsx`, `AuthContext.jsx`) + Batch 15A-2b-2 (`CommandPalette.jsx`, `IngestPanel.jsx`, `QrRelayModal.jsx`, `Replay.jsx`, `Admin.jsx`, `Analytics.jsx`, `Dashboard.jsx`) | Done (`v2-phase-15-optimize-lint`; **0 errors, 0 warnings** across entire monorepo; **46/46 files, 610/610 tests**) |
| Phase 15B (v2) | **Phase 15 complete**: 15B-1 (`.lean()` on `media.js` Broadcast lookup, isolated `<ConnectedClock />` in `Receiver.jsx`, verified lazy `hls.js`/`livekit`/`charts` chunks) + 15B-2 (`VITE_REALTIME_TRANSPORT` in `client/.env.example`, `isSafeHttpsUrl()` Cloudinary cloud-name scoping + tests, `docs/DEPLOY.md` Atlas `0.0.0.0/0` & `CRON_SECRET` curl check; branch ready for final review/merge) | Done (`v2-phase-15-optimize-lint`; **0 errors, 0 warnings**; **46/46 files, 611/611 tests**) |

---

## Change Log

### Phase 0 — Baseline & Hygiene (2026-12-19)
- Recorded locked decisions Q1–Q9 and R1–R3 in `zerosignal_implementation_plan.md`.
- Created `headsup.md`.
- Installed locked dependencies with `npm ci` (430 packages; exit 0).
- Baseline verification (no app code changed):
  - `@zerosignal/shared`: 4/4 files, 106/106 passed.
  - `@zerosignal/server`: 13/14 files, 292/293 passed. Pre-existing failure: `server/tests/db.test.js:280` (`streaming.note` contains `"local/demo use only"`, failing `not.toMatch(/seed|demo/i)`).
  - `@zerosignal/client`: 6/6 files, 117/117 passed (includes 72 WCAG AA contrast checks).
  - `npm run build`: passed in 7.08s (`client/dist`).
- Initialized git repository and committed baseline on `main`.

### Phase 1 — Navigation Fix: Back to Home & Auth Polish (2026-12-19, branch `phase-1-auth-nav`)
- Added top-left subtle ghost `← Back to Home` link (`min-h-11`, `ArrowLeft` icon, existing theme tokens and `:focus-visible` ring) in `client/src/components/AuthShell.jsx`, covering `/login`, `/register`, `/forgot-password`, `/reset-password`, and `/setup-account`. Kept the `<Logo />` link to `/` (`min-h-11`).
- Ensured `primaryBtn` (`AuthShell.jsx`) and `Forgot password?` link (`client/src/pages/Login.jsx`) meet `≥44px` (`min-h-11`) mobile touch target size.
- Added explicit `aria-live="polite"` to the account lockout countdown (`role="status"`) in `Login.jsx`; `FormError` already uses `role="alert"`.
- Verified `/` remains accessible when authenticated (`Landing.jsx` does not redirect away).
- Checked client tests (117/117 passed) and client build (`client/dist`).

### Phase 2 — Expanded Hero / Landing Page (2026-12-19, branch `phase-2-hero-page`)
- Modularized landing page into `client/src/components/landing/LandingNav.jsx`, `InteractiveTierPreview.jsx`, and `LandingSections.jsx`, composed by `client/src/pages/Landing.jsx`.
- Implemented all 8 locked sections strictly reusing ZeroSignal's semantic tokens, `.glass` panels, typography, and Light/Dark/System theme system:
  1. Sticky public navbar with backdrop blur, `<ThemeToggle />`, responsive mobile menu, and Sign In / Register / Open app links.
  2. Hero section with live `/api/health` relay status pill, headline, subhead, CTAs, and auto-sweeping `<SignalLadder />`.
  3. Interactive bandwidth/loss/latency sliders + presets wired directly to `@zerosignal/shared` (`computeInstantTier`, `signalHealthScore`, `formatBandwidth`, `DEFAULT_CONFIG`).
  4. 4-step "How ZeroSignal works" pipeline.
  5. 6-card feature deep-dive grid with honest status badges (`Live`, `Live · Groq → Rules`, `Phase 7` for QR Relay).
  6. Real vs. Simulated transparency matrix.
  7. System architecture overview & tech stack strip.
  8. Use-case scenarios (Cyclone landfall, Rural dead zones, Congested event networks) & footer with `<ThemeToggle />`.
- Verified `npm run test -w client` (117/117 passed) and `npm run build` (7.39s).

### Phase 3 — Accessible Demo Mode & Split-Screen Guest Sandbox (2026-12-19, branch `phase-3-guest-demo`)
- Created `client/src/lib/guestSandbox.js`: zero-backend scenario runner using `@zerosignal/shared` (`decide`, `predictDegradation`, `applyPreemptive`, `signalHealthScore`, `buildCompactAlert`, `compactSize`, `canonicalize`) and ephemeral in-browser WebCrypto Ed25519 signer/verifier with graceful fallback.
- Created `client/src/pages/GuestSandbox.jsx` (`/sandbox`, lazy-loaded public route): side-by-side Broadcaster + Receiver view, persistent `"Simulated Demo · Runs locally in your browser"` banner, Play/Pause/Step/Reset 5-step auto-pilot, tamper-payload rejection check, and offline cached alert fallback.
- Wired Hero primary CTA (`Landing.jsx`) and navbar `Try Demo` link (`LandingNav.jsx`) to `/sandbox`; kept `/demo` server-backed for logged-in broadcasters/admins.
- Added `client/tests/guestSandbox.test.js` (4 tests covering initial tiers, degradation/offline transitions, `<1 KB` compact alert sizing, and Ed25519 sign/verify/tamper rejection).
- Verified `npm run test -w client` (121/121 passed) and `npm run build` (6.75s).

### Phase 4 — Fluid Animations, Transitions & Motion System (2026-12-19, branch `phase-4-motion`)
- Created `client/src/lib/motion.js` centralizing `EASE_SNAPPY`, `SPRING_PILL`, `VIEWPORT_ONCE`, `pageVariants`, `listContainer`, and `listItem` (150–240ms eases).
- Created `client/src/components/PageSkeleton.jsx` geometry-matched skeleton loader for lazy route fallbacks.
- Wrapped app root in `<MotionConfig reducedMotion="user">` with `AnimatePresence mode="wait"` route transitions in `App.jsx` (shell routes grouped so the navbar stays mounted while `<Outlet />` transitions smoothly).
- Added shared `layoutId` spring active pills on desktop nav links (`Layout.jsx`) and scoped per-instance `layoutId` pills on `ThemeToggle.jsx`.
- Added staggered `whileInView` (`viewport={{ once: true, amount: "some" }}`) entrances on the Hero pipeline and feature grid (`LandingSections.jsx`).
- Verified `npm run test -w client` (121/121 passed) and `npm run build` (5.92s).

### Phase 5 — PWA Hardening & Offline Experience (2026-12-19, branch `phase-5-pwa`)
- Hardened both `client/public/manifest.webmanifest` and `client/public/manifest-light.webmanifest` (per R3) with `id`, `categories`, app shortcuts (`Try Demo` `/sandbox`, `Last Alert` `/receiver`, `Dashboard` `/dashboard`), and separate `any` / `maskable` icon entries.
- Updated `client/public/sw.js` to v2 with separate `zerosignal-shell-v2` and `zerosignal-runtime-v2` caches, prompt-based updates (removed immediate `skipWaiting()`; handles `SKIP_WAITING` and `PURGE_RUNTIME` messages), stale-while-revalidate for `/api/alerts/public-key` only, and strict exclusion of all other `/api/*` and `/socket.io/*` requests.
- Updated `client/vercel.json` to serve `/sw.js`, `/manifest.webmanifest`, and `/manifest-light.webmanifest` with `Cache-Control: public, max-age=0, must-revalidate`.
- Added `client/src/lib/pwa.js` (`isStandalone`, `isIosSafari`, `purgeRuntimeCaches`, `registerServiceWorker`) and `client/src/components/PwaManager.jsx` (offline banner, persistent `"New version available — Reload"` toast, `beforeinstallprompt` install pill, iOS `"Share → Add to Home Screen"` modal, hidden in standalone).
- Wired `purgeRuntimeCaches()` into `AuthContext.jsx` on logout/expiry/cross-tab sign-out and user switch.
- Added `client/tests/pwa.test.js` (4 tests); verified `npm run test -w client` (125/125 passed) and `npm run build` (4.73s).

### Phase 6 — Deployment Optimization & Verification (2026-12-19, branch `phase-6-deploy`)
- Audited `render.yaml`, `client/vercel.json`, and `server/src/config/env.js`: verified `TRUST_PROXY=1`, `COOKIE_SAMESITE=lax`, `COOKIE_SECURE` defaulting to `isProd`, strict `CLIENT_ORIGINS` CORS allowlist (never `*`), and `Cache-Control: public, max-age=0, must-revalidate` on `/sw.js`, `/manifest.webmanifest`, and `/manifest-light.webmanifest`.
- Added passive Socket.IO status events (`socketEvents`) in `client/src/lib/socket.js` and a non-blocking `<RelayStatusBanner />` in `client/src/components/Layout.jsx` that displays `"Waking real-time relay…"` after 2.5 s (or immediately on attempt ≥2).
- Updated `docs/DEPLOY.md` with the current Render host note, PWA cache/update headers section, production verification checklist, and optional future migration path to Full Vercel + Upstash Redis.
- Verified `npm run test -w client` (125/125 passed), `server/tests/hostingFixes.test.js` (3/3 passed), and `npm run build` (4.67s).

### Phase 7 — Field-Resilience & Adaptive Upgrades (2026-12-19, branch `phase-7-resilience`)
- **AI failover (Groq → Gemini → rules):** Added `server/src/services/gemini.js`, updated `server/src/services/ai.js`, `server/src/config/env.js`, `server/src/index.js`, `server/.env.example`, `render.yaml`, and `docs/DEPLOY.md` (preserving existing usage-tracking contract).
- **Air-Gapped QR Relay:** Added `client/src/lib/qrRelay.js` (`ZS1:` base64url signed bundle codec + offline Ed25519 verify), `client/src/components/QrRelayModal.jsx` (QR code render via `qrcode` + camera `BarcodeDetector` / paste fallback), and declared `qrcode` in `client/package.json`.
- **Offline Ack / "Safe / Need Help" Queue:** Added `client/src/lib/offlineQueue.js` (IndexedDB queue with sequential auto-flush).
- **Offline Emergency Phrase Packs:** Added `client/src/lib/phrasePacks.js` (EN/TA/HI/TE pre-bundled directives).
- **Low-Battery / Survival Mode & Bandwidth Telemetry:** Added `client/src/components/ResilienceBar.jsx`, CSS `html[data-survival="on"]` rules in `client/src/index.css`, and integrated into `client/src/pages/Receiver.jsx`. Updated `LandingSections.jsx` badges to `Live`.
- Added unit tests `client/tests/resilience.test.js` (3 tests) and `server/tests/aiFailover.test.js` (4 tests). Verified client tests (128/128), server AI tests (43/43), and production build (5.03s).

### Phase 8 — Portfolio & UX Polish Extras + Final Verification (2026-12-19, branch `phase-8-polish`)
- Added mobile bottom tab bar (`md:hidden`) in `Layout.jsx` with `env(safe-area-inset-bottom)`, `min-h-11` targets, and `layoutId="zs-mobile-nav-pill"`.
- Added `?` keyboard shortcuts cheat-sheet modal (`client/src/components/ShortcutsModal.jsx`, Esc-dismissible) wired into `Layout.jsx`.
- Extended `client/src/lib/prefs.js`, `client/src/index.css`, and `client/src/pages/Settings.jsx` with dedicated Accessibility card (`textScale`: Default/Large/Extra large, Easy read/high contrast mode, Reduce motion override).
- Verified existing Print/PDF & JSON incident report export in `Analytics.jsx` (added `flex-wrap` and `min-h-10` targets).
- Fixed pre-existing `server/tests/db.test.js:280` failure by changing `server/src/services/media/hls.js` `streaming.note` from `"local/demo use only"` to `"local development only"`.
- Synced `package-lock.json` for `client/package.json` (`qrcode`).
- Updated `README.md` and `zerosignal_implementation_plan.md`.
- Final verification: `npm test` **28/28 files, 531/531 passed** (`shared` 106/106, `server` 297/297, `client` 128/128); `npm run build` passed in 9.08s.

### Post-Merge Audit — DB Isolation, Schema/Contract Fixes & Mobile Layering (2026-12-19, branch `audit-db-isolation`)
- **DB isolation:** Added `MONGODB_DB_NAME` (default `zerosignal`), `redactMongoTarget()`, and `assertSafeSeedDb()` in `server/src/config/env.js`. Passed `{ dbName: config.mongoDbName }` to `mongoose.connect()` in `server/src/index.js`, `seed/run.js`, and `seed/createAdmin.js`. Logged `<host>/<dbName>` without credentials. Added `config.mongoUriConfigured` guard in `createAdmin.js`.
- **Seed safety:** Tightened `marked` in `seed/index.js` from `{ seedBatchId: { $exists: true } }` to `{ seedBatchId: SEED_BATCH_ID }`, and guarded `cleanSeed()` / `runSeed()` against `test` or non-`zerosignal*` databases.
- **Model enums (Gemini failover fix):** Added `'gemini'` to `translationShape.source`, `emergencyMessageSchema.aiMeta.source`, and `aiUsageSchema.source` in `server/src/models/index.js`.
- **Receiver/ResilienceBar contract & Survival Mode wiring:** Fixed `Receiver.jsx` to read `state.metrics`, `state.alerts`, and `state.cached`, call `client.respond(id, 'RECEIVED' | 'SAFE' | 'NEED_HELP')` (mapping `ACK` → `RECEIVED` in `ResilienceBar.jsx` and `offlineQueue.js`), and wire `onSurvivalChange` to `ReceiverPanel media={!survivalMode}` to genuinely pause video transport.
- **Mobile & keyboard polish:** Lifted `PwaManager` install pill (`bottom-20 md:bottom-4`) and `JudgeHUD` (`bottom-20 md:bottom-3`) above the mobile bottom tab bar, updated `<main>` bottom padding to `pb-[calc(5.5rem+env(safe-area-inset-bottom))]`, switched `body` `overflow-x: hidden` → `overflow-x: clip`, added `Escape` handlers to `QrRelayModal`, `PwaManager` iOS modal, and `CommandPalette`, and added `?` to `JudgeHUD` shortcuts.
- **Dead dep cleanup:** Removed unused `bcryptjs` from `server/package.json` and synced `package-lock.json`.
- **Tests:** Added `server/tests/dbIsolation.test.js` (4 tests); updated `render.yaml`, `server/.env.example`, `docs/DEPLOY.md`, `README.md`, and `zerosignal_implementation_plan.md`. Verified `npm test` **29/29 files, 535/535 passed** (`shared` 106/106, `server` 301/301, `client` 128/128) and `npm run build` (5.51s).

### Final Sweep Fixes (2026-12-19, branch `final-sweep-fixes`)
- **SW first-visit reload guard (`client/src/lib/pwa.js`):** Captured `hadController` before registering the `controllerchange` listener so first-visit `clients.claim()` never triggers an unnecessary page reload.
- **Gemini header auth (`server/src/services/gemini.js`):** Moved the API key from the `?key=...` query parameter into the `x-goog-api-key` request header.
- **Offline queue single-flight & private-mode handling (`client/src/lib/offlineQueue.js`, `client/src/components/ResilienceBar.jsx`):** Added a per-store `WeakMap` single-flight guard to `flushPendingAcks()`, handled missing/blocked IndexedDB opens cleanly (`onblocked` + `try/catch`), and caught queue rejections gracefully in `ResilienceBar.jsx`.
- **Admin health Gemini surfacing (`server/src/routes/admin.js`):** Derived `groq.configured` from `config.groq.apiKey` (not combined `ai.enabled`), surfaced `gemini: { configured, model }` alongside `groq` in `collectHealth()`, and updated `groq.note` accurately without `demo`/`sample`/`test` wording.
- **QR camera animation frame cleanup (`client/src/components/QrRelayModal.jsx`):** Stored the `requestAnimationFrame` ID in `rafIdRef` and canceled it cleanly in `stopCamera()`.
- **Unit tests:** Added tests for first-visit SW controller guard (`client/tests/pwa.test.js`), Gemini `x-goog-api-key` header and `collectHealth()` Gemini status (`server/tests/aiFailover.test.js`), `gemini` assertion in `server/tests/db.test.js`, and `offlineQueue` single-flight flush (`client/tests/resilience.test.js`).
- **Verification:** `npm test` **29/29 files, 539/539 passed** (`shared` 106/106, `server` 303/303, `client` 130/130); `npm run build` passed in 6.32s.

### Final Lint, Config & Mobile Hygiene Pass (2026-12-19, branch `final-lint-cleanup`)
- **Static lint & dead-code audit:** Confirmed zero ESLint configs installed, no invalid JSX attributes or unsafe sinks, no stray `debugger`/`TODO`/`FIXME`/`Phase` leftovers, and no unused source files across `shared/src`, `server/src`, and `client/src`.
- **Hardcoded config cleanup (`server/src/services/gemini.js`):** Removed duplicate `'gemini-2.0-flash'` and base URL defaults so they live solely in `server/src/config/env.js` (matching `groq.js`). Confirmed zero hardcoded production URLs or DB names in runtime code.
- **Mobile (`320px`–`430px`) alignment, overflow & stacking fixes:**
  - `client/src/components/IngestPanel.jsx`: Wrapped the publish-health `<table>` in `overflow-x-auto`.
  - `client/src/components/PwaManager.jsx`: Changed the offline banner from `sticky top-0 z-50` to `relative z-30` (never overlaps the sticky header or `z-50` modals), constrained the install pill with `left-4 right-4 sm:left-auto sm:max-w-xs` + `env(safe-area-inset-bottom)`, and added `max-h-[90dvh] overflow-y-auto` to the iOS install modal card.
  - `client/src/components/JudgeHUD.jsx`: Updated bottom offset to `bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-3`.
  - `client/src/components/Layout.jsx` & `client/src/pages/GuestSandbox.jsx`: Tightened mobile header padding/gaps and added `shrink-0`/`whitespace-nowrap` so controls never clip or wrap at `320px`.
  - `client/src/components/QrRelayModal.jsx` & `client/src/components/ShortcutsModal.jsx`: Added `max-h-[90dvh] overflow-y-auto` to modal cards, `min-w-0` to headings, and `min-h-11 min-w-11` touch targets on close buttons.
  - `client/src/components/ResilienceBar.jsx`: Bumped mobile action button targets to `min-h-11 sm:min-h-10` and changed `ml-auto` to `sm:ml-auto`.
  - `client/src/pages/Admin.jsx`: Added `flex-wrap sm:flex-nowrap`, `min-w-0`, `break-words`, and `shrink-0` to `HealthRow` so long detail strings wrap cleanly on narrow screens.
- **Verification:** `npm test` **29/29 files, 539/539 passed** (`shared` 106/106, `server` 303/303, `client` 130/130); `npm run build` passed in 5.00s.

### Hero & Sim UX Polish (2026-12-19, branch `fix-hero-and-sim`)
- **Hero relay pill removed (`client/src/pages/Landing.jsx`):** Removed the `API relay online` / `Waking real-time relay…` status pill and `/api/health` fetch from the Hero page (server `/api/health` and authenticated `Layout.jsx` `RelayStatusBanner` remain intact).
- **Smooth scroll & section entrance animations (`client/src/index.css`, `LandingNav.jsx`, `InteractiveTierPreview.jsx`, `LandingSections.jsx`):** Added `scroll-behavior: smooth` and a subtle `:target` arrival pulse guarded by `prefers-reduced-motion: no-preference`, added the `Simulator` (`#simulator`) link in `LandingNav.jsx`, and applied consistent `whileInView` / `VIEWPORT_ONCE` entrance animations across all anchored Hero sections.
- **Visual broadcast simulation restored (`InteractiveTierPreview.jsx`, `GuestSandbox.jsx`):** Embedded the existing client-side Canvas `<QualityPlayer />` (720p → 480p → 240p → audio waveform → verified text → offline cache) into both the Hero interactive preview and the split-screen Guest Sandbox receiver panel.
- **Button contrast & shared PWA install state (`LandingNav.jsx`, `PwaManager.jsx`, `Landing.jsx`, `client/src/lib/pwa.js`):** Standardized `Register` and redesigned the floating `Install ZeroSignal` card with crisp icon/label/button/dismiss spacing (`bg-primary text-on-primary`, `min-h-11` targets), extracted shared `createPwaInstallStore` / `usePwaInstall()`, and added a persistent Hero `Install app` button (with native prompt, iOS guide, and desktop hint modal fallback) that hides once installed.
- **Unit tests:** Added `createPwaInstallStore` tests in `client/tests/pwa.test.js`.
- **Verification:** `npm test` **29/29 files, 540/540 passed** (`shared` 106/106, `server` 303/303, `client` 131/131); `npm run build` passed in 7.74s.
- **Follow-up browser-check fixes (same branch `fix-hero-and-sim`):**
  - **Custom themed `<Select />` (`client/src/components/Select.jsx`):** Replaced all 13 native `<select>` elements across `Composer.jsx` (4), `Replay.jsx` (1), `Admin.jsx` (2), `Analytics.jsx` (1), `Dashboard.jsx` (1), `Demo.jsx` (1), `Receiver.jsx` (2), and `Register.jsx` (1) with an accessible listbox dropdown using ZeroSignal semantic tokens, single `focus-visible` ring, rotating chevron, flip-up positioning, keyboard navigation, Indic script rendering, and `min-h-11` mobile targets.
  - **Shared `<NetworkControls />` (`client/src/components/NetworkControls.jsx`):** Extracted presets, Bandwidth/Loss/Latency sliders, threshold caption, and Health/Hysteresis/warning readout from `InteractiveTierPreview.jsx` and wired them directly into `GuestSandbox.jsx` (`/sandbox`) alongside `<QualityPlayer />` (zero duplicated logic; `/demo` keeps its server-backed Socket.IO script flow).
  - **Matched `Sign in` / `Register` sizing (`client/src/components/landing/LandingNav.jsx`):** Standardized both buttons to identical height (`h-9` desktop, `min-h-11` mobile menu), border box (`border-line` vs `border-transparent`), padding, font size, and line height.
  - **Tests:** Added `client/tests/select.test.jsx` covering `<Select />` interactions, Indic labels, keyboard navigation, disabled state, and `NetworkControls` shared helpers.
  - **Verification:** `npm test` **30/30 files, 544/544 passed** (`shared` 106/106, `server` 303/303, `client` 135/135); `npm run build` passed in 9.52s.

### Deploy Blockers & Render Config (2026-12-19, branch `fix-deploy-blockers`)
- **Restored `bcryptjs@^2.4.3` (`server/package.json`, `package-lock.json`):** `server/src/services/auth/passwords.js` and `server/tests/accounts.test.js` still import `bcryptjs` for legacy bcrypt → argon2id upgrades; earlier local runs had passed only due to a stale `node_modules/bcryptjs` folder.
- **Render config (`render.yaml`):** Added `region: singapore` (closest to India) and `RATE_LIMIT_MAX=1500` (visitors share Vercel proxy IPs).
- **Docs (`docs/DEPLOY.md`, `server/.env.example`, `README.md`):** Documented `RATE_LIMIT_MAX=1500`, noted that operators should verify and override `GROQ_MODEL` / `GEMINI_MODEL` with active model IDs for their own keys, and softened the unverified `"Vercel Functions supports native WebSockets as of Oct 2026"` claim.
- **Clean-install verification (fresh clone, zero stale `node_modules`):** `npm ci` (430 packages) → `npm test` **30/30 files, 544/544 passed** (`shared` 106/106, `server` 303/303, `client` 135/135) → `npm run build` passed in 8.72s.
- **Render production install & boot check:** `npm ci --omit=dev --workspace=shared --workspace=server` (171 packages) → booted cleanly with `ZeroSignal API + Socket.IO listening on :10000 (production); AI Groq off / Gemini off` (zero `ERR_MODULE_NOT_FOUND`).


## 2026-12-25: Vercel stage 1 fixes
- Admin health no longer returns 500 (serverless `stats()`).
- Broadcast page no longer goes blank; added an error screen with Reload.
- Service worker `clone` errors fixed (shell cache v4).
- Receivers only accept their own broadcast's alerts and get recent ones on join.
- Not yet on Vercel: receiver presence, acknowledgements, delivery status, network control, quality tiers.

Decisions (2026-12-25): stay on Vercel only and rebuild realtime; finish mesh, SMS, HUD, HLS/LiveKit; splash and reload use filling signal bars (navy/cyan).

Files changed: server/src/serverless.js, server/src/services/realtimeBus.js, client/public/sw.js, client/src/lib/socket.js, client/src/lib/receiverClient.js, client/src/components/ErrorBoundary.jsx (new), client/src/main.jsx, client/tests/realtimeAdapter.test.js, client/tests/phase12B.test.js.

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
- Added `server/src/services/healthErrors.js` with secret/email sanitization and wired it into Bhashini, Cloudinary, Resend/SMTP mail, LiveKit, `routes/admin.js`, and `Admin.jsx`.
- Added optional `?broadcastId=<id>` server-side filtering on `/api/realtime/events` and passed it from `client/src/lib/socket.js` replay.
- Added `document.hidden` guards + `visibilitychange` refresh for `Admin.jsx` (5s), `useOps.js` (8s), and `socket.js` presence heartbeat (5s).
- Added `server/tests/healthErrors.test.js` (7 tests) and `server/tests/presence.test.js` (3 tests, `MongoMemoryServer`).
