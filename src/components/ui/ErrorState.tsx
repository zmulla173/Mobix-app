import { AlertCircle } from 'lucide-react';
import { Button } from './Button.tsx';

interface ErrorStateProps {
  title?: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load this section',
  description,
  retryLabel = 'Try again',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center rounded-2xl border border-[#DC2626]/28 dark:border-[#F87171]/32 bg-[#FEF2F2]/75 dark:bg-[#31161A]/55 backdrop-blur-xl px-6 py-12 gap-4"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/75 dark:bg-black/25 border border-[#DC2626]/20 dark:border-[#F87171]/25 text-[#DC2626] dark:text-[#F87171]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-[#7F1D1D] dark:text-[#F4F8FB]">{title}</h3>
        <p className="text-sm text-[#991B1B] dark:text-[#D7E6EE]">{description}</p>
      </div>
      {onRetry && (
        <Button variant="primary" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
