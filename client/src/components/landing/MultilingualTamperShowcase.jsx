import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Globe2, RotateCcw, ShieldAlert, ShieldCheck, Volume2 } from 'lucide-react';
import { canonicalize, compactSize } from '@zerosignal/shared';
import { SPRING_PILL, VIEWPORT_ONCE, useMotionDisabled } from '../../lib/motion.js';
import { buildCycloneCompactAlert, createEphemeralSigner } from '../../lib/guestSandbox.js';

const LANG_PREVIEWS = [
  { code: 'en', name: 'English', native: 'English', offline: true, bcp47: 'en-IN', text: 'CRITICAL: Move away from coastal roads immediately. Cyclone landfall expected in 45 min.' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', offline: true, bcp47: 'ta-IN', text: 'அவசரம்: கடற்கரை சாலைகளிலிருந்து உடனடியாக விலகுங்கள். 45 நிமிடங்களில் புயல் கரையைக் கடக்கும்.' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', offline: true, bcp47: 'hi-IN', text: 'आपातकाल: तटीय सड़कों से तुरंत दूर हटें। 45 मिनट में चक्रवात के टकराने की संभावना है।' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', offline: true, bcp47: 'te-IN', text: 'అత్యవసరం: తీరప్రాంత రహదారుల నుండి వెంటనే దూరంగా వెళ్లండి. 45 నిమిషాల్లో తుఫాను తీరం దాటే అవకాశం.' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', offline: false, bcp47: 'ml-IN', text: 'അടിയന്തിരം: തീരദേശ റോഡുകളിൽ നിന്ന് ഉടൻ മാറുക. 45 മിനിറ്റിനുള്ളിൽ ചുഴലിക്കാറ്റ് കര തൊടും.' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', offline: false, bcp47: 'kn-IN', text: 'ತುರ್ತು: ಕರಾವಳಿ ರಸ್ತೆಗಳಿಂದ ತಕ್ಷಣ ದೂರ ಸರಿಯಿರಿ. 45 ನಿಮಿಷಗಳಲ್ಲಿ ಚಂಡಮಾರುತ ಅಪ್ಪಳಿಸುವ ಸಾಧ್ಯತೆ.' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', offline: false, bcp47: 'bn-IN', text: 'জরুরি: উপকূলীয় রাস্তা থেকে অবিলম্বে সরে যান। ৪৫ মিনিটের মধ্যে ঘূর্ণিঝড় আঘাত হানতে পারে।' },
];

