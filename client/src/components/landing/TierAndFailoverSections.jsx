import { useState } from 'react';
import { motion } from 'framer-motion';
import { Layers, Route } from 'lucide-react';
import { SPRING_PILL, VIEWPORT_ONCE, useMotionDisabled } from '../../lib/motion.js';

const TIERS = [
  {
    id: '720p',
    label: '720p',
    budget: '~2.5 Mbps',
    media: '720p video + audio + high-res hazard photo + signed text',
    stripped: 'Nothing stripped',
    eta: '< 0.2 s on 8 Mbps+',
  },
  {
    id: '480p',
    label: '480p',
    budget: '~900 Kbps',
    media: '480p video + audio + high-res hazard photo + signed text',
    stripped: '720p video layer',
    eta: '< 0.4 s on 2 Mbps',
  },
  {
    id: '240p',
    label: '240p',
    budget: '~250 Kbps',
    media: '240p video + audio + low-res (320px) hazard photo + signed text',
    stripped: 'HD video & full-res photo',
    eta: '~0.8 s on 700 Kbps',
  },
  {
    id: 'AUDIO',
    label: 'Audio',
    budget: '~32 Kbps',
    media: 'Voice/TTS audio + compact signed text',
    stripped: 'Video stream & hazard photo suppressed',
    eta: '~1.2 s on 200 Kbps',
  },
  {
    id: 'TEXT',
    label: '<1 KB Text',
    budget: '≤ 900 bytes',
    media: 'Compact Ed25519-signed text alert only',
    stripped: 'Video, audio & hazard photo suppressed',
    eta: '< 0.5 s on 2G / 50 Kbps',
  },
  {
    id: 'CACHED',
    label: 'Cached / QR',
    budget: '0 bytes network',
    media: 'Last verified alert from IndexedDB or Air-Gapped QR relay',
    stripped: 'All network media suppressed',
    eta: 'Instant (offline)',
  },
];

const AI_CHAIN = [
  { id: 'bhashini', label: 'Bhashini NMT/TTS', detail: 'Indic languages (TA/HI/TE/ML/KN/BN)' },
  { id: 'groq', label: 'Groq LLM', detail: 'Fast triage & distillation failover' },
  { id: 'gemini', label: 'Gemini Flash', detail: 'Secondary cloud AI failover' },
  { id: 'rules', label: 'Rule-based engine', detail: 'Always-on deterministic safety net', locked: true },
];

const DELIVERY_CHAIN = [
  { id: 'livekit', label: 'LiveKit / Media', detail: 'WebRTC adaptive video + audio' },
  { id: 'realtime', label: 'Realtime Fan-out', detail: 'Socket.IO / Upstash Redis SSE' },
  { id: 'idb', label: 'IndexedDB Cache', detail: 'Last verified offline alert' },
  { id: 'qr', label: 'Air-Gapped QR', detail: 'Phone-to-phone offline relay', locked: true },
];

function FailoverChain({ title, nodes, downIds, onToggle, testId }) {
  const activeNode = nodes.find((n) => !downIds.has(n.id)) ?? nodes[nodes.length - 1];
  return (
    <div className="rounded-xl border border-line bg-surface/60 p-4" data-testid={testId}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
        <span className="text-xs text-primary">Active: <strong>{activeNode.label}</strong></span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {nodes.map((n) => {
          const isDown = downIds.has(n.id);
          const isActive = activeNode.id === n.id;
          return (
            <button
              key={n.id}
              type="button"
              disabled={n.locked}
              aria-pressed={isDown}
              onClick={() => onToggle(n.id)}
              className={`flex min-h-11 flex-col items-start rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:cursor-default ${
                isDown
                  ? 'border-critical/50 bg-critical/10 text-critical'
                  : isActive
                    ? 'border-primary bg-primary/15 text-ink'
                    : 'border-line text-muted hover:text-ink'
              }`}
            >
              <span className="font-semibold">
                {n.label} {isDown ? '(outage)' : isActive ? '(active)' : n.locked ? '(always on)' : '(standby)'}
              </span>
              <span className="text-[11px] opacity-85">{n.detail}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function TierAndFailoverSections() {
  const motionDisabled = useMotionDisabled();
  const [tierId, setTierId] = useState('720p');
  const [aiDown, setAiDown] = useState(() => new Set());
  const [deliveryDown, setDeliveryDown] = useState(() => new Set());

  const tier = TIERS.find((t) => t.id === tierId) ?? TIERS[0];

  const toggle = (setter) => (id) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <motion.section
      id="payload-and-failover"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28 }}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Tier Payload Breakdown */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 text-primary">
            <Layers size={18} aria-hidden />
            <h2 className="font-display text-xl font-bold text-ink">Tier Payload Breakdown</h2>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Select a delivery tier to inspect what survives and what is stripped to protect slow links.
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Select delivery tier">
            {TIERS.map((t) => (
              <motion.button
                key={t.id}
                type="button"
                aria-pressed={tierId === t.id}
                whileTap={motionDisabled ? undefined : { scale: 0.97 }}
                onClick={() => setTierId(t.id)}
                className={`relative inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-medium transition-colors ${
                  tierId === t.id
                    ? 'border-primary text-primary'
                    : 'border-line text-muted hover:text-ink'
                }`}
              >
                {tierId === t.id && !motionDisabled && (
                  <motion.span
                    layoutId="hero-tier-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 -z-10 rounded-lg bg-primary/15"
                    aria-hidden
                  />
                )}
                {t.label}
              </motion.button>
            ))}
          </div>

          <dl className="mt-4 grid gap-3 rounded-xl border border-line bg-surface/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Payload budget</dt>
              <dd className="font-display font-bold text-ink">{tier.budget}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Est. delivery</dt>
              <dd className="font-display font-bold text-ink">{tier.eta}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">Included</dt>
              <dd className="text-ink">{tier.media}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">Suppressed / stripped</dt>
              <dd className="text-warning">{tier.stripped}</dd>
            </div>
          </dl>
        </div>

        {/* Interactive Failover Stack Map */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 text-primary">
            <Route size={18} aria-hidden />
            <h2 className="font-display text-xl font-bold text-ink">Interactive Failover Stack</h2>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Toggle simulated outages on any provider to watch traffic automatically route to the next fallback.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <FailoverChain
              title="AI & Translation Failover"
              nodes={AI_CHAIN}
              downIds={aiDown}
              onToggle={toggle(setAiDown)}
              testId="ai-failover-chain"
            />
            <FailoverChain
              title="Delivery Failover"
              nodes={DELIVERY_CHAIN}
              downIds={deliveryDown}
              onToggle={toggle(setDeliveryDown)}
              testId="delivery-failover-chain"
            />
          </div>
        </div>
      </div>
    </motion.section>
  );
}
