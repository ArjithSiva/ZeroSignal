# ZeroSignal — Audit, Decisions & Implementation Plan (Revision 2)

Written for the Antigravity agent. Source of truth for the ZeroSignal monorepo (`client/` React+Vite+Tailwind, `server/` Node+Express+Socket.IO+Mongoose, `shared/` adaptive engine & types).
Owner: Arjith. Usage: **personal project + portfolio showcase.** Built with clean seams, honest real-vs-simulated labels, and a documented upgrade path.

> **Revision 2 (2026-12-19).** Updated §2.1 with Vercel's native WebSocket / Socket.IO support (GA Oct 2026) + Upstash Redis option alongside Render and always-on containers. Added high-impact field-resilience & portfolio features: Real Air-Gapped QR Relay (offline Ed25519 verify), Offline Acknowledgment & "Safe / Need Help" Queue, Low-Battery / Survival Mode, Offline Emergency Phrase Packs, Live Bandwidth Savings Telemetry, Multi-Provider AI Failover (Groq → Gemini → Rule-Based), and One-Click Split-Screen Guest Demo.
>
> **Revision 3 / v2 (2026-12-20).** Supersedes Q1: migrating **off Render** to **Full Vercel + Upstash Redis** (`*.vercel.app`, no custom domain). Adds **Phase 9** (Upstash Redis REST + Resend Email with sandbox-safe `403` handling), **Phase 10** (Bhashini Indic NMT/TTS/ASR for EN/TA/HI/TE/ML/KN/BN + `<1 KB` distillation + AI Executive Summary), **Phase 11** (Cloudinary tier-adaptive media + cached TTS + mandatory 30-day auto-deletion), **Phase 12** (Mobile PWA install UX in Hero + mobile top navbar, auto-hidden when installed), **Phase 13** (Expanded Hero + fluid motion/bottom-sheets), **Phase 14** (Full Vercel + Upstash Redis migration + daily Cron), and **Phase 15** (ESLint flat-config + bundle/performance optimization + final gate).
>
> **Post-Merge Audit (2026-12-19, `audit-db-isolation`).** Added explicit `MONGODB_DB_NAME` (`zerosignal`) DB isolation, `assertSafeSeedDb()` seed safety guards, `'gemini'` Mongoose schema enums, `Receiver`/`ResilienceBar` contract & Survival Mode media-pause wiring, mobile bottom-bar overlap fixes, modal `Escape` handlers, and removed unused `bcryptjs`.

> **Style Lock (Non-Negotiable):** Preserve the existing ZeroSignal visual identity, color tokens, typography, and Light/Dark/System theme system as-is. Do not restyle existing screens unasked. Enhance smoothness through motion, transitions, loading states, and micro-interactions — not a redesign.

---

## 0. Agent operating rules (read first, obey always)

1. **Findings first, code second.** Work one phase at a time. At the end of each phase, stop, summarise what changed, list files touched, note how it was verified, and wait for the owner to say "go" for the next phase.
2. **Ask before guessing.** Section 3 lists open questions. Do not start any phase whose questions are still unanswered.
3. **Preserve the website style.** Every new section (expanded Hero page, Demo Mode banner, Back-to-Home link, PWA install card, QR modal, Survival Mode bar) must reuse the exact CSS variables, Tailwind tokens, borders, radii, and Light/Dark/System theme tokens already in `client/`.
4. **Recommendation + alternatives.** When proposing UI or architecture choices, present 2–3 options with a clear recommendation and wait for approval.
5. **Follow saved decisions.** Once a question in Section 3 is answered, treat it as locked.
6. **Honest Real vs. Simulated labelling.** Never present simulated network metrics, canvas video, or rule-based AI fallbacks as real live data. Always show provenance badges.
7. **Docs on every change.** Update `README.md` and maintain `headsup.md` (decisions, change log, file list, resume notes) and `docs/DEPLOY.md`.
8. **One git branch per phase**, commit after each task, never push to `main` without owner go-ahead.
9. **Never commit secrets.** All signing keys (`ALERT_SIGNING_SEED`), `JWT_SECRET`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and `LIVEKIT_API_SECRET` remain backend-only.

