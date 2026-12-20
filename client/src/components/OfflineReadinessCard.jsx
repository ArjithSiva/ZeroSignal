import { useState } from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { OFFLINE_LANGUAGE_CODES } from '@zerosignal/shared';
import { Card, Pill } from './Badges.jsx';
import { getPublicKey } from '../lib/alertCache.js';

async function runChecks() {
  const results = [];

  // 1. Service Worker active
  const swActive = Boolean(typeof navigator !== 'undefined' && navigator.serviceWorker?.controller);
  results.push({ id: 'sw', label: 'Service worker active', ok: swActive, detail: swActive ? 'Controlling page' : 'Not active yet (reload on HTTPS)' });

  // 2. IndexedDB available
  const idbOk = typeof indexedDB !== 'undefined';
  results.push({ id: 'idb', label: 'IndexedDB storage', ok: idbOk, detail: idbOk ? 'Available for alert & ACK queue' : 'Unavailable in this context' });

  // 3. WebCrypto subtle available
  const cryptoOk = Boolean(typeof crypto !== 'undefined' && crypto.subtle);
  results.push({ id: 'crypto', label: 'WebCrypto verification', ok: cryptoOk, detail: cryptoOk ? 'Hardware/browser crypto ready' : 'Missing WebCrypto API' });

  // 4. Cached public key
  let keyOk = false;
  try {
    const pk = await getPublicKey();
    keyOk = Boolean(pk);
  } catch {
    keyOk = false;
  }
  results.push({ id: 'pubkey', label: 'Cached Ed25519 public key', ok: keyOk, detail: keyOk ? 'Ready for offline verification' : 'Connect once to cache key' });

  // 5. Offline phrase packs
  const packsOk = OFFLINE_LANGUAGE_CODES.length >= 4;
  results.push({ id: 'packs', label: 'Offline phrase packs', ok: packsOk, detail: `${OFFLINE_LANGUAGE_CODES.join(', ').toUpperCase()} bundled` });

  return results;
}

export default function OfflineReadinessCard() {
  const [checks, setChecks] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleRun = async () => {
    setBusy(true);
    try {
      setChecks(await runChecks());
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Offline readiness self-test"
      action={(
        <button
          type="button"
          disabled={busy}
          onClick={handleRun}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-muted hover:border-primary hover:text-primary disabled:opacity-40"
        >
          <ShieldCheck size={14} aria-hidden /> {busy ? 'Checking…' : checks ? 'Re-run check' : 'Run self-test'}
        </button>
      )}
    >
      {!checks ? (
        <p className="text-sm text-muted">Verify that this device can cache alerts, verify Ed25519 signatures, and display core directives without internet access.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {checks.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
              <span className="flex items-center gap-2 font-medium">
                {c.ok ? <CheckCircle2 size={15} className="text-success" aria-hidden /> : <AlertTriangle size={15} className="text-warning" aria-hidden />}
                {c.label}
              </span>
              <Pill color={c.ok ? 'var(--color-success)' : 'var(--color-warning)'}>{c.detail}</Pill>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
