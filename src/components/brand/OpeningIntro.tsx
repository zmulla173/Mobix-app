import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

interface OpeningIntroProps {
  visible: boolean;
  mediaReady?: boolean;
  onComplete: () => void;
}

type IntroPhase = 'assemble' | 'expand' | 'done';

const PREFIX_LETTERS = ['M', 'O', 'B', 'I'] as const;

/**
 * Silky 60fps "MOBIX" opening sequence (plays on every open/reload unless reduced-motion):
 * - Act 1 ('assemble', ~2.05s): overlapping fluid rise of "M O B I", followed smoothly by
 *   the amber "X" locking in with subtle GPU pulse rings and tagline reveal.
 * - Act 2 ('expand', ~1.25s): "M O B I" gracefully glide away while the "X" sweeps to
 *   viewport center and expands smoothly into an amber portal cross-fade opening the hero.
 * - Respects prefers-reduced-motion, Escape key, Skip intro button, and 6.5s failsafe.
 */
export function OpeningIntro({ visible, mediaReady = false, onComplete }: OpeningIntroProps) {
  const xRef = useRef<HTMLSpanElement | null>(null);
  const completedRef = useRef(false);
  const [phase, setPhase] = useState<IntroPhase>('assemble');
  const [minElapsed, setMinElapsed] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [timedReady, setTimedReady] = useState(false);
  const [xCenterOffsetPx, setXCenterOffsetPx] = useState(0);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setPhase('done');
    window.dispatchEvent(new CustomEvent('mons:hero-reveal'));
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      finish();
      return;
    }

    setPhase('assemble');
    setMinElapsed(false);
    setFontsReady(false);
    setTimedReady(false);
    setXCenterOffsetPx(0);

    // Fluid, snappy cinematic cadence so every reload feels effortless
    const minTimer = window.setTimeout(() => setMinElapsed(true), 2050);
    const maxMediaWait = window.setTimeout(() => setTimedReady(true), 2450);
    const hardFailsafe = window.setTimeout(() => finish(), 6500);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => setFontsReady(true)).catch(() => setFontsReady(true));
    } else {
      setFontsReady(true);
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxMediaWait);
      window.clearTimeout(hardFailsafe);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, finish]);

  useEffect(() => {
    if (!visible || phase !== 'assemble') return;
    if (!minElapsed) return;
    if (!(fontsReady && (mediaReady || timedReady))) return;

    if (xRef.current && typeof window !== 'undefined') {
      const rect = xRef.current.getBoundingClientRect();
      const currentCenterX = rect.left + rect.width * 0.5;
      const viewportCenterX = window.innerWidth * 0.5;
      setXCenterOffsetPx(viewportCenterX - currentCenterX);
    }

    setPhase('expand');

    // Start the hero entrance right as the portal opens for seamless handoff
    const revealTimer = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('mons:hero-reveal'));
    }, 560);

    const doneTimer = window.setTimeout(() => {
      finish();
    }, 1250);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible, phase, minElapsed, fontsReady, mediaReady, timedReady, finish]);

  if (!visible || phase === 'done') return null;

  const isExpanding = phase === 'expand';

  return (
    <div
      id="ld"
      role="dialog"
      aria-modal="true"
      aria-label="MOBIX opening sequence"
      className={`fixed inset-0 z-50 overflow-hidden bg-[#0B1922] select-none ${
        isExpanding ? 'mobix-intro-fade pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Subtle misty ocean-slate radial depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(58% 48% at 50% 48%, rgba(75,110,128,0.42) 0%, transparent 70%), linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 64px 64px, 64px 64px',
        }}
      />

      {/* Horizontal precision scan beam */}
      <div
        aria-hidden="true"
        className="mobix-intro-scan pointer-events-none absolute top-1/2 left-0 right-0 h-px -translate-y-1/2"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(245,183,0,0.68) 50%, transparent 100%)',
        }}
      />

      {/* Seamless amber portal wash synced with X expansion */}
      {isExpanding && (
        <div
          aria-hidden="true"
          className="mobix-intro-x-cover pointer-events-none fixed inset-0 z-20"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, #F5B700 0%, #D99200 62%, #0B1922 120%)',
          }}
        />
      )}

      {/* Centered "MOBIX" wordmark + expanding amber X */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-6">
        <div className="relative flex items-baseline justify-center">
          {/* Concentric amber energy rings + ambient bloom behind X */}
          <span
            aria-hidden="true"
            className="mobix-glow-bloom pointer-events-none absolute left-1/2 top-1/2 w-[380px] h-[380px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(245,183,0,0.32) 0%, rgba(245,183,0,0.08) 50%, transparent 74%)',
              animationDelay: '520ms',
              opacity: isExpanding ? 0 : undefined,
              transition: isExpanding ? 'opacity 260ms ease-out' : undefined,
            }}
          />
          <span
            aria-hidden="true"
            className="mobix-ring-pulse pointer-events-none absolute left-1/2 top-1/2 w-[230px] h-[230px] rounded-full border border-[#F5B700]/55"
            style={{ animationDelay: '720ms' }}
          />
          <span
            aria-hidden="true"
            className="mobix-ring-pulse pointer-events-none absolute left-1/2 top-1/2 w-[310px] h-[310px] rounded-full border border-white/16"
            style={{ animationDelay: '900ms' }}
          />

          <div
            className="relative flex items-baseline tracking-[-0.05em]"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: 'clamp(44px, 9.2vw, 114px)',
              lineHeight: 0.95,
            }}
          >
            {PREFIX_LETTERS.map((ch, idx) => (
              <span
                key={ch}
                className="mobix-letter-rise text-[#F4F8FB]"
                style={{
                  animationDelay: `${120 + idx * 120}ms`,
                  opacity: isExpanding ? 0 : undefined,
                  transform: isExpanding ? 'translate3d(-22px, 0, 0) scale(0.94)' : undefined,
                  transition: isExpanding
                    ? 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 340ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : undefined,
                }}
              >
                {ch}
              </span>
            ))}

            <span
              ref={xRef}
              className={
                isExpanding
                  ? 'mobix-intro-x-expand relative z-30 text-[#F5B700]'
                  : 'mobix-x-pop relative z-30 text-[#F5B700]'
              }
              style={
                {
                  '--x-center-dx': `${xCenterOffsetPx}px`,
                  animationDelay: isExpanding ? '0ms' : '640ms',
                  marginLeft: '0.02em',
                } as CSSProperties
              }
            >
              X
            </span>
          </div>
        </div>

        <p
          className="mobix-letter-rise mt-5 text-[11px] sm:text-xs font-medium uppercase tracking-[0.28em] text-[#A9C0CD] text-center"
          style={{
            fontFamily: 'var(--font-mono)',
            animationDelay: '880ms',
            opacity: isExpanding ? 0 : undefined,
            transition: isExpanding ? 'opacity 240ms ease-out' : undefined,
          }}
        >
          Verified hardware without the noise
        </p>
      </div>

      {/* Bottom progress hairline synced with Act 1 */}
      <div
        aria-hidden="true"
        className="fixed left-0 right-0 bottom-0 h-[3px] z-20 pointer-events-none bg-white/10"
        style={{
          opacity: isExpanding ? 0 : 1,
          transition: isExpanding ? 'opacity 220ms ease-out' : undefined,
        }}
      >
        <div
          className="mobix-progress-fill h-full w-full"
          style={{
            background: 'linear-gradient(90deg, #C97D00 0%, #F5B700 68%, #FFFFFF 100%)',
          }}
        />
      </div>

      {!isExpanding && (
        <button
          type="button"
          onClick={finish}
          className="fixed bottom-6 right-6 z-20 min-h-11 px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#F4F8FB] border border-white/20 bg-white/10 hover:bg-[#F5B700] hover:text-[#0B1820] hover:border-[#F5B700] transition-colors duration-200 rounded-xl cursor-pointer whitespace-nowrap"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          Skip intro
        </button>
      )}
    </div>
  );
}
