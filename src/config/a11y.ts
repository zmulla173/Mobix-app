/**
 * Pure accessibility and motion safety utilities (WCAG 2.2 AA + Master Prompt rules).
 * Shared between UI components and Stage 2 unit tests.
 */

export const MIN_TOUCH_TARGET_PX = 48;
export const OPENING_INTRO_SESSION_KEY = 'mobix_intro_seen_v1';

export type AnimationSlot =
  | 'opening-intro'
  | 'ui-feedback'
  | 'phone-image'
  | 'battery-info';

/**
 * Hard invariant from Master Prompt: phone images and battery info MUST NEVER animate.
 */
export function isAnimationAllowedForSlot(
  slot: AnimationSlot,
  prefersReducedMotion = false
): boolean {
  if (slot === 'phone-image' || slot === 'battery-info') return false;
  if (prefersReducedMotion) return false;
  return true;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received: ${hex}`);
  }
  const channels = [0, 2, 4].map((offset) => {
    const raw = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return raw <= 0.03928 ? raw / 12.92 : Math.pow((raw + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function shouldShowOpeningIntro(
  seenFlag: string | null,
  prefersReducedMotion: boolean
): boolean {
  if (prefersReducedMotion) return false;
  return seenFlag !== '1';
}