---

## 1. Current Baseline (from README.md)

ZeroSignal already has strong foundations that we will **keep and build on**:
- Monorepo with `shared/` pure logic (adaptive engine, hysteresis, trend predictor, Ed25519 compact alert format, geo helpers, tier-to-media-layer mapping).
- Real security: argon2id, 15m in-memory access token + 30d rotating `httpOnly` refresh cookie, TOTP 2FA, audit trail, rate limiting, zod validation.
- Real Ed25519 alert signing with browser-side WebCrypto verification and IndexedDB offline caching.
- `MediaTransport` abstraction (LiveKit WebRTC, FFmpeg HLS test pattern, labelled canvas simulation).
- Command palette (`Ctrl/⌘ K`), Judge Mode HUD (`Alt J`), Auto-pilot Demo walkthrough (broadcaster/admin only), and Light/Dark/System themes with WCAG AA tests.

**Gaps & New Features targeted in this plan:**

| # | Gap / Feature | Priority | Phase |
|---|---|---|---|
| G1 | No "Back to Home" button on `/login` (and `/register` / `/forgot-password`), trapping users who want to return to the public Hero page. | 🔴 High | Phase 1 |
| G2 | Public Hero / landing page before login is minimal and doesn't deeply showcase the adaptive engine, real-vs-simulated honesty, architecture, or live interactive preview. | 🔴 High | Phase 2 |
| G3 | Demo Mode is gated behind broadcaster/admin login; visitors need a zero-setup Demo Mode & One-Click Split-Screen Broadcaster+Receiver sandbox from the Hero page. | 🔴 High | Phase 3 |
| G4 | Fluidity & transitions can be elevated to match EduMind AI (route `AnimatePresence`, spring `layoutId` active pills, staggered list entrances, zero blank states). | 🟠 Medium | Phase 4 |
| G5 | PWA installability, offline shell, iOS manual install sheet, update prompt toast, and strict cache isolation on logout need formalizing/hardening. | 🟠 Medium | Phase 5 |
| G6 | Deployment strategy: Render + Vercel hybrid vs. Full Vercel (native Socket.IO + Upstash Redis) vs. Always-on free container. | 🟠 Medium | §2.1 / Phase 6 |
| G7 | Field-resilience & adaptive upgrades: Air-Gapped QR Relay, Offline Ack/"Safe" Queue, Low-Battery Survival Mode, Offline Phrase Packs, Bandwidth Telemetry, Groq+Gemini AI Failover. | 🟠 Medium | Phase 7 |
| G8 | Portfolio & UX polish: mobile bottom tab bar, keyboard shortcut modal (`?`), print/PDF incident report, accessibility panel. | 🟡 Polish | Phase 8 |

---

## 2. Feasibility Analysis & Technical Findings

### 2.1 Backend Deployment: Render Hybrid vs. Full Vercel (2026 Update)

With **Vercel Functions' native WebSocket and Socket.IO support (GA Oct 2026)**, a full Vercel backend is now technically viable for ZeroSignal—**with specific architectural trade-offs**:

- **300-second connection limit (Hobby):** Every WebSocket closes when the function reaches its `maxDuration`, so the Socket.IO client must auto-reconnect and resubscribe cleanly.
- **WebSocket-only transport:** Configure Socket.IO client with `transports: ["websocket"]` (no HTTP long-polling across unshared serverless instances).
- **External pub/sub required:** Because connections pin to individual function instances, broadcasting alerts across rooms requires **Upstash Redis** (`@socket.io/redis-adapter`).
- **No local FFmpeg / HLS:** Serverless functions still cannot run persistent FFmpeg transcoding or serve local `.m3u8`/`.ts` segments from disk. Live media must use **LiveKit** (external SFU, where Vercel only mints tokens) + your labelled canvas simulation.

