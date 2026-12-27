import { BRAND } from '../../config/brand.ts';

interface MobixWordmarkProps {
  tone?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MobixWordmarkProps['size']>, string> = {
  sm: 'text-[19px] sm:text-[21px]',
  md: 'text-[24px]',
  lg: 'text-[36px]',
  xl: 'text-[54px] sm:text-[68px]',
};

/**
 * Primary MOBIX architectural wordmark:
 * Extended Archivo-900 grotesque geometry, optical negative tracking, and a
 * bespoke chamfered crimson "X" accent mark (#DC2626) matching the opening intro
 * and hero monolith typography.
 */
export function MobixWordmark({
  tone = 'light',
  size = 'md',
  className = '',
}: MobixWordmarkProps) {
  const baseColor = tone === 'dark' ? 'text-[#F4F8FB]' : 'text-[#0C1E28]';
  const accentColor = tone === 'dark' ? 'text-[#F5B700]' : 'text-[#C97D00]';
  const slashAccent = tone === 'dark' ? 'rgba(245,183,0,0.28)' : 'rgba(201,125,0,0.24)';

  return (
    <span
      className={`group/wm relative inline-flex items-baseline leading-none select-none whitespace-nowrap shrink-0 uppercase ${SIZE_CLASSES[size]} ${baseColor} ${className}`}
      style={{
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        letterSpacing: '-0.06em',
      }}
      aria-label={BRAND.name}
    >
      <span aria-hidden="true" className="relative inline-block tracking-[-0.055em]">
        {BRAND.prefix}
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-block ml-[0.02em] ${accentColor} transition-transform duration-200 group-hover/wm:scale-105`}
        style={{
          textShadow: tone === 'dark' ? '0 0 18px rgba(245, 183, 0, 0.35)' : 'none',
        }}
      >
        {BRAND.accentLetter}
        <span
          aria-hidden="true"
          className="block h-[2px] w-full mt-[2px] rounded-full transition-colors duration-200"
          style={{
            background: `linear-gradient(90deg, ${tone === 'dark' ? '#F5B700' : '#C97D00'} 0%, ${slashAccent} 100%)`,
          }}
        />
      </span>
    </span>
  );
}
