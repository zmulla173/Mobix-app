import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  children: ReactNode;
  tone?: 'light' | 'dark';
}

/**
 * Accessible slide-over drawer with Escape-key dismissal and 48px close target.
 */
export function Drawer({
  open,
  onClose,
  title,
  side = 'right',
  children,
  tone = 'dark',
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const positionClass =
    side === 'left' ? 'left-0 border-r mobix-drawer-left' : 'right-0 border-l mobix-drawer-right';

  return (
    <div className="fixed inset-0 z-50 flex">
      <button
        type="button"
        aria-label="Close panel"
        onClick={onClose}
        className="fixed inset-0 bg-[#07131B]/45 dark:bg-black/62 backdrop-blur-[4px] cursor-pointer mobix-backdrop-in"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`fixed top-0 bottom-0 ${positionClass} z-50 w-full max-w-sm flex flex-col shadow-2xl backdrop-blur-2xl bg-white/82 dark:bg-[#0C1E29]/82 text-[#0C1E28] dark:text-[#F4F8FB] border-[#0C1E28]/12 dark:border-white/16`}
        data-tone={tone}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[#0C1E28]/10 dark:border-white/14">
          <h2 className="text-base font-semibold truncate text-[#0C1E28] dark:text-[#F4F8FB]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center min-h-12 min-w-12 rounded-xl cursor-pointer transition-colors text-[#456272] dark:text-[#A9C0CD] hover:bg-black/6 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