| Option | Architecture | Cold Start | Socket.IO & Media | Migration Effort |
|---|---|---|---|---|
| **A. Current Hybrid (Vercel + Render)** | Vercel (`client/`) + Render (`server/` + `shared/`) | ~50–60 s after 15m idle (Render free) | Full Socket.IO + LiveKit + FFmpeg HLS work as-is | **None** (already wired) |
| **B. Full Vercel + Upstash Redis** | Two Vercel projects (`client/`, `server/`) + Upstash Redis | ~1–2 s (no 15m sleep) | Native Socket.IO (300 s auto-reconnect + Redis fan-out); LiveKit + simulated canvas only (no local FFmpeg) | **Medium** (Redis adapter + reconnect hardening) |
| **C. Vercel + Always-On Free Container** | Vercel (`client/`) + e.g. Northflank free Sandbox | Minimal / always-on within sandbox limits | Full persistent Socket.IO + FFmpeg HLS without 300 s drops | **Low** (Dockerfile deploy) |

**Recommendation:**
- Pick **Option B (Full Vercel + Upstash Redis)** if eliminating Render's 60-second cold start for recruiters is top priority and you are fine dropping local FFmpeg HLS in favor of LiveKit + canvas simulation.
- Pick **Option A (Current Hybrid)** or **Option C** if you want to keep local FFmpeg HLS and avoid Redis/reconnect refactoring—and pair it with the **client-side Hero simulator & Demo Mode** so the landing experience is still instant while the backend wakes.

### 2.2 Why ZeroSignal can feel as fluid as EduMind AI (without changing style)

1. **Shared motion primitives:** Centralize `framer-motion` spring/easing constants, `layoutId` active navigation pills, `AnimatePresence mode="wait"` route transitions, and staggered card entrances (`listMotion` / `itemMotion`).
2. **Respect `prefers-reduced-motion`:** Wrap the app root in `<MotionConfig reducedMotion="user">`.
3. **Zero blank states:** Geometry-matched skeleton loaders on Dashboard, Analytics, and Admin; optimistic UI on alert acknowledgments; instant client-side transitions in the Hero Demo sandbox.
4. **Dynamic viewport units (`100dvh`)** and `overflow-x: clip` to prevent mobile address-bar jumps.
5. **Route-level code splitting:** Lazy-load heavy pages (Analytics charts, Media Ingest, Admin, Demo) with `React.lazy` + Suspense skeletons.

### 2.3 Out-of-Scope / Rejected Ideas (Keep Scope Focused)
- **Real carrier SMS gateways:** Paid, region-restricted, compliance-heavy — keep SMS clearly labelled as simulated.
- **True Bluetooth / Wi-Fi Direct mesh:** Not reliably supported in standard mobile browsers — use the **Air-Gapped QR Relay** instead for real phone-to-phone offline transfer.
- **Full offline map tiles:** Multi-hundred-MB storage footprint breaks lightweight PWA caching — keep the lightweight stylized plot.

---

## 3. Open Questions for the Owner (Answer Before Starting Phases)

Fill in your choice next to **ANSWER** (or discuss with Antigravity before starting each phase). **Bold = recommended.**

**Q1 — Backend Deployment Strategy** (Phase 6)
- A. **Keep Current Hybrid (Vercel client + Render API)** + instant client-side Hero/Demo Mode + graceful "Waking real-time relay…" UI
- B. **Full Vercel (client + server) + Upstash Redis** (native Socket.IO with 300 s auto-reconnect; drop local FFmpeg HLS, keep LiveKit + canvas sim)
- C. **Vercel client + Always-On Free Container** (e.g., Northflank Dockerfile deploy)
ANSWER: **A (LOCKED 2026-12-19)** — Keep Vercel + Render hybrid with instant client-side Hero/Demo and a "Waking real-time relay…" UI.

**Q2 — Public Demo Mode Access & Scope** (Phase 3)
- A. **Both: (1) Client-side interactive mini-simulator on the Hero page, AND (2) One-Click Split-Screen Guest Demo (Broadcaster + Receiver side-by-side) accessible from Hero without login**
- B. Keep `/demo` behind login only, add a one-click "Demo Guest" sign-in on `/login`
- C. Client-side interactive simulator on the Hero page only
ANSWER: **A (LOCKED 2026-12-19)** — Both: interactive mini-simulator on Hero + One-Click Split-Screen Guest Demo (Broadcaster + Receiver) with zero login.

