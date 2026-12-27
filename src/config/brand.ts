/**
 * Mobix visual and motion brand invariants.
 * Master Prompt design rules override legacy GetSetMobiles color/animation docs.
 */

export const BRAND = {
  name: 'Mobix',
  prefix: 'Mobi',
  accentLetter: 'x',
  colors: {
    black: '#000000',
    red: '#DC2626',
    white: '#FFFFFF',
  },
  layout: {
    desktopSidebar: true,
    desktopCardsPerRow: { min: 3, max: 4 },
    dealsPageEnabled: false,
    chatWidgetPosition: 'bottom-right' as const,
  },
  motion: {
    openingAnimationSkippable: true,
    respectReducedMotion: true,
    /** Hard constraint: zero animation on phone images anywhere in the app. */
    animatePhoneImages: false,
    /** Hard constraint: zero animation on battery health or source text anywhere. */
    animateBatteryInfo: false,
  },
} as const;
