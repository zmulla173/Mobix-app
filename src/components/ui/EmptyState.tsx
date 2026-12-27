import { Inbox } from 'lucide-react';
import { Button } from './Button.tsx';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center rounded-2xl border border-[#0C1E28]/12 dark:border-white/15 bg-white/55 dark:bg-[#0B1A24]/45 backdrop-blur-xl px-6 py-12 gap-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/70 dark:bg-white/10 border border-[#0C1E28]/10 dark:border-white/15 text-[#C97D00] dark:text-[#F5B700]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{title}</h3>
        <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
