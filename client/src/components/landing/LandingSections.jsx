import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  BadgeCheck,
  CloudLightning,
  Cpu,
  Languages,
  QrCode,
  Radio,
  ShieldCheck,
  SignalLow,
  Users,
  Video,
  WifiOff,
} from 'lucide-react';
import ThemeToggle from '../ThemeToggle.jsx';
import { tint } from '../../lib/theme.js';
import { EASE_SNAPPY, VIEWPORT_ONCE, listContainer, listItem } from '../../lib/motion.js';

const PIPELINE = [
  ['01', 'Ingest & Classify', 'Broadcaster submits an alert. Groq AI triages priority and summary, with a deterministic rule-based safety net.'],
  ['02', 'Adaptive Engine', 'Per-receiver metrics feed the shared engine, applying impairments, hysteresis, and predictive step-down.'],
  ['03', 'Ed25519 Sign & Retry', 'Payloads are signed server-side and compacted under 1 KB for text tiers. CRITICAL alerts retry with backoff.'],
  ['04', 'Verify & Cache Offline', 'The browser verifies the Ed25519 signature via WebCrypto, caches it in IndexedDB, and re-verifies on every read.'],
];

const FEATURES = [
  {
    Icon: Radio,
    title: 'Adaptive Engine + Hysteresis',
    badge: 'Live',
    tone: 'var(--color-success)',
    body: 'Six tiers (720p → 480p → 240p → Audio → Text → Cached) with 2-reading step-down, 4-reading upgrade headroom, and trend prediction.',
  },
  {
    Icon: BadgeCheck,
    title: 'Ed25519 Offline Verification',
    badge: 'Live',
    tone: 'var(--color-success)',
    body: 'Every alert is cryptographically signed. Receivers verify signatures in-browser via WebCrypto and reject tampered IndexedDB entries.',
  },
  {
    Icon: QrCode,
    title: 'Air-Gapped QR Relay',
    badge: 'Live',
    tone: 'var(--color-success)',
    body: 'Phone-to-phone offline transfer: encode a compact <1 KB signed alert as a QR code and verify it with zero connectivity.',
  },
  {
    Icon: Languages,
    title: 'Multilingual Alerts (EN/TA/HI/TE)',
    badge: 'Live',
    tone: 'var(--color-success)',
    body: 'English, Tamil, Hindi, and Telugu translations with automatic number-preservation checks and browser read-aloud support.',
  },
  {
    Icon: Cpu,
    title: 'AI Failover & Triage',
    badge: 'Live · Groq → Gemini → Rules',
    tone: 'var(--color-primary)',
    body: 'Groq handles classification and translation, failing over automatically to Gemini, with a labelled rule-based safety net.',
  },
  {
    Icon: Video,
    title: 'Real Media & Audit Trail',
    badge: 'Live',
    tone: 'var(--color-success)',
    body: 'MediaTransport abstracts LiveKit WebRTC, FFmpeg HLS test pattern, and labelled canvas simulation — secured by argon2id, TOTP, and audit logs.',
  },
];

const HONESTY_ROWS = [
  ['Adaptive engine, hysteresis & predictor', 'Real', 'Runs identically in shared/ on server and client.'],
  ['Ed25519 signatures & offline IndexedDB cache', 'Real', 'Verified via WebCrypto in the browser on every read.'],
  ['Accounts, TOTP 2FA, audit trail & delivery retries', 'Real', 'Argon2id, rotating httpOnly cookies, backoff queue.'],
  ['Translations & number-preservation guard', 'Real', 'Requires GROQ_API_KEY; otherwise honestly unavailable.'],
  ['Network metrics in Demo & Hero preview', 'Simulated', 'Always labelled "Simulated" or "Client-side preview".'],
  ['Video stream without LiveKit / HLS configured', 'Simulated', 'Labelled canvas fallback when no real SFU/HLS is active.'],
  ['SMS fallback & mesh relay', 'Simulated', 'No carrier gateway or radio mesh — labelled everywhere.'],
];

const SCENARIOS = [
  {
    Icon: CloudLightning,
    title: 'Cyclone landfall',
    meta: 'Coastal Tamil Nadu · Sudden link collapse',
    body: 'Receivers on 720p stream step down predictively as cell towers saturate, arriving at compact signed text before the outage hits.',
  },
  {
    Icon: SignalLow,
    title: 'Rural dead zones',
    meta: 'Intermittent 2G / Edge (<100 Kbps)',
    body: 'Critical evacuation directives arrive under 1 KB with Ed25519 verification intact, surviving where video buffers forever.',
  },
  {
    Icon: Users,
    title: 'Congested event networks',
    meta: 'High packet loss & jitter spikes',
    body: 'Even when nominal bandwidth looks adequate, loss and latency impairments demote unstable links so critical instructions stay readable.',
  },
];

export function HowItWorksSection() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Pipeline</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">How ZeroSignal works</h2>
      </div>
      <motion.div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        variants={listContainer}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
      >
        {PIPELINE.map(([step, title, body]) => (
          <motion.article key={step} variants={listItem} className="glass rounded-2xl p-5">
            <span className="num font-display text-xs font-bold text-primary">STEP {step}</span>
            <h3 className="mt-2 font-display text-lg font-bold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
          </motion.article>
        ))}
      </motion.div>
    </section>
  );
}

