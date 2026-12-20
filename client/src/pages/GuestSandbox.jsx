import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Info,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SkipForward,
  WifiOff,
} from 'lucide-react';
import { DEFAULT_CONFIG, TIER_BYTES_PER_SEC, computeInstantTier, formatBandwidth } from '@zerosignal/shared';
import Logo from '../components/Logo.jsx';
import NetworkControls from '../components/NetworkControls.jsx';
import { buildMetrics } from '../lib/networkPresets.js';
import QualityPlayer from '../components/QualityPlayer.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import SignalLadder from '../components/SignalLadder.jsx';
import { TIER_META, scoreColor } from '../lib/ui.js';
import { tint } from '../lib/theme.js';
import { useAuth } from '../context/authContextValue.js';
import {
  SANDBOX_PRESETS,
  SANDBOX_STEPS,
  buildCycloneCompactAlert,
  createEphemeralSigner,
  createInitialReceivers,
  stepReceiver,
} from '../lib/guestSandbox.js';

const ctrlBtn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-40';

export default function GuestSandbox() {
  const { user } = useAuth();
  const signerRef = useRef(null);
  const [cryptoSupported, setCryptoSupported] = useState(true);

  const [receivers, setReceivers] = useState(() => createInitialReceivers());
  const [focusId, setFocusId] = useState('C');
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [alert, setAlert] = useState(null); // { payload, signature, size, cachedAt }
  const [tampered, setTampered] = useState(false);
  const [verifyState, setVerifyState] = useState('none'); // none | verified | rejected | unverified

  useEffect(() => {
    let alive = true;
    createEphemeralSigner().then((s) => {
      if (!alive) return;
      signerRef.current = s;
      setCryptoSupported(s.supported);
    });
    return () => {
      alive = false;
    };
  }, []);

  const focused = receivers.find((r) => r.id === focusId) ?? receivers[0];

  const verifyCurrent = useCallback(async (record, isTampered) => {
    if (!record) return setVerifyState('none');
    const signer = signerRef.current;
    if (!signer?.supported) return setVerifyState('unverified');
    const candidate = isTampered
      ? { ...record.payload, h: 'ALL CLEAR — safe to return home immediately' }
      : record.payload;
    const status = await signer.verify(candidate, record.signature);
    setVerifyState(status);
  }, []);

  const triggerAlert = useCallback(async () => {
    const built = buildCycloneCompactAlert();
    let signer = signerRef.current;
    if (!signer) {
      signer = await createEphemeralSigner();
      signerRef.current = signer;
      setCryptoSupported(signer.supported);
    }
    const signature = signer.supported ? await signer.sign(built.payload) : null;
    const record = { ...built, signature, cachedAt: Date.now() };
    setAlert(record);
    setTampered(false);
    await verifyCurrent(record, false);
    // Elevate engine priority on all receivers to CRITICAL
    setReceivers((prev) =>
      prev.map((r) => stepReceiver(r, r.metrics, { priority: 'CRITICAL' })),
    );
    return record;
  }, [verifyCurrent]);

  const toggleTamper = useCallback(async () => {
    if (!alert) return;
    const next = !tampered;
    setTampered(next);
    await verifyCurrent(alert, next);
  }, [alert, tampered, verifyCurrent]);

  const applyPresetTo = useCallback((id, presetKey) => {
    const preset = SANDBOX_PRESETS[presetKey];
    if (!preset) return;
    // Apply twice for hysteresis demo so user sees immediate tier feedback when desired
    setReceivers((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const once = stepReceiver(r, preset, { priority: alert ? 'CRITICAL' : 'NORMAL' });
        return stepReceiver(once, preset, { priority: alert ? 'CRITICAL' : 'NORMAL' });
      }),
    );
    setFocusId(id);
  }, [alert]);

  const applyMetricsTo = useCallback((id, { bw, loss, lat }) => {
    const nextMetrics = buildMetrics(bw, loss, lat);
    setReceivers((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const opts = { priority: alert ? 'CRITICAL' : 'NORMAL' };
        const once = stepReceiver(r, nextMetrics, opts);
        return stepReceiver(once, nextMetrics, opts);
      }),
    );
  }, [alert]);

  const runStep = useCallback(
    async (idx) => {
      const clamped = Math.max(0, Math.min(SANDBOX_STEPS.length - 1, idx));
      setStepIdx(clamped);
      const step = SANDBOX_STEPS[clamped];

      if (step.id === 'join') {
        setReceivers(createInitialReceivers());
        setFocusId('A');
        setAlert(null);
        setTampered(false);
        setVerifyState('none');
      } else if (step.id === 'degrade') {
        setFocusId('B');
        setReceivers((prev) =>
          prev.map((r) => {
            if (r.id !== 'B') return r;
            let cur = r;
            const ramp = [2200, 1500, 1050, 720, 480];
            ramp.forEach((bw, i) => {
              cur = stepReceiver(cur, {
                bandwidthKbps: bw,
                latencyMs: 120 + i * 70,
                packetLoss: 2 + i * 2,
                jitterMs: 18 + i * 16,
                stability: Math.max(30, 85 - i * 12),
                online: true,
              });
            });
            return cur;
          }),
        );
      } else if (step.id === 'alert') {
        setFocusId('C');
        await triggerAlert();
      } else if (step.id === 'tamper') {
        setFocusId('C');
        const activeRecord = alert ?? (await triggerAlert());
        setTampered(true);
        await verifyCurrent(activeRecord, true);
      } else if (step.id === 'offline') {
        setFocusId('C');
        setTampered(false);
        setAlert((cur) => {
          if (cur) verifyCurrent(cur, false);
          return cur;
        });
        applyPresetTo('C', 'OFFLINE');
      }
    },
    [alert, applyPresetTo, triggerAlert, verifyCurrent],
  );

  const reset = useCallback(() => {
    setPlaying(false);
    setStepIdx(0);
    setReceivers(createInitialReceivers());
    setFocusId('C');
    setAlert(null);
    setTampered(false);
    setVerifyState('none');
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const t = setInterval(() => {
      setStepIdx((cur) => {
        const next = cur + 1;
        if (next >= SANDBOX_STEPS.length) {
          setPlaying(false);
          return cur;
        }
        runStep(next);
        return next;
      });
    }, 3400);
    return () => clearInterval(t);
  }, [playing, runStep]);

  const currentStep = SANDBOX_STEPS[stepIdx];
  const bytesSavedPct = alert
    ? Math.max(0, 100 - (alert.size.bytes / (TIER_BYTES_PER_SEC['720p'] * 10)) * 100).toFixed(2)
    : null;

  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
          <Link to="/" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink">
            <ArrowLeft size={16} aria-hidden /> <span className="hidden sm:inline">Back to Home</span>
          </Link>
          <Link to="/" aria-label="ZeroSignal home" className="inline-flex min-h-11 shrink-0 items-center">
            <Logo />
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              to={user ? '/demo' : '/login'}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-line px-3 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary sm:px-3.5"
            >
              {user ? 'Full Demo' : 'Sign in'}
            </Link>
          </div>
        </div>
      </header>

      {/* Persistent honest banner */}
      <div
        role="status"
        className="border-b border-warning/35 px-4 py-2 text-center text-xs font-medium text-warning"
        style={{ background: tint('var(--color-warning)', 10) }}
      >
        <Info className="mr-1.5 inline size-3.5 align-text-bottom" aria-hidden />
        Simulated Demo · Runs locally in your browser. Zero backend calls, zero MongoDB writes.
      </div>

      <main id="main" className="mx-auto max-w-7xl px-4 py-6">
        {/* Heading + Auto-pilot controls */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold sm:text-3xl">
              Split-Screen Guest Sandbox
            </h1>
            <p className="mt-1 text-sm text-muted">
              Trigger a cyclone alert, degrade bandwidth, and verify an Ed25519 signature offline — in under 15 seconds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!playing && stepIdx === SANDBOX_STEPS.length - 1) runStep(0);
                setPlaying((p) => !p);
              }}
              className={`${ctrlBtn} border-primary bg-primary/15 text-primary hover:bg-primary/25`}
            >
              {playing ? <><Pause size={15} aria-hidden /> Pause</> : <><Play size={15} aria-hidden /> Auto-pilot</>}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                runStep(stepIdx + 1 >= SANDBOX_STEPS.length ? 0 : stepIdx + 1);
              }}
              className={`${ctrlBtn} border-line text-ink hover:border-primary hover:text-primary`}
            >
              <SkipForward size={15} aria-hidden /> Step ({stepIdx + 1}/{SANDBOX_STEPS.length})
            </button>
            <button
              type="button"
              onClick={reset}
              className={`${ctrlBtn} border-line text-muted hover:border-critical/60 hover:text-critical`}
            >
              <RotateCcw size={15} aria-hidden /> Reset
            </button>
          </div>
        </div>

        {/* Guided caption bar */}
        <div className="glass mt-4 rounded-2xl border-primary/35 p-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-base font-bold text-ink">
              Step {stepIdx + 1}: {currentStep.title}
            </p>
            <span className="num text-xs text-muted">
              {stepIdx + 1} / {SANDBOX_STEPS.length}
            </span>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted">{currentStep.caption}</p>
          <div className="mt-3 flex gap-1.5" aria-hidden>
            {SANDBOX_STEPS.map((s, i) => (
              <div
                key={s.id}
                className="h-1.5 flex-1 rounded-full transition-colors"
                style={{ background: i <= stepIdx ? 'var(--color-primary)' : 'var(--color-line)' }}
              />
            ))}
          </div>
        </div>

        {/* Split-Screen Broadcaster + Receiver */}
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* LEFT: Broadcaster */}
          <section className="glass flex flex-col gap-4 rounded-2xl p-5" aria-label="Broadcaster control panel">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="text-primary" size={18} aria-hidden />
                <h2 className="font-display text-lg font-bold">Broadcaster</h2>
              </div>
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                4 simulated receivers
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {receivers.map((r) => {
                const meta = TIER_META[r.engine.tier] ?? TIER_META.TEXT;
                const active = r.id === focusId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setFocusId(r.id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active ? 'border-primary bg-primary/10' : 'border-line bg-surface/60 hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-ink">{r.name}</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{ background: tint(meta.color, 18), color: meta.color }}
                      >
                        {meta.short}
                      </span>
                    </div>
                    <p className="num mt-1 text-xs text-muted">
                      {r.metrics.online ? formatBandwidth(r.metrics.bandwidthKbps) : 'Offline'} · Loss {r.metrics.packetLoss}%
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-line pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
                Tune network condition for {focused.name}
              </p>
              <NetworkControls
                idPrefix="sandbox"
                compact
                bw={focused.metrics.bandwidthKbps}
                loss={focused.metrics.packetLoss}
                lat={focused.metrics.latencyMs}
                onChange={(next) => applyMetricsTo(focused.id, next)}
                instant={computeInstantTier(focused.metrics, DEFAULT_CONFIG)}
                health={focused.health}
              />
            </div>

            <div className="mt-auto border-t border-line pt-4">
              <button
                type="button"
                onClick={triggerAlert}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-critical-fill px-4 font-display text-sm font-bold text-white transition hover:brightness-110"
              >
                <Siren size={16} aria-hidden /> Trigger Cyclone Landfall Alert (Signed)
              </button>
              <p className="mt-2 text-xs text-muted">
                Builds a real compact payload with <code className="text-ink">buildCompactAlert()</code> and signs it locally with an ephemeral WebCrypto Ed25519 key.
              </p>
            </div>
          </section>

          {/* RIGHT: Receiver */}
          <section className="glass flex flex-col gap-4 rounded-2xl p-5" aria-label="Receiver live preview">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">Receiver · {focused.name}</h2>
                <p className="text-xs text-muted">{focused.decision?.reason}</p>
              </div>
              <span
                className="num rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold"
                style={{ color: scoreColor(focused.health.score) }}
              >
                Health {focused.health.score}/100
              </span>
            </div>

            <QualityPlayer
              tier={focused.engine.tier}
              headline={
                alert
                  ? tampered
                    ? 'TAMPERED ALERT — SIGNATURE REJECTED'
                    : alert.payload.h
                  : 'Cyclone watch active — awaiting signed dispatch'
              }
              action={
                alert
                  ? verifyState === 'rejected'
                    ? 'Do not trust modified message content.'
                    : alert.payload.a
                  : 'Trigger an alert or press Auto-pilot to watch tiers adapt.'
              }
              cachedLabel="Offline — last verified alert cached"
            />

            <SignalLadder tier={focused.engine.tier} bandwidthKbps={focused.metrics.bandwidthKbps} compact />

            {focused.prediction?.predicted && (
              <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                <AlertTriangle className="mr-1.5 inline size-3.5 align-text-bottom" aria-hidden />
                Trend predictor: {focused.prediction.message}
              </p>
            )}

            {/* Verified / Tampered alert card */}
            <div className="rounded-xl border border-line bg-surface/80 p-4">
              {!alert ? (
                <p className="text-sm text-muted">
                  No emergency alert dispatched yet. Click <strong className="text-ink">Trigger Cyclone Landfall Alert</strong> or press <strong className="text-ink">Auto-pilot</strong>.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
                      style={{
                        background: tint(
                          verifyState === 'verified'
                            ? 'var(--color-success)'
                            : verifyState === 'rejected'
                              ? 'var(--color-critical)'
                              : 'var(--color-warning)',
                          16,
                        ),
                        color:
                          verifyState === 'verified'
                            ? 'var(--color-success)'
                            : verifyState === 'rejected'
                              ? 'var(--color-critical)'
                              : 'var(--color-warning)',
                      }}
                    >
                      {verifyState === 'verified' && <><ShieldCheck size={13} aria-hidden /> Ed25519 Verified</>}
                      {verifyState === 'rejected' && <><ShieldAlert size={13} aria-hidden /> Tamper Rejected</>}
                      {verifyState === 'unverified' && <><Info size={13} aria-hidden /> Unverified (browser lacks Ed25519)</>}
                    </span>
                    <span className="num text-xs text-muted">
                      {alert.size.bytes} bytes {bytesSavedPct ? `· ${bytesSavedPct}% smaller than 10s of 720p` : ''}
                    </span>
                  </div>

                  {!focused.metrics.online && verifyState === 'verified' && (
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-warning">
                      <WifiOff size={13} aria-hidden /> Offline — showing last verified cached alert
                    </p>
                  )}

                  <p className={`font-display text-base font-bold ${verifyState === 'rejected' ? 'text-critical line-through' : 'text-ink'}`}>
                    {tampered ? 'ALL CLEAR — safe to return home immediately' : alert.payload.h}
                  </p>
                  <p className="text-sm text-muted">
                    {verifyState === 'rejected'
                      ? 'Signature mismatch detected by WebCrypto. This modified message must NOT be trusted.'
                      : alert.payload.a}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={toggleTamper}
                      className={`${ctrlBtn} border-warning/50 text-xs text-warning hover:bg-warning/10`}
                    >
                      {tampered ? <><BadgeCheck size={14} aria-hidden /> Restore original</> : <><ShieldAlert size={14} aria-hidden /> Tamper payload</>}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetTo(focused.id, focused.metrics.online ? 'OFFLINE' : 'CRITICAL')}
                      className={`${ctrlBtn} border-line text-xs text-ink hover:border-primary hover:text-primary`}
                    >
                      <WifiOff size={14} aria-hidden /> {focused.metrics.online ? 'Simulate Offline' : 'Restore Link'}
                    </button>
                  </div>
                  {!cryptoSupported && (
                    <p className="text-xs text-warning">
                      Your browser does not expose WebCrypto Ed25519; payload sizing and adaptive tiers remain live.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Authenticated broadcasters &amp; admins get the full server-backed Demo with real Socket.IO rooms and MongoDB delivery tracking at{' '}
          <Link to={user ? '/demo' : '/login'} className="text-primary underline">
            {user ? '/demo' : 'Sign in → /demo'}
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
