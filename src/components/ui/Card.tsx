import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  surface?: 'white' | 'subtle' | 'dark';
}

const SURFACE_CLASSES: Record<NonNullable<CardProps['surface']>, string> = {
  white:
    'bg-white/58 dark:bg-[#0B1A24]/48 backdrop-blur-xl text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/10 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_20px_44px_-24px_rgba(13,39,54,0.2)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_24px_50px_-24px_rgba(2,10,16,0.62)]',
  subtle:
    'bg-white/44 dark:bg-[#142D3B]/44 backdrop-blur-xl text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/10 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]',
  dark:
    'bg-[#0B1922]/86 dark:bg-[#08151E]/68 backdrop-blur-xl text-[#F4F8FB] border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_24px_50px_-24px_rgba(2,10,16,0.68)]',
};

/**
 * Translucent frosted-glass surface card adapting seamlessly across light and dark themes.
 */
export function Card({ children, className = '', surface = 'white' }: CardProps) {
  return (
    <div className={`rounded-2xl p-6 ${SURFACE_CLASSES[surface]} ${className}`}>
      {children}
    </div>
  );
}