**Q3 — Expanded Hero Page Sections** (Phase 2) — multi-select
- [x] Hero headline + value prop + "Try Demo Mode" / "Sign In" CTAs
- [x] Interactive bandwidth/loss/latency slider + live tier-switch preview (`720p → 480p → 240p → Audio → Text → Cached`) using `@zerosignal/shared`
- [x] "How ZeroSignal Works" 4-step visual pipeline
- [x] Feature grid (Adaptive Engine, Ed25519 Offline Verify, Air-Gapped QR Relay, Multilingual Alerts, AI Failover, Audit Trail)
- [x] Real vs. Simulated transparency matrix
- [x] Architecture diagram & tech stack strip
- [x] Use-case scenarios (Cyclone landfall, rural dead zones, congested event networks)
- [x] Footer with quick links (Sign In, Register, Architecture, GitHub)
ANSWER: **All 8 sections (LOCKED 2026-12-19)**.

**Q4 — Navigation & "Back to Home" Button** (Phase 1)
- Placement on `/login`, `/register`, `/forgot-password`:
  - A. **Top-left subtle ghost link (`← Back to Home`) above the auth card, matching existing theme tokens**
  - B. ZeroSignal logo at top of card clicks to `/` + small text link below form
  - C. Persistent minimal public top navbar on auth pages
- Allow logged-in users to visit `/` (Hero page) without logging out? **Yes** / No
ANSWER: **A (LOCKED 2026-12-19)** — Top-left `← Back to Home` ghost link above auth card + keep logo link + logged-in users can visit `/`.

**Q5 — Animation Intensity** (Phase 4)
- A. **Subtle & snappy (EduMind-style: 150–300ms eases, spring nav pill, staggered cards, smooth route cross-fade, reduced-motion safe)**
- B. Minimal (CSS transitions only, no Framer Motion)
- C. Expressive (scroll-linked hero animations + richer micro-interactions)
ANSWER: **A (LOCKED 2026-12-19)** — Subtle & snappy, with `<MotionConfig reducedMotion="user">`.

**Q6 — PWA Scope** (Phase 5)
- A. **Installable app (Android WebAPK + iOS Add to Home Screen guide) + offline app shell + cached last verified alert + update toast + strict logout cache wipe (no push notifications yet)**
- B. Same as A + Web Push notifications for CRITICAL emergency alerts
- C. Keep existing service worker as-is
ANSWER: **A (LOCKED 2026-12-19)** — Installable + offline shell + cached alert + prompt update toast + logout cache purge (no Web Push).

**Q7 — Field-Resilience & Adaptive Upgrades** (Phase 7) — multi-select
- [x] **Real Air-Gapped QR Relay** (share compact <1 KB Ed25519-signed alert as QR + camera scan & verify offline)
- [x] **Offline Acknowledgment & "Safe / Need Help" Queue** (IndexedDB queue that auto-flushes on reconnect)
- [x] **Low-Battery / Survival Mode Toggle** (locks Text/Audio tier, disables animations, simplifies UI)
- [x] **Offline Emergency Phrase Packs** (pre-bundled core directives in EN/TA/HI/TE)
- [x] **Live Bandwidth Savings & Payload Telemetry** (e.g., 720p vs. 640-byte packet + sparkline)
- [x] **Multi-Provider AI Failover** (Groq → Gemini → labelled rule-based classifier)
ANSWER: **All 6 upgrades (LOCKED 2026-12-19)**.

**Q8 — Portfolio & UX Polish Extras** (Phase 8) — multi-select
- [x] Mobile bottom tab bar on small viewports (`≤760px`) while keeping sidebar on desktop
- [x] Keyboard shortcuts cheat-sheet modal (`?`) alongside `Ctrl/⌘ K`
- [x] Exportable Post-Incident Report (Print/PDF stylesheet + JSON)
- [x] Accessibility preferences panel (text size, high contrast, reduced motion toggle in Settings)
ANSWER: **All 4 extras (LOCKED 2026-12-19)**.

