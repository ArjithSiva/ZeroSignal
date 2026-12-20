import { DEFAULT_CONFIG, formatBandwidth } from '@zerosignal/shared';
import { Activity, AlertTriangle } from 'lucide-react';
import { TIER_META, scoreColor } from '../lib/ui.js';
import { tint } from '../lib/theme.js';

export const NETWORK_PRESETS = [
  { id: 'fiber', label: 'Good (10 Mbps)', bw: 10000, loss: 0, lat: 35 },
  { id: 'urban', label: '480p (2.5 Mbps)', bw: 2500, loss: 1, lat: 90 },
  { id: 'congested', label: '3G (900 Kbps)', bw: 900, loss: 4, lat: 240 },
  { id: 'edge', label: 'Edge (160 Kbps)', bw: 160, loss: 8, lat: 520 },
  { id: 'text', label: 'Crisis (60 Kbps)', bw: 60, loss: 15, lat: 900 },
  { id: 'offline', label: 'Offline (0)', bw: 0, loss: 100, lat: 1500 },
];

/** Map slider integer [0..100] non-linearly to Kbps [0..12000] so low-bandwidth tiers are easy to dial. */
export function posToKbps(pos) {
  if (pos <= 0) return 0;
  return Math.round(12000 * (pos / 100) ** 2.6);
}

export function kbpsToPos(kbps) {
  if (kbps <= 0) return 0;
  return Math.round(Math.min(100, (kbps / 12000) ** (1 / 2.6) * 100));
}

export function buildMetrics(bw, loss, lat) {
  return {
    bandwidthKbps: bw,
    packetLoss: loss,
    latencyMs: lat,
    jitterMs: Math.round(lat * 0.12),
    stability: Math.max(10, Math.round(100 - loss * 1.1 - Math.max(0, lat - 150) * 0.04)),
    online: bw > 0 && loss < 100,
  };
}

/**
 * Shared network presets, sliders, threshold caption, and decision readout
 * used by both the Hero InteractiveTierPreview and GuestSandbox (/sandbox).
 */
export default function NetworkControls({
  idPrefix = 'net',
  bw,
  loss,
  lat,
  onChange,
  instant,
  health,
  compact = false,
}) {
  const bwTh = DEFAULT_CONFIG.thresholds.bandwidth;
  const meta = TIER_META[instant.tier] ?? TIER_META.TEXT;

  const update = (nextBw, nextLoss, nextLat) => {
    onChange({ bw: nextBw, loss: nextLoss, lat: nextLat });
  };

  return (
    <div className={`flex flex-col ${compact ? 'gap-3.5' : 'gap-5'}`}>
      <div className="flex flex-wrap gap-2">
        {NETWORK_PRESETS.map((p) => {
          const active = bw === p.bw && loss === p.loss && lat === p.lat;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => update(p.bw, p.loss, p.lat)}
              aria-pressed={active}
              className={`min-h-11 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-9 ${
                active
                  ? 'border-primary bg-primary/15 text-primary'
                  : 'border-line text-muted hover:border-primary/60 hover:text-ink'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div className={`flex flex-col ${compact ? 'gap-3' : 'gap-4'}`}>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <label htmlFor={`${idPrefix}-bw`} className="font-medium">Bandwidth</label>
            <span className="num font-display font-bold text-ink">
              {bw <= 0 ? '0 Kbps (Offline)' : formatBandwidth(bw)}
            </span>
          </div>
          <input
            id={`${idPrefix}-bw`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={kbpsToPos(bw)}
            onChange={(e) => update(posToKbps(Number(e.target.value)), loss, lat)}
            className="h-2 w-full cursor-pointer accent-primary"
          />
          <p className="mt-1 text-xs text-faint">
            Thresholds: 720p ≥ {formatBandwidth(bwTh.tier720)} · 480p ≥ {formatBandwidth(bwTh.tier480)} · 240p ≥ {formatBandwidth(bwTh.tier240)} · Audio ≥ {formatBandwidth(bwTh.audioEnter)} (holds to {formatBandwidth(bwTh.audioExit)})
          </p>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <label htmlFor={`${idPrefix}-loss`} className="font-medium">Packet loss</label>
            <span className="num font-display font-bold text-ink">{loss}%</span>
          </div>
          <input
            id={`${idPrefix}-loss`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={loss}
            onChange={(e) => update(bw, Number(e.target.value), lat)}
            className="h-2 w-full cursor-pointer accent-primary"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <label htmlFor={`${idPrefix}-lat`} className="font-medium">Latency (RTT)</label>
            <span className="num font-display font-bold text-ink">{lat} ms</span>
          </div>
          <input
            id={`${idPrefix}-lat`}
            type="range"
            min={10}
            max={1500}
            step={10}
            value={lat}
            onChange={(e) => update(bw, loss, Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-primary"
          />
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface/70 p-3.5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
            style={{ background: tint(meta.color, 18), color: meta.color }}
          >
            {meta.label}
          </span>
          <span
            className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs font-medium"
            style={{ color: scoreColor(health.score) }}
          >
            <Activity size={12} aria-hidden /> Health {health.score}/100
          </span>
          <span className="text-xs text-muted sm:ml-auto">
            Hysteresis: 2↓ / 4↑ readings
          </span>
        </div>
        <p className="mt-2 leading-relaxed text-ink" aria-live="polite">
          {instant.reason}
        </p>
        {instant.impairments.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2 text-xs text-warning">
            {instant.impairments.map((imp) => (
              <li key={imp.metric} className="inline-flex items-center gap-1 rounded bg-warning/10 px-2 py-0.5">
                <AlertTriangle size={11} aria-hidden /> {imp.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
