import { isAnimationAllowedForSlot } from '../../config/a11y.ts';
import type { AnimationSlot } from '../../config/a11y.ts';

interface SkeletonProps {
  className?: string;
  /** Enforces zero animation when slot is 'phone-image' or 'battery-info'. */
  slot?: AnimationSlot;
  label?: string;
}

/**
 * Loading placeholder. Always static (no pulse/shimmer) on phone-image and battery-info slots.
 */
export function Skeleton({
  className = 'h-4 w-full',
  slot = 'ui-feedback',
  label = 'Loading',
}: SkeletonProps) {
  const allowMotion = isAnimationAllowedForSlot(slot, false);

  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`rounded-lg bg-[#EAEAE6] ${allowMotion ? 'motion-safe:animate-pulse' : ''} ${className}`}
    />
  );
}
