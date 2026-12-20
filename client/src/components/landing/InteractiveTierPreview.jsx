import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { DEFAULT_CONFIG, computeInstantTier, signalHealthScore } from '@zerosignal/shared';
import { Info, SlidersHorizontal } from 'lucide-react';
import NetworkControls from '../NetworkControls.jsx';
import { buildMetrics } from '../../lib/networkPresets.js';
import QualityPlayer from '../QualityPlayer.jsx';
import SignalLadder from '../SignalLadder.jsx';
import { EASE_SNAPPY, VIEWPORT_ONCE } from '../../lib/motion.js';
import { tint } from '../../lib/theme.js';

export default function InteractiveTierPreview() {
  const [{ bw, loss, lat }, setNet] = useState({ bw: 2500, loss: 1, lat: 90 });

  const metrics = useMemo(() => buildMetrics(bw, loss, lat), [bw, loss, lat]);
  const instant = useMemo(() => computeInstantTier(metrics, DEFAULT_CONFIG), [metrics]);
  const health = useMemo(() => signalHealthScore(metrics), [metrics]);

  return (
    <motion.section
      id="simulator"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14"
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28, ease: EASE_SNAPPY }}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <SlidersHorizontal size={14} aria-hidden /> Interactive Engine Preview
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            Drag the network. Watch the tier adapt.
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Powered directly by <code className="rounded bg-raised px-1.5 py-0.5 text-xs text-ink">@zerosignal/shared</code> — the exact thresholds used by the server. Zero duplicated rules.
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 px-3 py-1 text-xs font-medium text-warning"
          style={{ background: tint('var(--color-warning)', 10) }}
        >
          <Info size={13} aria-hidden /> Client-side preview · Simulated inputs
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="glass rounded-2xl p-5">
          <NetworkControls
            idPrefix="hero"
            bw={bw}
            loss={loss}
            lat={lat}
            onChange={setNet}
            instant={instant}
            health={health}
          />
        </div>

        <figure className="glass m-0 flex flex-col justify-between gap-4 rounded-2xl p-5" aria-label="Live adaptive broadcast preview and tier ladder">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Visual Broadcast Preview
            </p>
            <QualityPlayer
              tier={instant.tier}
              headline="Cyclone landfall near Nagapattinam — move inland now"
              action="Proceed to the nearest cyclone shelter immediately."
              cachedLabel="Offline — last verified alert cached"
            />
            <SignalLadder tier={instant.tier} bandwidthKbps={bw} compact />
          </div>
          <figcaption className="text-xs leading-relaxed text-muted">
            Instant evaluation via <code className="text-ink">computeInstantTier()</code>. Drag the sliders to watch the simulated broadcast shift from HD video → degraded video → audio waveform → verified text → offline cache.
          </figcaption>
        </figure>
      </div>
    </motion.section>
  );
}
