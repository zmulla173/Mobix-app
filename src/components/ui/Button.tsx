import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] font-bold hover:bg-[#173444] dark:hover:bg-[#E7F0F5] active:scale-[0.99] border border-transparent shadow-sm',
  dark:
    'bg-[#0C1E28]/90 text-white dark:bg-white/14 dark:text-[#F4F8FB] font-semibold hover:bg-[#173444] dark:hover:bg-white/22 active:scale-[0.99] border border-white/15 backdrop-blur-md',
  secondary:
    'bg-white/62 dark:bg-[#0B1A24]/52 backdrop-blur-md text-[#0C1E28] dark:text-[#F4F8FB] font-semibold hover:bg-white/88 dark:hover:bg-white/16 hover:border-[#C97D00] dark:hover:border-[#F5B700] active:scale-[0.99] border border-[#0C1E28]/14 dark:border-white/18',
  ghost:
    'bg-transparent text-[#264251] dark:text-[#D7E6EE] font-medium hover:bg-white/45 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white active:scale-[0.99] border border-transparent',
  danger:
    'bg-[#DC2626] text-white font-semibold hover:bg-[#B91C1C] active:scale-[0.99] border border-transparent',
};

/**
 * Accessible Mobix button meeting the 48px minimum touch target height.
 */
export function Button({
  variant = 'dark',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-12 px-5 py-2.5 text-sm rounded-xl transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none ${VARIANT_CLASSES[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
