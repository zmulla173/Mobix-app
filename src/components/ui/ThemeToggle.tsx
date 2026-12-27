import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.tsx';

interface ThemeToggleProps {
  variant?: 'icon' | 'segmented' | 'pill';
  className?: string;
}

/**
 * Dual-theme frosted glass switcher (Dark misty glass <-> Light sunlit frost glass).
 * Meets >= 44px touch targets with clear accessible state.
 */
export function ThemeToggle({ variant = 'pill', className = '' }: ThemeToggleProps) {
  const { theme, isDark, setTheme, toggleTheme } = useTheme();

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-pressed={isDark}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-black/12 dark:border-white/18 bg-white/60 dark:bg-white/10 backdrop-blur-md text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/85 dark:hover:bg-white/18 hover:border-[#D97706] dark:hover:border-[#F5B700] transition-colors duration-150 cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-[#F5B700]" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-[#0C1E28]" aria-hidden="true" />
        )}
      </button>
    );
  }

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Color theme"
        className={`grid grid-cols-2 gap-1 p-1 rounded-xl border border-black/12 dark:border-white/16 bg-white/50 dark:bg-[#0B1922]/55 backdrop-blur-md ${className}`}
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-pressed={theme === 'light'}
          className={`inline-flex items-center justify-center gap-1.5 min-h-10 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer ${
            theme === 'light'
              ? 'bg-[#0C1E28] text-white shadow-sm'
              : 'text-[#395564] dark:text-[#A4BAC7] hover:text-[#0C1E28] dark:hover:text-white'
          }`}
        >
          <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Light</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-pressed={theme === 'dark'}
          className={`inline-flex items-center justify-center gap-1.5 min-h-10 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer ${
            theme === 'dark'
              ? 'bg-white text-[#0B1820] shadow-sm'
              : 'text-[#395564] dark:text-[#A4BAC7] hover:text-[#0C1E28] dark:hover:text-white'
          }`}
        >
          <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Dark</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      className={`inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl border border-black/12 dark:border-white/18 bg-white/65 dark:bg-white/10 backdrop-blur-md text-xs font-semibold text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/90 dark:hover:bg-white/18 hover:border-[#D97706] dark:hover:border-[#F5B700] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4 text-[#F5B700] shrink-0" aria-hidden="true" />
          <span>Light Mode</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4 text-[#0C1E28] shrink-0" aria-hidden="true" />
          <span>Dark Mode</span>
        </>
      )}
    </button>
  );
}