export function FeatureGridSection() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Capabilities</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Built for failure modes, not demo Wi-Fi</h2>
      </div>
      <motion.div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        variants={listContainer}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
      >
        {FEATURES.map(({ Icon, title, badge, tone, body }) => (
          <motion.article key={title} variants={listItem} className="glass flex flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <Icon className="text-primary" size={22} aria-hidden />
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ background: tint(tone, 14), color: tone }}
              >
                {badge}
              </span>
            </div>
            <h3 className="mt-3 font-display text-lg font-bold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
          </motion.article>
        ))}
      </motion.div>
    </section>
  );
}

export function HonestyMatrixSection() {
  return (
    <motion.section
      id="honesty"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14"
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28, ease: EASE_SNAPPY }}
    >
      <div className="glass rounded-2xl border-warning/30 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-warning">
              <ShieldCheck size={14} aria-hidden /> Transparency
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold">What is real, and what is simulated</h2>
          </div>
          <span className="text-xs text-muted">Provenance badges appear everywhere in the UI.</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
                <th className="py-2.5 pr-4 font-semibold">Component</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {HONESTY_ROWS.map(([item, status, note]) => {
                const isReal = status === 'Real';
                const color = isReal ? 'var(--color-success)' : 'var(--color-warning)';
                return (
                  <tr key={item}>
                    <td className="py-3 pr-4 font-medium text-ink">{item}</td>
                    <td className="py-3 pr-4">
                      <span
                        className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{ background: tint(color, 14), color }}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="py-3 text-muted">{note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </motion.section>
  );
}

export function ArchitectureSection() {
  const stack = ['React 18 + Vite', 'Tailwind v4', '@zerosignal/shared', 'Express + Socket.IO', 'MongoDB + Mongoose', 'Ed25519 WebCrypto', 'LiveKit / HLS', 'Groq AI'];
  return (
    <motion.section
      id="architecture"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14"
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28, ease: EASE_SNAPPY }}
    >
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">System Design</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Shared logic. Authoritative server. Offline-first client.</h2>
      </div>

      <div className="glass rounded-2xl p-5 sm:p-6">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface/80 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Browser Client</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              <li>• React Receiver Controller</li>
              <li>• MediaTransport (LiveKit / HLS / Sim)</li>
              <li>• WebCrypto Ed25519 Verify</li>
              <li>• IndexedDB Offline Cache</li>
            </ul>
          </div>

          <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Express + Socket.IO API</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              <li>• Adaptive Engine (<code className="text-ink">@zerosignal/shared</code>)</li>
              <li>• Ed25519 Signer &amp; Delivery Retries</li>
              <li>• Scoped Media Token Service</li>
              <li>• AI Triage (Groq → Rule Fallback)</li>
            </ul>
          </div>

          <div className="rounded-xl border border-line bg-surface/80 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Data &amp; External Media</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              <li>• MongoDB (Broadcasts, Alerts, Audit)</li>
              <li>• LiveKit SFU (Optional WebRTC)</li>
              <li>• FFmpeg HLS Ladder (Optional)</li>
              <li>• Vercel Client + Render API</li>
            </ul>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          {stack.map((tech) => (
            <span key={tech} className="rounded-lg border border-line bg-raised/70 px-2.5 py-1 text-xs font-medium text-ink">
              {tech}
            </span>
          ))}
        </div>
      </div>
    </motion.section>
  );
}

export function ScenariosSection() {
  return (
    <section id="scenarios" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Use Cases</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Where graceful degradation matters most</h2>
      </div>
      <motion.div
        className="grid gap-4 md:grid-cols-3"
        variants={listContainer}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
      >
        {SCENARIOS.map(({ Icon, title, meta, body }) => (
          <motion.article key={title} variants={listItem} className="glass rounded-2xl p-5">
            <Icon className="text-primary" size={22} aria-hidden />
            <h3 className="mt-3 font-display text-lg font-bold">{title}</h3>
            <p className="mt-0.5 text-xs font-medium text-accent">{meta}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          </motion.article>
        ))}
      </motion.div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="mt-10 border-t border-line bg-surface/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-lg font-extrabold text-ink">ZeroSignal</p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            Adaptive emergency broadcasting for unreliable networks. Network conditions shown on this page are simulated for demonstration; core engine, signatures, and offline caching are real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Link to="/login" className="inline-flex min-h-11 items-center text-muted hover:text-primary sm:min-h-0">Sign in</Link>
          <Link to="/register" className="inline-flex min-h-11 items-center text-muted hover:text-primary sm:min-h-0">Register</Link>
          <a href="#features" className="inline-flex min-h-11 items-center text-muted hover:text-primary sm:min-h-0">Features</a>
          <a href="#architecture" className="inline-flex min-h-11 items-center text-muted hover:text-primary sm:min-h-0">Architecture</a>
          <a href="#honesty" className="inline-flex min-h-11 items-center text-muted hover:text-primary sm:min-h-0">Real vs. Sim</a>
          <ThemeToggle />
        </div>
      </div>
      <div className="border-t border-line-soft py-4 text-center text-xs text-faint">
        Built as a personal &amp; portfolio engineering project. <WifiOff className="inline size-3 align-text-bottom" aria-hidden /> When networks fail, information shouldn’t.
      </div>
    </footer>
  );
}
