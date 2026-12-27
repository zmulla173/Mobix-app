import { formatMoney } from '../../config/regions.ts';
import type { PhoneListing } from '../../types/domain.ts';
import { BatteryReadout } from '../phones/BatteryReadout.tsx';
import { PhoneImage } from '../phones/PhoneImage.tsx';

interface ChatPhoneCardProps {
  phone: PhoneListing;
  onSelect?: (phoneId: string) => void;
}

/**
 * Compact static phone preview card rendered inside AI chat replies.
 * Enforces zero animation on both phone image and battery readout.
 */
export function ChatPhoneCard({ phone, onSelect }: ChatPhoneCardProps) {
  const primaryMedia = phone.media.find((m) => m.isPrimary) ?? phone.media[0];
  const isDemo = Boolean(phone.isDemo || phone.isMockData);

  return (
    <div className="flex gap-3 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#0B1A24]/65 p-3">
      <div className="w-16 h-20 shrink-0 overflow-hidden rounded-lg bg-[#0C1E28]/5 dark:bg-[#08151E]/60 border border-[#0C1E28]/12 dark:border-white/12">
        <PhoneImage
          src={primaryMedia?.url ?? ''}
          alt={primaryMedia?.altText ?? phone.title}
          className="h-full w-full"
        />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB] truncate">{phone.title}</p>
          {isDemo && (
            <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-[#A36900] dark:text-[#F5B700]">
              Sample
            </span>
          )}
        </div>
        <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
          <span className="capitalize">{phone.listingType}</span>
          <span aria-hidden="true"> · </span>
          <span className="capitalize">{phone.conditionGrade}</span>
          {phone.storageGb > 0 && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">{phone.storageGb}GB</span>
            </>
          )}
        </p>
        <BatteryReadout battery={phone.battery} compact />
        <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD] truncate">
          <span>{phone.stockQty > 0 ? `${phone.stockQty} in stock` : 'Out of stock'}</span>
          <span aria-hidden="true"> · </span>
          <span>{phone.warranty.summary}</span>
        </p>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums font-mono">
            {formatMoney(phone.price)}
          </span>
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(phone.id)}
              className="text-xs font-semibold text-[#A36900] dark:text-[#F5B700] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              View phone
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
