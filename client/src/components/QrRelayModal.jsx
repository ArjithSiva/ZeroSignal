import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Camera, Check, Copy, QrCode, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { encodeQrBundle, verifyQrBundle } from '../lib/qrRelay.js';
import { tint } from '../lib/theme.js';

export default function QrRelayModal({ open, onClose, signedEntry, verifier }) {
  const [tab, setTab] = useState(signedEntry ? 'share' : 'scan');
  const [qrUrl, setQrUrl] = useState('');
  const [tokenInfo, setTokenInfo] = useState(null);
  const [encodeError, setEncodeError] = useState('');
  const [copied, setCopied] = useState(false);

  const [pasteInput, setPasteInput] = useState('');
  const [scanResult, setScanResult] = useState(null); // { entry, status } | { error }
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafIdRef = useRef(null);

  const stopCameraTracks = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const stopCamera = () => {
    stopCameraTracks();
    setScanning(false);
  };

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSignedEntry, setPrevSignedEntry] = useState(signedEntry);
  if (open !== prevOpen || signedEntry !== prevSignedEntry) {
    setPrevOpen(open);
    setPrevSignedEntry(signedEntry);
    if (!open) {
      setScanning(false);
    } else {
      setTab(signedEntry ? 'share' : 'scan');
      setScanResult(null);
      setEncodeError('');
      if (signedEntry) {
        try {
          setTokenInfo(encodeQrBundle(signedEntry));
        } catch (err) {
          setEncodeError(err.message);
          setTokenInfo(null);
          setQrUrl('');
        }
      }
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    if (signedEntry) {
      try {
        const info = encodeQrBundle(signedEntry);
        QRCode.toDataURL(info.token, { width: 220, margin: 2, errorCorrectionLevel: 'L' })
          .then((url) => { if (!cancelled) setQrUrl(url); })
          .catch(() => { if (!cancelled) setEncodeError('Could not render QR image on this device. Copy the token below instead.'); });
      } catch {
        // encodeError already set during render sync above
      }
    }
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
      stopCameraTracks();
    };
  }, [open, signedEntry, onClose]);

  if (!open) return null;

  const copyToken = async () => {
    if (!tokenInfo?.token) return;
    try {
      await navigator.clipboard.writeText(tokenInfo.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success('Signed relay token copied');
    } catch {
      toast.error('Copy failed — select the text manually');
    }
  };

  const runVerify = async (raw) => {
    try {
      const res = await verifyQrBundle(raw, verifier);
      setScanResult(res);
    } catch (err) {
      setScanResult({ error: err.message });
    }
  };

  const startCameraScan = async () => {
    if (!('BarcodeDetector' in globalThis)) {
      setScanResult({ error: 'Camera QR scanning is not supported in this browser. Paste the ZS1: token below instead.' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = new globalThis.BarcodeDetector({ formats: ['qr_code'] });
      const loop = async () => {
        rafIdRef.current = null;
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length && codes[0].rawValue) {
            stopCamera();
            setPasteInput(codes[0].rawValue);
            await runVerify(codes[0].rawValue);
            return;
          }
        } catch {
          /* continue scanning */
        }
        if (streamRef.current) {
          rafIdRef.current = requestAnimationFrame(loop);
        }
      };
      rafIdRef.current = requestAnimationFrame(loop);
    } catch {
      stopCamera();
      setScanResult({ error: 'Camera access denied or unavailable. Use the paste field below.' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-relay-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'var(--scrim)' }}
      onClick={onClose}
    >
      <div className="glass max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id="qr-relay-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
              <QrCode size={18} className="shrink-0 text-primary" aria-hidden /> Air-Gapped QR Relay
            </h2>
            <p className="text-xs text-muted">Share or verify compact Ed25519-signed alerts with zero internet.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR relay modal"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className="mt-4 flex gap-1 rounded-lg border border-line bg-surface p-0.5">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('share');
            }}
            className={`min-h-9 flex-1 rounded-md text-xs font-semibold transition-colors ${tab === 'share' ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'}`}
          >
            Share via QR
          </button>
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`min-h-9 flex-1 rounded-md text-xs font-semibold transition-colors ${tab === 'scan' ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'}`}
          >
            Scan / Verify Offline
          </button>
        </div>

        {tab === 'share' && (
          <div className="mt-4 flex flex-col items-center gap-3">
            {encodeError && <p className="w-full rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning">{encodeError}</p>}
            {!signedEntry && !encodeError && (
              <p className="w-full rounded-lg border border-line bg-surface p-3 text-xs text-muted">
                No signed alert is active yet. Receive or trigger an alert first to generate a QR relay code.
              </p>
            )}
            {qrUrl && (
              <div className="rounded-xl bg-white p-3">
                <img src={qrUrl} alt="Ed25519-signed alert QR code" className="size-52" />
              </div>
            )}
            {tokenInfo && (
              <div className="w-full">
                <div className="mb-1 flex items-center justify-between text-xs text-muted">
                  <span className="num">Payload: {tokenInfo.bytes} bytes</span>
                  <button type="button" onClick={copyToken} className="inline-flex items-center gap-1 text-primary hover:underline">
                    {copied ? <><Check size={12} aria-hidden /> Copied</> : <><Copy size={12} aria-hidden /> Copy ZS1 token</>}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={2}
                  value={tokenInfo.token}
                  className="w-full resize-none rounded-lg border border-line bg-surface p-2 font-mono text-[11px] text-muted"
                />
              </div>
            )}
          </div>
        )}

        {tab === 'scan' && (
          <div className="mt-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={scanning ? stopCamera : startCameraScan}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-primary hover:text-primary"
            >
              <Camera size={14} aria-hidden /> {scanning ? 'Stop Camera' : 'Scan QR with Camera'}
            </button>
            {scanning && <video ref={videoRef} muted playsInline className="h-44 w-full rounded-xl border border-line object-cover" />}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="qr-paste" className="text-xs font-medium text-muted">Or paste relay token (ZS1:...)</label>
              <textarea
                id="qr-paste"
                rows={3}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="ZS1:..."
                className="w-full resize-none rounded-lg border border-line bg-surface p-2 font-mono text-xs text-ink outline-none focus:border-primary"
              />
              <button
                type="button"
                disabled={!pasteInput.trim()}
                onClick={() => runVerify(pasteInput)}
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 font-display text-xs font-bold text-on-primary disabled:opacity-40"
              >
                Verify Ed25519 Signature Offline
              </button>
            </div>

            {scanResult?.error && (
              <p role="alert" className="rounded-lg border border-critical/40 bg-critical/10 p-2.5 text-xs text-critical">
                {scanResult.error}
              </p>
            )}
            {scanResult?.entry && (
              <div
                className="rounded-xl border border-line p-3 text-xs"
                style={{
                  background: tint(
                    scanResult.status === 'verified' ? 'var(--color-success)' : scanResult.status === 'rejected' ? 'var(--color-critical)' : 'var(--color-warning)',
                    10,
                  ),
                }}
              >
                <p className="flex items-center gap-1.5 font-bold" style={{ color: scanResult.status === 'verified' ? 'var(--color-success)' : scanResult.status === 'rejected' ? 'var(--color-critical)' : 'var(--color-warning)' }}>
                  {scanResult.status === 'verified' ? <><ShieldCheck size={14} aria-hidden /> Verified offline</> : scanResult.status === 'rejected' ? <><ShieldAlert size={14} aria-hidden /> Tamper rejected</> : 'Unverified (public key/Ed25519 unavailable)'}
                </p>
                {scanResult.status !== 'rejected' && (
                  <>
                    <p className="mt-1.5 font-display text-sm font-bold text-ink">{scanResult.entry.payload.h}</p>
                    <p className="mt-0.5 text-muted">{scanResult.entry.payload.a}</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
