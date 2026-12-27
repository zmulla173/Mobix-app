import {
  ArrowDown,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { resolveShowcaseTheme } from '../../config/colorSwatch.ts';
import { formatMoney } from '../../config/regions.ts';
import { getContourSvgDataUrl } from './contourSvg.ts';
import {
  getPhoneCutoutUrl,
  HERO_SLIDE_PHONES,
  type HeroSlidePhone,
} from './phoneCutout.ts';
import type { MobixStudioEngine } from './three/MobixStudioEngine.ts';
import { getPhone3DConfig, type CameraPresetId } from './three/types.ts';

export interface HardwareSpecPiece {
  id: string;
  name: string;
  specs: readonly [string, string, string];
}

interface MonsUnmaskHeroProps {
  totalListings?: number;
  onOpenBrowse?: () => void;
  onScrollToCatalog?: () => void;
  onMediaReady?: () => void;
}

const WORDMARK_LETTERS = ['M', 'O', 'B', 'I', 'X'] as const;

const PRESET_OPTIONS: ReadonlyArray<{ id: CameraPresetId; label: string }> = [
  { id: 'hero', label: 'Hero' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'side', label: 'Side' },
];

const SWITCH_INTERVAL_STEPS = [8, 12, 5, 0] as const;
type SwitchIntervalSec = (typeof SWITCH_INTERVAL_STEPS)[number];

function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Interactive procedural Three.js 3D flagship showcase on a non-glass
 * adaptive matte studio stage with collapsible bottom dock, drag-to-orbit
 * inspection, camera presets, exploded hardware layers, and automatic
 * cutout fallback when WebGL is unavailable.
 */
export function MonsUnmaskHero({
  totalListings,
  onOpenBrowse,
  onScrollToCatalog,
  onMediaReady,
}: MonsUnmaskHeroProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MobixStudioEngine | null>(null);

  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  const [webglActive, setWebglActive] = useState<boolean>(() => supportsWebGL());
  const [activeIndex, setActiveIndex] = useState(0);
  const [outgoingPhone, setOutgoingPhone] = useState<HeroSlidePhone | null>(null);
  const [slideTick, setSlideTick] = useState(0);
  const [slideDirection, setSlideDirection] = useState<'fwd' | 'bwd'>('fwd');
  const [autoRotate, setAutoRotate] = useState(true);
  const [switchIntervalSec, setSwitchIntervalSec] = useState<SwitchIntervalSec>(8);
  const [dockHovered, setDockHovered] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('hero');
  const [explode, setExplode] = useState(0);
  const [cutoutUrls, setCutoutUrls] = useState<Record<string, string>>({});
  const [specOpen, setSpecOpen] = useState<HardwareSpecPiece | null>(null);
  const [revealStarted, setRevealStarted] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return prefersReduced || !document.getElementById('ld');
  });

  const contourUrl = useMemo(() => getContourSvgDataUrl(), []);
  const activePhone = HERO_SLIDE_PHONES[activeIndex];
  const theme = useMemo(
    () => resolveShowcaseTheme(activePhone.themeColor),
    [activePhone.themeColor]
  );
  const finish3D = useMemo(() => getPhone3DConfig(activePhone.id), [activePhone.id]);
  const latestEngineStateRef = useRef({
    config: finish3D,
    rimHex: theme.glow,
    isDarkStage: theme.isDark,
    explode,
    autoRotate: autoRotate && !specOpen && !prefersReduced,
    reducedMotion: prefersReduced,
  });
  latestEngineStateRef.current = {
    config: finish3D,
    rimHex: theme.glow,
    isDarkStage: theme.isDark,
    explode,
    autoRotate: autoRotate && !specOpen && !prefersReduced,
    reducedMotion: prefersReduced,
  };

  // Respect OS reduced-motion preference dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setPrefersReduced(mq.matches);
      if (mq.matches) {
        setRevealStarted(true);
        setAutoRotate(false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Wait for opening intro reveal event
  useEffect(() => {
    if (prefersReduced) {
      setRevealStarted(true);
      return;
    }
    const triggerReveal = () => setRevealStarted(true);
    window.addEventListener('mons:hero-reveal', triggerReveal);
    const fallbackTimer = window.setTimeout(triggerReveal, 3200);
    return () => {
      window.removeEventListener('mons:hero-reveal', triggerReveal);
      window.clearTimeout(fallbackTimer);
    };
  }, [prefersReduced]);

  // Preload fallback studio cutouts only when WebGL is inactive
  useEffect(() => {
    if (webglActive) return;
    let mounted = true;
    getPhoneCutoutUrl(HERO_SLIDE_PHONES[0])
      .then((url) => {
        if (!mounted) return;
        setCutoutUrls((prev) => ({ ...prev, [HERO_SLIDE_PHONES[0].id]: url }));
        onMediaReady?.();
      })
      .catch(() => onMediaReady?.());

    for (const phone of HERO_SLIDE_PHONES.slice(1)) {
      getPhoneCutoutUrl(phone)
        .then((url) => {
          if (!mounted) return;
          setCutoutUrls((prev) => ({ ...prev, [phone.id]: url }));
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
    };
  }, [webglActive, onMediaReady]);

  // Mount imperative Three.js studio engine lazily inside isolated ref host
  useEffect(() => {
    if (!webglActive) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let engine: MobixStudioEngine | null = null;

    import('./three/MobixStudioEngine.ts')
      .then(({ MobixStudioEngine: EngineClass }) => {
        if (cancelled) return;
        try {
          engine = new EngineClass(
            host,
            latestEngineStateRef.current,
            {
              onReady: () => onMediaReady?.(),
              onUserInteract: () => setAutoRotate(false),
              onContextLost: () => setWebglActive(false),
            }
          );
          engineRef.current = engine;
        } catch {
          setWebglActive(false);
          onMediaReady?.();
        }
      })
      .catch(() => {
        if (cancelled) return;
        setWebglActive(false);
        onMediaReady?.();
      });

    return () => {
      cancelled = true;
      if (engine) engine.dispose();
      engineRef.current = null;
    };
    // Intentionally initialize once per WebGL session; dynamic state streams via updateState
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglActive]);

  // Push declarative state updates into the imperative Three.js engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.updateState({
      config: finish3D,
      rimHex: theme.glow,
      isDarkStage: theme.isDark,
      explode,
      autoRotate: autoRotate && !specOpen && !prefersReduced,
      reducedMotion: prefersReduced,
    });
  }, [finish3D, theme.glow, theme.isDark, explode, autoRotate, specOpen, prefersReduced]);

  // Clear fallback outgoing phone cleanly after exit slide
  useEffect(() => {
    if (!outgoingPhone) return;
    const timer = window.setTimeout(() => setOutgoingPhone(null), 860);
    return () => window.clearTimeout(timer);
  }, [outgoingPhone]);

  const switchToIndex = useCallback(
    (nextIndex: number) => {
      const total = HERO_SLIDE_PHONES.length;
      const normalized = ((nextIndex % total) + total) % total;
      if (normalized === activeIndex) return;
      setSlideDirection(nextIndex >= activeIndex ? 'fwd' : 'bwd');
      setOutgoingPhone(HERO_SLIDE_PHONES[activeIndex]);
      setActiveIndex(normalized);
      setSlideTick((t) => t + 1);
      setSpecOpen(null);
    },
    [activeIndex]
  );

  const isTimerTicking =
    switchIntervalSec > 0 &&
    autoRotate &&
    !dockHovered &&
    !specOpen &&
    explode === 0 &&
    !prefersReduced &&
    revealStarted;

  // Auto-switch timer cycling across all 6 flagship 3D phones
  useEffect(() => {
    if (!isTimerTicking) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      switchToIndex(activeIndex + 1);
    }, switchIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [isTimerTicking, switchIntervalSec, activeIndex, switchToIndex]);

  const cycleSwitchInterval = useCallback(() => {
    setSwitchIntervalSec((curr) => {
      const idx = SWITCH_INTERVAL_STEPS.indexOf(curr);
      const next = SWITCH_INTERVAL_STEPS[(idx + 1) % SWITCH_INTERVAL_STEPS.length];
      if (next > 0) setAutoRotate(true);
      return next;
    });
  }, []);

  const handleSelectPreset = useCallback((preset: CameraPresetId) => {
    setActivePreset(preset);
    setAutoRotate(false);
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleResetView = useCallback(() => {
    setExplode(0);
    setActivePreset('hero');
    setSpecOpen(null);
    engineRef.current?.resetView();
  }, []);

  // Global keyboard shortcuts inside hero context (H toggle dock, R reset view, Esc close spec)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (event.key === 'Escape' && specOpen) {
        setSpecOpen(null);
      } else if (
        (event.key === 'h' || event.key === 'H') &&
        stageRef.current?.contains(document.activeElement)
      ) {
        event.preventDefault();
        setDockExpanded((prev) => !prev);
      } else if (
        (event.key === 'r' || event.key === 'R') &&
        stageRef.current?.contains(document.activeElement)
      ) {
        event.preventDefault();
        handleResetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [specOpen, handleResetView]);

  const handleStageKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      switchToIndex(activeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      switchToIndex(activeIndex - 1);
    }
  };

  const openHardwareSpec = (piece: HardwareSpecPiece, preset?: CameraPresetId) => {
    const closing = specOpen?.id === piece.id;
    setSpecOpen(closing ? null : piece);
    if (!closing && preset && webglActive) {
      setActivePreset(preset);
      setAutoRotate(false);
      engineRef.current?.setCameraPreset(preset);
    }
  };

  const stageStyle = {
    '--stage-bg-a': theme.bgA,
    '--stage-bg-b': theme.bgB,
    '--stage-bg-deep': theme.bgDeep,
    '--stage-glow': theme.glow,
    '--stage-ink': theme.ink,
    '--stage-sub': theme.sub,
    '--stage-accent': theme.accent,
  } as CSSProperties;

  // Solid matte surfaces ONLY (zero backdrop-filter over active WebGL canvas)
  const dockSurfaceStyle: CSSProperties = theme.isDark
    ? {
        backgroundColor: 'rgba(15, 19, 26, 0.94)',
        borderColor: 'rgba(255, 255, 255, 0.16)',
        color: '#F8FAFC',
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderColor: 'rgba(17, 17, 17, 0.14)',
        color: '#111111',
      };

  const subtleBtnClass = theme.isDark
    ? 'border-white/16 bg-[#1C222C] text-[#E2E8F0] hover:border-[#F5B700] hover:text-white'
    : 'border-black/14 bg-[#F2F4F7] text-[#1E293B] hover:border-[#111111] hover:text-[#111111]';

  const chipStyle = (active: boolean): CSSProperties =>
    active
      ? {
          backgroundColor: theme.chipBg,
          color: theme.chipInk,
          borderColor: theme.chipBg,
        }
      : theme.isDark
        ? {
            backgroundColor: 'rgba(15, 19, 26, 0.92)',
            color: '#F1F5F9',
            borderColor: 'rgba(255, 255, 255, 0.18)',
          }
        : {
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            color: '#111111',
            borderColor: 'rgba(17, 17, 17, 0.14)',
          };

  const wmShiftClass =
    prefersReduced || slideTick === 0
      ? ''
      : slideDirection === 'fwd'
        ? 'mons-wm-shift-fwd'
        : 'mons-wm-shift-bwd';

  return (
    <section
      ref={stageRef}
      id="stage"
      tabIndex={-1}
      aria-label="Mobix interactive 3D smartphone showcase"
      onKeyDown={handleStageKeyDown}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, select, input, label, [role="dialog"]')) return;
        if (specOpen) setSpecOpen(null);
      }}
      style={stageStyle}
      className={`mons-hero relative w-full rounded-[28px] sm:rounded-[34px] border overflow-hidden select-none focus:outline-none ${
        theme.isDark ? 'border-white/15' : 'border-black/10'
      }`}
    >
      {/* Topographic matte studio contour texture */}
      <img
        src={contourUrl}
        alt=""
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full object-cover z-0 ${
          theme.isDark ? 'opacity-28' : 'opacity-22'
        }`}
      />

      {/* Main 3D Stage Frame */}
      <div className="relative flex flex-col lg:block overflow-hidden lg:h-[640px] xl:h-[680px]">
        {/* Giant MOBIX wordmark layered behind the 3D handset */}
        <div
          key={`wm-shift-${slideTick}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-14 sm:top-16 lg:inset-0 flex items-start lg:items-center justify-center overflow-hidden z-[1] ${wmShiftClass}`}
        >
          <span
            className="font-display font-black uppercase tracking-[-0.04em] leading-none whitespace-nowrap"
            style={{
              fontSize: 'clamp(5.2rem, 19vw, 17.5rem)',
              color: theme.ink,
              opacity: theme.isDark ? 0.095 : 0.06,
              transition: 'color 820ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {WORDMARK_LETTERS.map((letter, idx) => (
              <span
                key={letter}
                className={
                  prefersReduced
                    ? 'inline-block'
                    : revealStarted
                      ? 'mons-wm-letter'
                      : 'opacity-0'
                }
                style={
                  !prefersReduced && revealStarted
                    ? { animationDelay: `${idx * 65}ms` }
                    : undefined
                }
              >
                {letter}
              </span>
            ))}
          </span>
        </div>

        {/* Full-Width Interactive WebGL Canvas OR Graceful Auto-Cropped Cutout Fallback */}
        {webglActive ? (
          <div
            ref={canvasHostRef}
            className={`relative w-full h-[400px] sm:h-[470px] lg:absolute lg:inset-0 lg:h-full z-10 cursor-grab active:cursor-grabbing ${
              dockExpanded ? 'lg:pb-24' : 'lg:pb-10'
            }`}
          />
        ) : (
          <div
            className="relative w-full h-[380px] sm:h-[455px] lg:absolute lg:inset-0 lg:h-full pointer-events-none overflow-hidden z-10"
            style={{ perspective: '1600px' }}
          >
            <div
              key={`pedestal-${activePhone.id}-${slideTick}`}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 ${
                prefersReduced ? '' : revealStarted ? 'mons-pedestal-in' : 'opacity-0'
              }`}
            >
              <div
                className="absolute left-1/2 bottom-10 lg:bottom-24 -translate-x-1/2 w-[260px] sm:w-[340px] lg:w-[400px] h-8 rounded-full"
                style={{
                  background: theme.isDark
                    ? 'radial-gradient(ellipse at center, rgba(0,0,0,0.62) 0%, transparent 72%)'
                    : 'radial-gradient(ellipse at center, rgba(17,17,17,0.22) 0%, transparent 72%)',
                }}
              />
            </div>

            {outgoingPhone && !prefersReduced && (
              <div
                key={`out-${outgoingPhone.id}-${slideTick}`}
                aria-hidden="true"
                className="mons-phone-slide-out-right absolute inset-0 flex items-center justify-center p-4 pb-16 lg:pb-28"
              >
                <img
                  src={cutoutUrls[outgoingPhone.id] ?? outgoingPhone.imageUrl}
                  alt=""
                  className="h-[92%] max-h-[540px] w-auto max-w-[88%] object-contain"
                />
              </div>
            )}

            <div
              key={`in-${activePhone.id}-${slideTick}`}
              className={`absolute inset-0 flex items-center justify-center p-4 pb-16 lg:pb-28 ${
                prefersReduced
                  ? ''
                  : revealStarted
                    ? 'mons-phone-slide-in-left'
                    : 'opacity-0'
              }`}
            >
              <img
                src={cutoutUrls[activePhone.id] ?? activePhone.imageUrl}
                alt={activePhone.alt}
                decoding="async"
                fetchPriority="high"
                className="h-[92%] max-h-[540px] w-auto max-w-[88%] object-contain"
              />
            </div>
          </div>
        )}

        {/* Top-Left Compact Verified Badge & Hardware Inspect Chips */}
        <div className="hidden lg:flex flex-col items-start gap-2 absolute left-7 xl:left-9 top-7 xl:top-8 z-20 pointer-events-none">
          <p
            className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] mb-0.5"
            style={{ color: theme.sub }}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {totalListings !== undefined
                ? `${totalListings} verified listings`
                : 'Verified hardware'}
            </span>
          </p>

          {[
            { tag: activePhone.tagPrimary, preset: 'rear' as CameraPresetId },
            { tag: activePhone.tagSecondary, preset: 'side' as CameraPresetId },
          ].map(({ tag, preset }) => {
            const active = specOpen?.id === tag.title;
            return (
              <button
                key={tag.title}
                type="button"
                onClick={() =>
                  openHardwareSpec(
                    {
                      id: tag.title,
                      name: tag.title,
                      specs: tag.specs,
                    },
                    preset
                  )
                }
                aria-expanded={active}
                style={chipStyle(active)}
                className="pointer-events-auto mobix-tactile inline-flex items-center gap-2 min-h-9 px-3.5 rounded-xl border font-mono text-[10px] font-semibold uppercase tracking-[0.1em] cursor-pointer whitespace-nowrap shadow-xs"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? theme.chipInk : activePhone.swatchHex }}
                />
                <span>{tag.label}</span>
              </button>
            );
          })}
        </div>

        {/* Top-Right Quiet Catalog Jump & Orbit Hint */}
        <div className="hidden lg:flex flex-col items-end gap-2 absolute right-7 xl:right-9 top-7 xl:top-8 z-20 pointer-events-none">
          <p
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
            style={{ color: theme.sub }}
          >
            {theme.label} · {webglActive ? 'Drag to orbit' : 'Studio preview'}
          </p>
          <button
            type="button"
            onClick={() => onScrollToCatalog?.()}
            style={{ color: theme.ink }}
            className="pointer-events-auto group inline-flex items-center gap-1.5 text-xs font-bold hover:opacity-75 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span>Scroll to catalog</span>
            <ArrowDown
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Solid Matte Hardware Spec Popover (Zero backdrop-blur over WebGL) */}
        {specOpen && (
          <div
            role="dialog"
            aria-label={`${specOpen.name} specifications`}
            style={dockSurfaceStyle}
            className={`absolute left-1/2 -translate-x-1/2 top-4 sm:top-5 lg:translate-x-0 lg:left-7 xl:left-9 lg:top-[152px] z-30 w-[min(276px,calc(100%-2rem))] rounded-2xl border p-4 shadow-2xl ${
              prefersReduced ? '' : 'mons-spec-in'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 pb-2.5 border-b ${
                theme.isDark ? 'border-white/12' : 'border-black/10'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: theme.isDark ? '#F5B700' : theme.accent }}
                />
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] truncate">
                  {specOpen.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSpecOpen(null)}
                aria-label="Close specifications"
                className={`h-7 w-7 rounded-lg grid place-items-center transition-colors cursor-pointer shrink-0 ${
                  theme.isDark
                    ? 'text-[#94A3B8] hover:text-white hover:bg-white/10'
                    : 'text-[#64748B] hover:text-[#111111] hover:bg-black/5'
                }`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ul
              className={`divide-y pt-1 text-xs font-medium ${
                theme.isDark
                  ? 'divide-white/10 text-[#E2E8F0]'
                  : 'divide-black/8 text-[#334155]'
              }`}
            >
              {specOpen.specs.map((line) => (
                <li key={line} className="py-2">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Collapsible Bottom-Center Solid Matte Dock */}
        <div
          onMouseEnter={() => setDockHovered(true)}
          onMouseLeave={() => setDockHovered(false)}
          className="relative z-20 px-3 pb-3 sm:px-5 sm:pb-5 lg:px-0 lg:pb-0 lg:absolute lg:inset-x-6 xl:inset-x-8 lg:bottom-5 flex justify-center pointer-events-none"
        >
          {!dockExpanded ? (
            /* Collapsed Compact Pill */
            <div
              style={dockSurfaceStyle}
              className="pointer-events-auto relative overflow-hidden flex items-center gap-3 px-3.5 py-2 rounded-2xl border shadow-xl max-w-full"
            >
              {switchIntervalSec > 0 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                    theme.isDark ? 'bg-white/10' : 'bg-black/8'
                  }`}
                >
                  <div
                    key={`bar-c-${slideTick}-${switchIntervalSec}`}
                    className="mons-switch-bar h-full w-full bg-[#F5B700]"
                    style={{
                      animationDuration: `${switchIntervalSec}s`,
                      animationPlayState: isTimerTicking ? 'running' : 'paused',
                    }}
                  />
                </div>
              )}
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/20 dark:ring-white/30"
                style={{ backgroundColor: activePhone.swatchHex }}
              />
              <span className="font-display font-semibold text-xs sm:text-sm truncate">
                {activePhone.deviceName}
              </span>
              <span className="hidden sm:inline font-mono font-bold text-xs tabular-nums opacity-85 shrink-0">
                {formatMoney({ amountMinor: activePhone.priceInr * 100, currency: 'INR' })}
              </span>
              <button
                type="button"
                onClick={() => setDockExpanded(true)}
                aria-expanded={false}
                aria-label="Show 3D showcase controls"
                title="Show controls (H)"
                className={`mobix-tactile inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${subtleBtnClass}`}
              >
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Controls</span>
              </button>
              <button
                type="button"
                onClick={() => (onOpenBrowse ? onOpenBrowse() : onScrollToCatalog?.())}
                className="mobix-btn-sheen mobix-tactile inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#F5B700] text-[#0B1820] text-[11px] font-bold hover:bg-[#FFCA28] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Browse</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            /* Expanded Full Horizontal Matte Studio Dock */
            <div
              style={dockSurfaceStyle}
              className="pointer-events-auto relative overflow-hidden w-full max-w-[1060px] rounded-2xl border p-3.5 sm:p-4 shadow-2xl flex flex-col gap-3"
            >
              {/* Auto-Switch Timer Hairline Progress Bar */}
              {switchIntervalSec > 0 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] ${
                    theme.isDark ? 'bg-white/10' : 'bg-black/8'
                  }`}
                >
                  <div
                    key={`bar-e-${slideTick}-${switchIntervalSec}`}
                    className="mons-switch-bar h-full w-full bg-[#F5B700]"
                    style={{
                      animationDuration: `${switchIntervalSec}s`,
                      animationPlayState: isTimerTicking ? 'running' : 'paused',
                    }}
                  />
                </div>
              )}
              {/* Row 1: Identity, Price, Prev/Next & Collapse */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 rounded-full shrink-0 ring-1 ${
                      theme.isDark ? 'ring-white/30' : 'ring-black/20'
                    }`}
                    style={{ backgroundColor: activePhone.swatchHex }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-[0.12em] truncate ${
                          theme.isDark ? 'text-[#94A3B8]' : 'text-[#52525B]'
                        }`}
                      >
                        {String(activeIndex + 1).padStart(2, '0')} /{' '}
                        {String(HERO_SLIDE_PHONES.length).padStart(2, '0')} ·{' '}
                        {activePhone.collectionLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h1 className="font-display font-semibold text-base sm:text-lg tracking-[-0.02em] truncate">
                        {activePhone.deviceName}
                      </h1>
                      <span
                        className={`hidden sm:inline text-xs truncate ${
                          theme.isDark ? 'text-[#94A3B8]' : 'text-[#52525B]'
                        }`}
                      >
                        {activePhone.finishSpec}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <span className="font-mono font-bold text-sm sm:text-base tabular-nums mr-1">
                    {formatMoney({ amountMinor: activePhone.priceInr * 100, currency: 'INR' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchToIndex(activeIndex - 1)}
                    aria-label="Previous flagship phone"
                    className={`mobix-tactile h-8 w-8 rounded-lg border grid place-items-center cursor-pointer ${subtleBtnClass}`}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => switchToIndex(activeIndex + 1)}
                    aria-label="Next flagship phone"
                    className={`mobix-tactile h-8 w-8 rounded-lg border grid place-items-center cursor-pointer ${subtleBtnClass}`}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockExpanded(false)}
                    aria-expanded={true}
                    aria-label="Hide 3D showcase controls"
                    title="Hide controls (H)"
                    className={`mobix-tactile inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${subtleBtnClass}`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Hide</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Swatches · Camera Presets · Explode Slider · Rotate/Reset · CTA */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t ${
                  theme.isDark ? 'border-white/10' : 'border-black/10'
                }`}
              >
                {/* Finish Swatches */}
                <div
                  role="group"
                  aria-label="Switch flagship finish"
                  className="flex items-center gap-1.5"
                >
                  {HERO_SLIDE_PHONES.map((phone, idx) => {
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={phone.id}
                        type="button"
                        onClick={() => switchToIndex(idx)}
                        aria-label={`View ${phone.deviceName}`}
                        aria-pressed={active}
                        title={phone.deviceName}
                        className="h-7 flex items-center justify-center cursor-pointer transition-all duration-200"
                        style={{ width: active ? '26px' : '15px' }}
                      >
                        <span
                          className="block h-2.5 w-full rounded-full transition-all duration-200"
                          style={{
                            backgroundColor: phone.swatchHex,
                            opacity: active ? 1 : 0.48,
                            boxShadow: active
                              ? theme.isDark
                                ? '0 0 0 2px #0F131A, 0 0 0 3.5px #F5B700'
                                : '0 0 0 2px #FFFFFF, 0 0 0 3.5px #111111'
                              : 'none',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Interactive 3D Controls (shown when WebGL is live) */}
                {webglActive && (
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    {/* Camera Presets */}
                    <div
                      role="group"
                      aria-label="Camera angles"
                      className="flex items-center gap-1"
                    >
                      {PRESET_OPTIONS.map((preset) => {
                        const isActive = activePreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectPreset(preset.id)}
                            aria-pressed={isActive}
                            className={`mobix-tactile h-8 px-2.5 rounded-lg border font-mono text-[10px] font-semibold uppercase tracking-[0.08em] cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-[#F5B700] border-[#F5B700] text-[#0B1820]'
                                : subtleBtnClass
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Exploded View Slider */}
                    <label className="flex items-center gap-2 min-w-[140px]">
                      <Layers
                        className={`h-3.5 w-3.5 shrink-0 ${
                          theme.isDark ? 'text-[#94A3B8]' : 'text-[#52525B]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-[0.08em] shrink-0 ${
                          theme.isDark ? 'text-[#CBD5E1]' : 'text-[#334155]'
                        }`}
                      >
                        Explode
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(explode * 100)}
                        onChange={(e) => setExplode(Number(e.target.value) / 100)}
                        aria-label="Exploded view layer separation"
                        className="mobix-range w-20 sm:w-24 cursor-pointer"
                      />
                    </label>

                    {/* Auto-Switch Timer, Play/Pause & Reset */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={cycleSwitchInterval}
                        aria-label={
                          switchIntervalSec > 0
                            ? `Auto-switch timer ${switchIntervalSec} seconds. Click to change.`
                            : 'Auto-switch timer off. Click to enable.'
                        }
                        title="Cycle auto-switch interval (8s / 12s / 5s / Off)"
                        className={`mobix-tactile inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border font-mono text-[10px] font-semibold uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap ${
                          switchIntervalSec > 0 && autoRotate
                            ? 'border-[#F5B700] text-[#F5B700] bg-[#F5B700]/10'
                            : subtleBtnClass
                        }`}
                      >
                        <Timer className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{switchIntervalSec > 0 ? `${switchIntervalSec}s` : 'Off'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoRotate((prev) => !prev)}
                        aria-pressed={autoRotate}
                        aria-label={
                          autoRotate
                            ? 'Pause auto-switch and rotation'
                            : 'Resume auto-switch and rotation'
                        }
                        title={autoRotate ? 'Pause auto-switch' : 'Resume auto-switch'}
                        className={`mobix-tactile h-8 w-8 rounded-lg border grid place-items-center cursor-pointer ${
                          autoRotate
                            ? 'bg-[#F5B700] border-[#F5B700] text-[#0B1820]'
                            : subtleBtnClass
                        }`}
                      >
                        {autoRotate ? (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleResetView}
                        aria-label="Reset 3D camera view"
                        title="Reset view (R)"
                        className={`mobix-tactile h-8 w-8 rounded-lg border grid place-items-center cursor-pointer ${subtleBtnClass}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary Marketplace CTA */}
                <button
                  type="button"
                  onClick={() => (onOpenBrowse ? onOpenBrowse() : onScrollToCatalog?.())}
                  className="mobix-btn-sheen mobix-tactile group inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#F5B700] text-[#0B1820] text-xs font-bold hover:bg-[#FFCA28] cursor-pointer whitespace-nowrap shadow-xs shrink-0 ml-auto lg:ml-0"
                >
                  <span>Browse Phones</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
