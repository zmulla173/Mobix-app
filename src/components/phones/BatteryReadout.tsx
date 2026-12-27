import { Battery } from 'lucide-react';
import { BATTERY_SOURCE_LABELS } from '../../data/mockCatalog.ts';
import type { BatteryInfo } from '../../types/domain.ts';

interface BatteryReadoutProps {
  battery: BatteryInfo;
  compact?: boolean;
}

/**
 * Battery health readout with explicit verification source.
 * Completely static markup without motion or visual pulses.
 */
export function BatteryReadout({ battery, compact = false }: BatteryReadoutProps) {
  const sourceText = BATTERY_SOURCE_LABELS[battery.source];
  const valueText =
    battery.healthPct !== null ? `${battery.healthPct}% battery health` : 'Battery health not reported';

  if (compact) {
    return (
      <div className="flex items-start gap-1.5 text-xs text-[#456272] dark:text-[#A9C0CD] leading-snug">
        <Battery className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#C97D00] dark:text-[#F5B700]" aria-hidden="true" />
        <span className="tabular-nums">
          <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
            {battery.healthPct !== null ? `${battery.healthPct}%` : 'Unreported'}
          </span>
          <span aria-hidden="true"> · </span>
          <span className="text-[#456272] dark:text-[#A9C0CD]">{sourceText}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#0C1E28]/12 dark:border-white/14 bg-white/55 dark:bg-white/6 p-4 space-y-1">
      <div className="flex items-center gap-2 text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
        <Battery className="h-4 w-4 shrink-0 text-[#C97D00] dark:text-[#F5B700]" aria-hidden="true" />
        <span className="tabular-nums">{valueText}</span>
      </div>
      <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
        Source: <span className="font-medium text-[#0C1E28] dark:text-[#F4F8FB]">{sourceText}</span>
        {battery.verifiedAt ? ` · Checked ${battery.verifiedAt.slice(0, 10)}` : ''}
      </p>
    </div>
  );
}
