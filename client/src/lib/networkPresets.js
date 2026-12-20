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
