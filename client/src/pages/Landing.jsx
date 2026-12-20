import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, SlidersHorizontal } from 'lucide-react';
import { DEFAULT_CONFIG, computeBandwidthTier } from '@zerosignal/shared';
import SignalLadder from '../components/SignalLadder.jsx';
import LandingNav from '../components/landing/LandingNav.jsx';
import InteractiveTierPreview from '../components/landing/InteractiveTierPreview.jsx';
import {
  ArchitectureSection,
  FeatureGridSection,
  HonestyMatrixSection,
  HowItWorksSection,
  LandingFooter,
  ScenariosSection,
} from '../components/landing/LandingSections.jsx';
import { homeFor, useAuth } from '../context/AuthContext.jsx';
import { usePwaInstall } from '../lib/pwa.js';

/** An illustration of the adaptive engine: bandwidth falls, the delivery tier follows, the message never stops. */
const SWEEP = [12000, 6500, 1800, 900, 450, 160, 60, 0];

function useSweep() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % SWEEP.length), 1700);
    return () => clearInterval(t);
  }, []);
  return SWEEP[i];
}

export default function Landing() {
  const { user } = useAuth();
  const { canShowInstallButton, promptInstall } = usePwaInstall();
  const kbps = useSweep();
  const shown = kbps <= 0 ? 'CACHED' : computeBandwidthTier(kbps, DEFAULT_CONFIG);

  return (
    <div className="min-h-dvh overflow-x-clip">
      <LandingNav />

      <main id="main">
        {/* 1. Hero section */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-10 md:grid-cols-[1.15fr_1fr] md:pt-16">
          <div>
            <h1 className="font-display text-balance text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl">
              When networks fail, information shouldn’t.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              ZeroSignal broadcasts emergency alerts that shrink to fit the connection each person actually has: video, audio, text under 1 KB, then the last verified alert from the device itself.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/sandbox"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-3 font-display font-bold text-on-primary transition hover:brightness-110"
              >
                <SlidersHorizontal size={16} aria-hidden /> Try Interactive Demo
              </Link>
              <Link
                to={user ? homeFor(user.role) : '/login'}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-6 py-3 font-medium text-ink transition-colors hover:border-primary hover:text-primary"
              >
                {user ? 'Go to Dashboard' : 'Sign in'} <ArrowRight size={16} aria-hidden />
              </Link>
              {canShowInstallButton && (
                <button
                  type="button"
                  onClick={promptInstall}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface/70 px-5 py-3 font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                >
                  <Download size={16} aria-hidden /> Install app
                </button>
              )}
            </div>
          </div>

          <figure
            className="glass m-0 rounded-2xl p-4"
            aria-label="Illustration: the delivery tier follows a falling bandwidth"
          >
            <SignalLadder tier={shown} bandwidthKbps={kbps} />
            <figcaption className="mt-3 text-xs text-muted">
              Illustration of the engine’s default thresholds, not a live feed. Scroll down to drag the link yourself.
            </figcaption>
          </figure>
        </section>

        {/* 2. Interactive bandwidth/loss/latency slider preview */}
        <InteractiveTierPreview />

        {/* 3. 4-step pipeline */}
        <HowItWorksSection />

        {/* 4. Feature deep-dive grid */}
        <FeatureGridSection />

        {/* 5. Real vs. Simulated transparency matrix */}
        <HonestyMatrixSection />

        {/* 6. Architecture overview & stack strip */}
        <ArchitectureSection />

        {/* 7. Use-case scenarios */}
        <ScenariosSection />
      </main>

      {/* 8. Footer */}
      <LandingFooter />
    </div>
  );
}
