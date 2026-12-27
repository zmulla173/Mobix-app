import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';

export type NoticeTone = 'info' | 'success' | 'warning' | 'error';

interface NoticeProps {
  tone?: NoticeTone;
  title: string;
  children?: ReactNode;
  className?: string;
}

const TONE_MAP: Record<
  NoticeTone,
  { container: string; iconColor: string; label: string; Icon: typeof Info }
> = {
  info: {
    container:
      'bg-white/55 dark:bg-[#122D3F]/52 backdrop-blur-lg border-[#0284C7]/24 dark:border-[#60A5FA]/28 text-[#0C1E28] dark:text-[#F4F8FB]',
    iconColor: 'text-[#0284C7] dark:text-[#60A5FA]',
    label: 'Note',
    Icon: Info,
  },
  success: {
    container:
      'bg-[#ECFDF5]/72 dark:bg-[#0E2B22]/55 backdrop-blur-lg border-[#059669]/26 dark:border-[#34D399]/30 text-[#064E3B] dark:text-[#F4F8FB]',
    iconColor: 'text-[#059669] dark:text-[#34D399]',
    label: 'Confirmed',
    Icon: CheckCircle2,
  },
  warning: {
    container:
      'bg-[#FFFBEB]/76 dark:bg-[#2C240E]/54 backdrop-blur-lg border-[#D97706]/30 dark:border-[#F5B700]/32 text-[#451A03] dark:text-[#F4F8FB]',
    iconColor: 'text-[#C97D00] dark:text-[#F5B700]',
    label: 'Pending policy',
    Icon: AlertTriangle,
  },
  error: {
    container:
      'bg-[#FEF2F2]/78 dark:bg-[#31161A]/58 backdrop-blur-lg border-[#DC2626]/28 dark:border-[#F87171]/32 text-[#7F1D1D] dark:text-[#F4F8FB]',
    iconColor: 'text-[#DC2626] dark:text-[#F87171]',
    label: 'Error',
    Icon: AlertCircle,
  },
};

/**
 * Accessible notice banner with explicit icon + text label (never hue-only, no thick left bar).
 */
export function Notice({ tone = 'info', title, children, className = '' }: NoticeProps) {
  const { container, iconColor, label, Icon } = TONE_MAP[tone];
  const role = tone === 'error' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={`flex items-start gap-3 rounded-2xl border p-4 ${container} ${className}`}
    >
      <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
      <div className="space-y-1 text-sm leading-relaxed">
        <p className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
          <span className="sr-only">{label}: </span>
          {title}
        </p>
        {children && <div className="text-[#395564] dark:text-[#B4C8D4]">{children}</div>}
      </div>
    </div>
  );
}