**Q9 — ZeroSignal Specific Preferences** (General)
- Primary target audience for the Hero page: **Recruiters / Hackathon Judges** / General Users / Both?
- Keep existing `SEED_ON_BOOT` / CLI-only seeding rules unchanged? **Yes** / No
- Show a "Live System Status" badge on the Hero page (pinging `/api/health`)? Yes / No
ANSWER: **LOCKED (2026-12-19)** — Audience = Both · Keep CLI-only seeding = Yes · Live `/api/health` status badge on Hero = Yes.

**Repo Decisions (R1–R3, LOCKED 2026-12-19)**
- **R1 (Git):** Initialize git (`git init`) and commit the baseline in Phase 0; one branch per phase thereafter.
- **R2 (`headsup.md`):** Create `headsup.md` in Phase 0 and keep it updated.
- **R3 (Dual manifest):** Keep `theme.js`'s light/dark manifest swap (`manifest.webmanifest` / `manifest-light.webmanifest`) and harden both in Phase 5.

---

## 4. Phase 1 — Navigation Fix: Back to Home & Auth Polish (Prereq: Q4)

- [x] **1.1** Add `← Back to Home` control to `/login`, `/register`, and `/forgot-password` per Q4, using existing theme tokens and focus-visible rings.
- [x] **1.2** Ensure the Hero route `/` is accessible even when authenticated (show a "Go to Dashboard" button instead of forcibly redirecting away from `/`, so users can revisit the landing page anytime).
- [x] **1.3** Verify keyboard navigation (Tab order, Enter submit, Escape closes modals) and mobile touch target size (`≥44px`).
- [x] **1.4** Audit auth error/lockout states to ensure they remain accessible (`role="alert"`, `aria-live="polite"`) without altering the existing card layout.

**Accept:** From `/login`, `/register`, or `/forgot-password`, clicking `Back to Home` reliably returns to `/` with smooth transition; logged-in users can also visit `/` without losing their session.

---

## 5. Phase 2 — Expanded Hero / Landing Page (Prereq: Q3, Q9)

All sections strictly inherit existing CSS variables, Tailwind classes, typography, and Light/Dark/System theme support.

- [x] **2.1** Modularize the public landing page (`client/src/pages/Landing.jsx` + `client/src/components/landing/*`).
- [x] **2.2** **Top public navbar** (sticky, backdrop blur, existing theme toggle, links to Features / Architecture / Demo / Sign In / Register).
- [x] **2.3** **Hero section:** Strong headline ("When networks fail, information shouldn't."), concise subhead explaining adaptive delivery, primary CTA (`Try Interactive Demo`), secondary CTA (`Sign In` / `Go to Dashboard`), and optional live status pill.
- [x] **2.4** **Interactive Bandwidth & Tier Preview:** Drag bandwidth/loss/latency sliders powered directly by `@zerosignal/shared` adaptive engine logic. Watch the tier badge transition live across `720p → 480p → 240p → Audio → Text (<1 KB) → Cached` with live hysteresis and plain-language engine reason.
- [x] **2.5** **How It Works pipeline:** Visual 4-step flow (Ingest & Classify → Adaptive Engine → Ed25519 Sign & Retry → Verify & Cache Offline).
- [x] **2.6** **Feature deep-dive grid:** Cards covering Adaptive Engine + Hysteresis, Ed25519 Offline Verification, Air-Gapped QR Relay, Multilingual Alerts (EN/TA/HI/TE), AI Failover, Real Media (LiveKit/HLS), and Audit/Security.
- [x] **2.7** **Real vs. Simulated matrix:** Clean table directly echoing the README honesty table, reinforcing engineering credibility.
- [x] **2.8** **Use-case scenarios & Architecture overview:** Concise cards for emergency scenarios + clean SVG/component architecture flow.
- [x] **2.9** **Footer:** Project credits, quick navigation, theme toggle, and disclaimer noting simulated network metrics.

**Accept:** Zero horizontal overflow at 320px; WCAG AA contrast passes in both Light and Dark modes; interactive slider uses real `@zerosignal/shared` thresholds with zero hardcoded duplicates.