export default function MultilingualTamperShowcase() {
  const motionDisabled = useMotionDisabled();
  const [lang, setLang] = useState('en');
  const [ttsStatus, setTtsStatus] = useState('');

  useEffect(() => () => {
    try {
      window.speechSynthesis?.cancel?.();
    } catch {
      /* ignore */
    }
  }, []);

  const initial = useMemo(() => buildCycloneCompactAlert(1766246400000), []);
  const originalText = initial.payload.h ?? 'Cyclone landfall imminent';
  const [editedText, setEditedText] = useState(originalText);
  const [verifyState, setVerifyState] = useState('verified'); // 'verified' | 'tampered'
  const [cryptoMode, setCryptoMode] = useState('ed25519'); // 'ed25519' | 'canonical'
  const signerRef = useRef(null);
  const sigRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const signer = await createEphemeralSigner();
      if (!active) return;
      signerRef.current = signer;
      if (signer.supported) {
        const sig = await signer.sign(initial.payload);
        if (!active) return;
        sigRef.current = sig;
        setCryptoMode('ed25519');
      } else {
        setCryptoMode('canonical');
      }
    })();
    return () => {
      active = false;
    };
  }, [initial]);

  useEffect(() => {
    let active = true;
    const candidate = { ...initial.payload, h: editedText };
    const isExactMatch = canonicalize(candidate) === canonicalize(initial.payload);

    (async () => {
      if (signerRef.current?.supported && sigRef.current) {
        const status = await signerRef.current.verify(candidate, sigRef.current);
        if (!active) return;
        setVerifyState(status === 'verified' ? 'verified' : 'tampered');
      } else {
        if (!active) return;
        setVerifyState(isExactMatch ? 'verified' : 'tampered');
      }
    })();

    return () => {
      active = false;
    };
  }, [editedText, initial]);

  const current = LANG_PREVIEWS.find((l) => l.code === lang) ?? LANG_PREVIEWS[0];
  const candidatePayload = useMemo(() => ({ ...initial.payload, h: editedText }), [initial, editedText]);
  const sizeInfo = compactSize(candidatePayload);
  const bytes = sizeInfo.bytes;

  const speakPreview = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      setTtsStatus('Device speech preview is not supported in this browser.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(current.text);
      utt.lang = current.bcp47;
      window.speechSynthesis.speak(utt);
      setTtsStatus(`Playing ${current.name} preview via device voice (zero network call).`);
    } catch {
      setTtsStatus('Unable to start device speech preview.');
    }
  };

  return (
    <motion.section
      id="multilingual-verify"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28 }}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Multilingual & Audio Showcase */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 text-primary">
            <Globe2 size={18} aria-hidden />
            <h2 className="font-display text-xl font-bold text-ink">7-Language Alert Showcase</h2>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Switch languages to preview emergency directives. <strong className="text-ink">EN, TA, HI, TE</strong> ship bundled offline; <strong className="text-ink">ML, KN, BN</strong> translate online via Bhashini.
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Select alert language">
            {LANG_PREVIEWS.map((item) => (
              <motion.button
                key={item.code}
                type="button"
                aria-pressed={lang === item.code}
                whileTap={motionDisabled ? undefined : { scale: 0.97 }}
                onClick={() => {
                  try {
                    window.speechSynthesis?.cancel?.();
                  } catch {
                    /* ignore */
                  }
                  setLang(item.code);
                  setTtsStatus('');
                }}
                className={`relative inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  lang === item.code
                    ? 'border-primary text-primary'
                    : 'border-line text-muted hover:text-ink'
                }`}
              >
                {lang === item.code && !motionDisabled && (
                  <motion.span
                    layoutId="hero-lang-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 -z-10 rounded-lg bg-primary/15"
                    aria-hidden
                  />
                )}
                <span className="uppercase">{item.code}</span>
                <span>{item.native}</span>
              </motion.button>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-line bg-surface/60 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">{current.name} ({current.native})</span>
              <span className={current.offline ? 'text-success' : 'text-muted'}>
                {current.offline ? 'Bundled offline pack' : 'Online via Bhashini NMT/TTS'}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink">{current.text}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={speakPreview}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary"
              >
                <Volume2 size={14} aria-hidden /> Listen (device voice)
              </button>
              {ttsStatus && <span className="text-xs text-muted">{ttsStatus}</span>}
            </div>
          </div>
        </div>

        {/* Live Ed25519 Tamper Sandbox */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-primary">
              {verifyState === 'verified' ? (
                <ShieldCheck size={18} className="text-success" aria-hidden />
              ) : (
                <ShieldAlert size={18} className="text-critical" aria-hidden />
              )}
              <h2 className="font-display text-xl font-bold text-ink">Live Ed25519 Tamper Sandbox</h2>
            </div>
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                verifyState === 'verified'
                  ? 'border-success/50 bg-success/10 text-success'
                  : 'border-critical/50 bg-critical/10 text-critical'
              }`}
            >
              {verifyState === 'verified' ? <CheckCircle2 size={13} aria-hidden /> : <ShieldAlert size={13} aria-hidden />}
              {verifyState === 'verified' ? 'Verified' : 'Tampered'}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Edit even one character below without re-signing.{' '}
            {cryptoMode === 'ed25519'
              ? 'Verification runs locally via WebCrypto Ed25519.'
              : 'Preview fallback — WebCrypto Ed25519 unavailable in this environment.'}
          </p>

          <label className="mt-4 flex flex-col gap-1.5 text-xs font-medium text-muted">
            Signed alert headline
            <textarea
              aria-label="Signed alert headline"
              rows={3}
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            />
          </label>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Compact payload: <strong className="num text-ink">{bytes} bytes</strong></span>
            <button
              type="button"
              onClick={() => setEditedText(originalText)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 font-medium text-ink transition-colors hover:border-primary hover:text-primary"
            >
              <RotateCcw size={13} aria-hidden /> Reset payload
            </button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
