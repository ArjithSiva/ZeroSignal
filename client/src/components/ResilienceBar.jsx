import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Gauge,
  HelpCircle,
  Languages,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { TIER_BYTES_PER_SEC, formatBandwidth } from '@zerosignal/shared';
import { toast } from 'sonner';
import { enqueueAck, flushPendingAcks, listPendingAcks } from '../lib/offlineQueue.js';
import { getPhrasePack } from '../lib/phrasePacks.js';
import QrRelayModal from './QrRelayModal.jsx';
import { tint } from '../lib/theme.js';

export default function ResilienceBar({
  broadcastId,
  receiverId,
  language = 'en',
  metrics,
  alertBytes = 640,
  signedEntry = null,
  onSurvivalChange,
  onFlushAck,
}) {
  const [survival, setSurvival] = useState(false);
  const [showPhrases, setShowPhrases] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [queued, setQueued] = useState([]);

  const refreshQueue = () => listPendingAcks().then(setQueued).catch(() => {});

  useEffect(() => {
    refreshQueue();
    const onOnline = async () => {
      if (!onFlushAck) return;
      try {
        const res = await flushPendingAcks({ sendFn: onFlushAck });
        if (res.flushed.length > 0) {
          toast.success(`Synced ${res.flushed.length} queued receipt${res.flushed.length === 1 ? '' : 's'}`);
        }
      } catch {
        /* IndexedDB blocked or unavailable (e.g. private browsing) */
      }
      refreshQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [onFlushAck]);

  useEffect(() => {
    document.documentElement.dataset.survival = survival ? 'on' : 'off';
    onSurvivalChange?.(survival);
    return () => {
      delete document.documentElement.dataset.survival;
    };
  }, [survival, onSurvivalChange]);

  const sendStatus = async (status) => {
    const serverStatus = status === 'ACK' ? 'RECEIVED' : status;
    const label = status === 'SAFE' ? "I'm Safe" : status === 'NEED_HELP' ? 'Need Help' : 'Acknowledged';
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const payload = { messageId: signedEntry?.payload?.id ?? broadcastId ?? 'general', receiverId, status: serverStatus };
    if (isOnline && onFlushAck) {
      try {
        await onFlushAck(payload);
        toast.success(`Sent: ${label}`);
        return;
      } catch {
        /* fall through to queue */
      }
    }
    try {
      await enqueueAck(payload);
      await refreshQueue();
      toast(`${label} saved offline — will auto-sync on reconnect`);
    } catch {
      toast.error('Offline storage unavailable — could not save receipt locally');
    }
  };

  const baseline10s = TIER_BYTES_PER_SEC['720p'] * 10;
  const savedPct = Math.max(0, 100 - (alertBytes / baseline10s) * 100).toFixed(2);
  const phrases = getPhrasePack(language);

  return (
    <section className="glass rounded-2xl p-4" aria-label="Field resilience tools">
      <div className="flex flex-wrap items-center gap-2">
        {/* Survival Mode */}
        <button
          type="button"
          aria-pressed={survival}
          onClick={() => setSurvival((s) => !s)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors sm:min-h-10 ${
            survival ? 'border-warning bg-warning/15 text-warning' : 'border-line text-muted hover:text-ink'
          }`}
        >
          <BatteryCharging size={14} aria-hidden /> Survival Mode {survival ? 'ON' : 'OFF'}
        </button>

        {/* Safe / Need Help / Ack */}
        <button
          type="button"
          onClick={() => sendStatus('SAFE')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-success/40 bg-success/10 px-3 text-xs font-semibold text-success hover:brightness-110 sm:min-h-10"
        >
          <CheckCircle2 size={14} aria-hidden /> I’m Safe
        </button>
        <button
          type="button"
          onClick={() => sendStatus('NEED_HELP')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-critical/40 bg-critical/10 px-3 text-xs font-semibold text-critical hover:brightness-110 sm:min-h-10"
        >
          <HelpCircle size={14} aria-hidden /> Need Help
        </button>
        <button
          type="button"
          onClick={() => sendStatus('ACK')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-ink hover:border-primary hover:text-primary sm:min-h-10"
        >
          <ShieldCheck size={14} aria-hidden /> Ack
        </button>

        {queued.length > 0 && (
          <span
            className="num rounded-full border border-warning/40 px-2.5 py-0.5 text-[11px] font-semibold text-warning"
            style={{ background: tint('var(--color-warning)', 12) }}
          >
            {queued.length} queued offline
          </span>
        )}

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={() => setShowPhrases((p) => !p)}
            aria-expanded={showPhrases}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-ink hover:border-primary hover:text-primary sm:min-h-10"
          >
            <Languages size={14} aria-hidden /> Phrase Pack
          </button>
          <button
            type="button"
            onClick={() => setShowQr(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/20 sm:min-h-10"
          >
            <QrCode size={14} aria-hidden /> QR Relay
          </button>
        </div>
      </div>

      {/* Live Bandwidth Savings & Telemetry strip */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft pt-2.5 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <Gauge size={13} className="text-primary" aria-hidden />
          <span className="num">{alertBytes} B</span> packet vs. 10s 720p stream —{' '}
          <strong className="text-success">{savedPct}% saved</strong>
        </span>
        {metrics && (
          <span className="num">
            {metrics.online ? formatBandwidth(metrics.bandwidthKbps) : 'Offline'} · Loss {metrics.packetLoss ?? 0}% · RTT {Math.round(metrics.latencyMs ?? 0)} ms
          </span>
        )}
        {survival && (
          <span className="font-medium text-warning">
            Animations paused · Text/Audio priority locked
          </span>
        )}
      </div>

      {/* Pre-bundled Offline Phrase Pack */}
      {showPhrases && (
        <div className="mt-3 grid gap-2 border-t border-line-soft pt-3 sm:grid-cols-2 lg:grid-cols-3">
          {phrases.map((p) => (
            <div key={p.id} className="rounded-xl border border-line bg-surface/80 p-3 text-xs">
              <p className="font-display text-sm font-bold text-ink">{p.label}</p>
              <p className="mt-1 text-muted">{p.detail}</p>
              {language !== 'en' && <p className="mt-1 text-[11px] text-faint">EN: {p.englishLabel}</p>}
            </div>
          ))}
        </div>
      )}

      <QrRelayModal open={showQr} onClose={() => setShowQr(false)} signedEntry={signedEntry} />
    </section>
  );
}