---

## 6. Phase 3 — Accessible Demo Mode & Split-Screen Sandbox (Prereq: Q2)

- [x] **3.1** **Instant Client-Side Sandbox:** Wire a zero-backend scenario runner using `@zerosignal/shared` so visitors can launch Demo Mode immediately from the Hero page — even if the backend is sleeping or offline.
- [x] **3.2** **One-Click Split-Screen Guest Demo:** Side-by-side **Broadcaster + Receiver** view where a visitor can trigger a cyclone alert, degrade bandwidth, and watch the receiver drop to compact signed text and verify the Ed25519 signature in under 15 seconds without creating an account.
- [x] **3.3** **Guided Auto-Pilot Walkthrough:** Play / Pause / Step / Reset with plain-language captions covering: (1) 4 receivers joining at varied bandwidths, (2) degrading link triggering predictive step-down, (3) CRITICAL alert dropping to compact signed text, (4) Ed25519 tamper check rejecting a modified payload, (5) offline cached alert fallback.
- [x] **3.4** **Honest Banner:** Subtle, persistent `"Simulated Demo · Runs locally in your browser"` badge (never touches real MongoDB records or admin routes).
- [x] **3.5** **Seamless Upgrade:** Logged-in broadcasters/admins retain full server-backed Demo capabilities.

**Accept:** A recruiter visiting the deployed URL clicks "Try Demo Mode" and experiences the full adaptive alert workflow in under 1 second with zero login friction and zero backend side effects.

---

## 7. Phase 4 — Fluid Animations, Transitions & Motion System (Prereq: Q5)

- [x] **4.1** Centralize motion primitives (`client/src/lib/motion.js`): shared easing curve, spring config, `pageVariants`, `listContainer`, `listItem`, and `pillTransition`.
- [x] **4.2** Wrap the app root in `<MotionConfig reducedMotion="user">`.
- [x] **4.3** Add `AnimatePresence mode="wait"` route transitions so switching between Hero, Login, Dashboard, Demo, and Analytics feels seamless instead of snapping.
- [x] **4.4** Add shared-element `layoutId` spring pills on the active sidebar/navbar links, theme toggle switch, and filter tabs.
- [x] **4.5** Add staggered entrance animations for Hero sections (`viewport={{ once: true, amount: "some" }}`), alert feeds, and dashboard metric cards.
- [x] **4.6** Upgrade loading states: replace blank/spinner-only areas with geometry-matched skeleton loaders and smooth button state transitions.
- [x] **4.7** Lazy-load heavy routes (`React.lazy` + `Suspense`) and use `100dvh` where full-height is needed.

**Accept:** Navigation feels comparable to EduMind AI; no jank or CLS regressions; `prefers-reduced-motion` cleanly disables decorative motion.

---

## 8. Phase 5 — PWA Hardening & Offline Experience (Prereq: Q6)

- [x] **5.1** Audit & harden `manifest.webmanifest`: `name: "ZeroSignal"`, `short_name: "ZeroSignal"`, `display: "standalone"`, `192`/`512` `any` + separate `512` `maskable` icon, matching `theme_color` per theme, app shortcuts (`Try Demo`, `Last Alert`, `Dashboard`).
- [x] **5.2** Service worker caching policy:
  - Precache app shell, icons, hashed assets.
  - NetworkFirst with short timeout for safe read-only GETs.
  - **Never cache** `/api/auth/*`, mutations (`POST`/`PUT`/`PATCH`/`DELETE`), or Socket.IO handshakes.
  - **Purge runtime caches on logout** so a second user on a shared device never sees prior data.
- [x] **5.3** Update flow: persistent toast `"New version available — Reload"` on waiting SW (`registerType: "prompt"`).
- [x] **5.4** Install UX: capture `beforeinstallprompt` on Chromium for an optional install card/button; show manual `"Share → Add to Home Screen"` instructions on iOS Safari; hide install UI when already standalone.
- [x] **5.5** Offline indicator: slim non-blocking banner showing `"Offline — displaying last verified alert (cached)"` when disconnected.

