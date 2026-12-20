import {
  DEFAULT_CONFIG,
  DEMO_RECEIVERS,
  allScenarioMessages,
  applyPreemptive,
  buildCompactAlert,
  canonicalize,
  compactSize,
  createEngineState,
  decide,
  predictDegradation,
  signalHealthScore,
} from '@zerosignal/shared';

export const SANDBOX_PRESETS = {
  EXCELLENT: { label: 'Good (10 Mbps)', bandwidthKbps: 10000, latencyMs: 30, packetLoss: 0, jitterMs: 4, stability: 98, online: true },
  MODERATE: { label: 'Urban (2.4 Mbps)', bandwidthKbps: 2400, latencyMs: 85, packetLoss: 1, jitterMs: 12, stability: 88, online: true },
  DEGRADING: { label: 'Degrading (750 Kbps)', bandwidthKbps: 750, latencyMs: 310, packetLoss: 7, jitterMs: 65, stability: 52, online: true },
  CRITICAL: { label: 'Crisis (80 Kbps)', bandwidthKbps: 80, latencyMs: 820, packetLoss: 14, jitterMs: 140, stability: 35, online: true },
  OFFLINE: { label: 'Offline (0)', bandwidthKbps: 0, latencyMs: 0, packetLoss: 100, jitterMs: 0, stability: 0, online: false },
};

const OPEN_METRICS = {
  A: SANDBOX_PRESETS.EXCELLENT,
  B: SANDBOX_PRESETS.MODERATE,
  C: SANDBOX_PRESETS.CRITICAL,
  D: { ...SANDBOX_PRESETS.EXCELLENT, bandwidthKbps: 6500, label: 'Neighbor (6.5 Mbps)' },
};

export const SANDBOX_STEPS = [
  {
    id: 'join',
    title: '4 receivers join at varied links',
    caption: 'Four simulated receivers connect: A on 10 Mbps (720p), B on 2.4 Mbps (480p), C on 80 Kbps (text only), and D on 6.5 Mbps nearby.',
  },
  {
    id: 'degrade',
    title: 'Predictive step-down on Receiver B',
    caption: 'Receiver B experiences a steady drop in bandwidth and rising loss. The trend predictor steps it down before the stream stalls.',
  },
  {
    id: 'alert',
    title: 'CRITICAL alert sent as <1 KB signed text',
    caption: 'A cyclone landfall alert is built with buildCompactAlert(), signed with an ephemeral in-browser Ed25519 key, and verified locally.',
  },
  {
    id: 'tamper',
    title: 'Ed25519 tamper check rejects modified text',
    caption: 'We alter the cached alert headline to "ALL CLEAR" without re-signing. WebCrypto re-verification immediately rejects the tampered payload.',
  },
  {
    id: 'offline',
    title: 'Offline cached alert fallback',
    caption: 'The tampered copy is discarded and Receiver C drops completely offline — safely displaying the last verified CRITICAL alert from memory.',
  },
];

export function createInitialReceivers(now = Date.now()) {
  return DEMO_RECEIVERS.map((r) => {
    const metrics = { ...OPEN_METRICS[r.id] };
    const { decision, state } = decide(metrics, 'NORMAL', createEngineState(), DEFAULT_CONFIG);
    return {
      id: r.id,
      name: r.name ?? `Receiver ${r.id}`,
      metrics,
      engine: state,
      decision,
      health: signalHealthScore(metrics),
      samples: [{ ts: now, ...metrics }],
      prediction: null,
    };
  });
}

export function stepReceiver(receiver, nextMetrics, { priority = 'NORMAL', now = Date.now(), autoPreempt = true } = {}) {
  const samples = [...receiver.samples, { ts: now, ...nextMetrics }].slice(-20);
  let { decision, state } = decide(nextMetrics, priority, receiver.engine, DEFAULT_CONFIG);
  const prediction = predictDegradation(samples, state.tier, DEFAULT_CONFIG);

  if (autoPreempt && !decision.changed && prediction.recommend) {
    const pre = applyPreemptive(state, prediction, nextMetrics, priority, DEFAULT_CONFIG);
    if (pre) {
      decision = pre.decision;
      state = pre.state;
    }
  }

  return {
    ...receiver,
    metrics: nextMetrics,
    engine: state,
    decision,
    health: signalHealthScore(nextMetrics),
    samples,
    prediction,
  };
}

export function buildCycloneCompactAlert(now = Date.now()) {
  const preset = allScenarioMessages().find((m) => m.key === 'cyclone-landfall') ?? allScenarioMessages()[0];
  const issuedAtSec = Math.floor(now / 1000);
  const payload = buildCompactAlert(
    {
      id: `sandbox-${issuedAtSec}`,
      priority: preset.priority,
      category: preset.category,
      issuedAtSec,
      expiresAtSec: issuedAtSec + 6 * 3600,
      zone: preset.zone,
      i18n: preset.i18n,
    },
    'en',
  );
  return { payload, size: compactSize(payload), preset };
}

const bytesToB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const enc = new TextEncoder();

/** Ephemeral browser-side Ed25519 signer for the zero-backend Guest Sandbox. */
export async function createEphemeralSigner() {
  if (!globalThis.crypto?.subtle) {
    return { supported: false, sign: async () => null, verify: async () => 'unverified' };
  }
  try {
    const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    return {
      supported: true,
      async sign(payload) {
        const sig = await crypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, enc.encode(canonicalize(payload)));
        return bytesToB64(sig);
      },
      async verify(payload, signature) {
        if (!signature) return 'unverified';
        try {
          const ok = await crypto.subtle.verify(
            { name: 'Ed25519' },
            kp.publicKey,
            b64ToBytes(signature),
            enc.encode(canonicalize(payload)),
          );
          return ok ? 'verified' : 'rejected';
        } catch {
          return 'rejected';
        }
      },
    };
  } catch {
    return { supported: false, sign: async () => null, verify: async () => 'unverified' };
  }
}
