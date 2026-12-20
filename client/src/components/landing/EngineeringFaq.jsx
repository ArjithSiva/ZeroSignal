import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { VIEWPORT_ONCE } from '../../lib/motion.js';

const FAQS = [
  {
    id: 'ed25519',
    q: 'Why Ed25519 signatures instead of a shared secret (HMAC)?',
    a: 'With HMAC, any device that verifies an alert would also hold the secret to forge one. Ed25519 lets the server keep the private signing key while every browser caches only the public key to verify alerts offline.',
  },
  {
    id: 'tiers',
    q: 'How does the <1 KB compact alert stay readable?',
    a: 'When links drop below 200 Kbps, ZeroSignal strips video, audio, and hazard photos, transmitting only the structured canonical directive (headline, action, priority, category, timestamp, and Ed25519 signature) in under 1 KB.',
  },
  {
    id: 'survival',
    q: 'What does Survival Mode do on a receiver device?',
    a: 'Survival Mode disables decorative animations, suppresses media and hazard photo downloads, and prioritizes low-power text/audio delivery so emergency devices last longer on limited battery and data.',
  },
  {
    id: 'cloudinary',
    q: 'How long are hazard photos and cached TTS audio stored?',
    a: 'Media uploaded to Cloudinary is tagged with a mandatory 30-day TTL in MongoDB (MediaAsset) and removed automatically by a scheduled daily cleanup cron job.',
  },
  {
    id: 'qr',
    q: 'How does the Air-Gapped QR Relay work without internet?',
    a: 'Any verified alert can be encoded into a compact ZS1: QR bundle containing the signed payload. A nearby phone scans it with the camera, verifies the Ed25519 signature locally in WebCrypto, and caches it to IndexedDB.',
  },
];

export default function EngineeringFaq() {
  const [openId, setOpenId] = useState(FAQS[0].id);

  return (
    <motion.section
      id="faq"
      className="mx-auto max-w-4xl scroll-mt-20 px-4 py-12"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.28 }}
    >
      <div className="mb-5 flex items-center gap-2 text-primary">
        <HelpCircle size={18} aria-hidden />
        <h2 className="font-display text-2xl font-bold text-ink">Engineering FAQ</h2>
      </div>

      <div className="flex flex-col gap-2">
        {FAQS.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `faq-panel-${item.id}`;
          return (
            <div key={item.id} className="glass overflow-hidden rounded-xl">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left font-display text-sm font-semibold text-ink transition-colors hover:bg-raised/40"
              >
                <span>{item.q}</span>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-muted transition-transform ${isOpen ? 'rotate-180 text-primary' : ''}`}
                  aria-hidden
                />
              </button>
              {isOpen && (
                <div id={panelId} className="border-t border-line px-4 py-3 text-sm leading-relaxed text-muted">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