**Accept:** DevTools Application → Manifest reports zero installability errors; airplane mode opens the app shell and displays the last verified alert; logout clears runtime cache storage.

---

## 9. Phase 6 — Deployment Optimization & Verification (Prereq: Q1)

- [x] **6.1** Implement chosen Q1 strategy:
  - **If Q1 = A (Current Hybrid — Vercel + Render):** Keep Render API + Vercel client; add a lightweight `"Waking real-time relay…"` status indicator when `/api/health` is slow; ensure `client/vercel.json` serves `sw.js` and `manifest.webmanifest` with `Cache-Control: public, max-age=0, must-revalidate`.
  - **If Q1 = B (Full Vercel + Upstash Redis):** Export Express/Socket.IO app for Vercel Functions; configure `@socket.io/redis-adapter` with Upstash Redis; force `transports: ["websocket"]` on the Socket.IO client; harden auto-reconnect & room resubscription for the 300 s Hobby connection cap; disable local FFmpeg HLS in favor of LiveKit + simulated canvas.
  - **If Q1 = C (Vercel + Always-On Container):** Add/verify production Dockerfile and deploy steps in `docs/DEPLOY.md`.
- [x] **6.2** Verify CORS allowlist, `COOKIE_SAMESITE` / `COOKIE_SECURE`, and `TRUST_PROXY=1` on production.
- [x] **6.3** Document env var matrix, cold-start expectations, and verification checklist in `docs/DEPLOY.md`.

**Accept:** Production build deploys cleanly; real-time socket connects and reconnects reliably; Hero page and Demo Mode respond instantaneously.

---

## 10. Phase 7 — Field-Resilience & Adaptive Upgrades (Prereq: Q7)

- [x] **7.1 Real Air-Gapped QR Relay:** Add a `"Share via QR"` modal on any verified alert (encoding the compact <1 KB Ed25519-signed payload) and a camera QR scanner that verifies the Ed25519 signature locally via WebCrypto with zero internet, then saves to IndexedDB.
- [x] **7.2 Offline Acknowledgment & "Safe / Need Help" Queue:** Allow offline receivers to tap **Acknowledge**, **I'm Safe**, or **Need Help**; store signed receipts in IndexedDB and auto-flush to the server when connectivity returns.
- [x] **7.3 Low-Battery / Survival Mode Toggle:** Single toggle in the receiver bar that locks the tier to Text/Audio, pauses decorative animations, and simplifies the layout to conserve battery and data.
- [x] **7.4 Offline Emergency Phrase Packs:** Bundle core emergency directives (Evacuate, Shelter in Place, Boil Water, Medical Aid) pre-translated in English, Tamil, Hindi, and Telugu inside the client bundle for zero-network readability.
- [x] **7.5 Live Bandwidth Savings & Payload Telemetry:** Display a real-time comparison counter during broadcasts and demos (e.g., *720p stream vs. 640-byte signed packet — 99.9% bandwidth saved*) plus a compact sparkline of bitrate, jitter, and packet loss.
- [x] **7.6 Multi-Provider AI Failover:** Add Gemini as an automatic failover behind Groq in the server AI service (keeping the labelled rule-based classifier as the final safety net), surfacing which provider answered.

**Accept:** Scanning a QR code from an offline device verifies and displays the alert without internet; queued offline acknowledgments sync automatically on reconnect; Survival Mode locks tier and disables animations.

---

## 11. Phase 8 — Portfolio & UX Polish Extras (Prereq: Q8)

- [x] **8.1** Mobile bottom tab bar (`≤760px`) with `env(safe-area-inset-bottom)` padding and active spring pill.
- [x] **8.2** Keyboard shortcut cheat-sheet modal (`?`) alongside `Ctrl/⌘ K`.
- [x] **8.3** Exportable Post-Incident Report (Print/PDF stylesheet, always light theme, plus JSON export from Analytics & Incident Replay).
- [x] **8.4** Accessibility settings panel (text scale, high contrast, reduced motion override).
- [x] **8.5** Final verification pass: run `npm test`, `npm run build`, WCAG AA contrast check, and update `README.md` + `headsup.md`.