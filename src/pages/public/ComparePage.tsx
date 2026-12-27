import { X } from 'lucide-react';
import { BatteryReadout } from '../../components/phones/BatteryReadout.tsx';
import { PhoneImage } from '../../components/phones/PhoneImage.tsx';
import { Button, EmptyState, SectionHeader } from '../../components/ui/index.ts';
import { resolveListingTypeTone, resolveShowcaseTheme } from '../../config/colorSwatch.ts';
import { formatMoney } from '../../config/regions.ts';
import { CONDITION_LABELS } from '../../data/mockCatalog.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import type { PhoneListing } from '../../types/domain.ts';

interface ComparePageProps {
  phones: readonly PhoneListing[];
  onRemove: (phone: PhoneListing) => void;
  onOpenDetails: (phone: PhoneListing) => void;
  onOpenBrowse: () => void;
}

export function ComparePage({
  phones,
  onRemove,
  onOpenDetails,
  onOpenBrowse,
}: ComparePageProps) {
  const { isDark } = useTheme();
  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title="Compare Phones"
        description="Compare up to 4 phones side by side across price, condition, battery source, warranty, and specs."
      />

      {phones.length === 0 ? (
        <EmptyState
          title="No phones selected to compare"
          description="Use the compare button on any phone card to add up to 4 smartphones side by side."
          actionLabel="Browse phones"
          onAction={onOpenBrowse}
        />
      ) : (
        <div className="overflow-x-auto border border-[#0C1E28]/14 dark:border-white/14 rounded-2xl bg-white/65 dark:bg-[#0B1A24]/55 backdrop-blur-xl shadow-xl">
          <table className="w-full min-w-[680px] text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[#0C1E28]/12 dark:border-white/12 bg-white/50 dark:bg-[#08151E]/60">
                <th className="sticky left-0 z-10 bg-white/85 dark:bg-[#0A1822]/90 backdrop-blur-md p-4 w-44 font-semibold text-[#456272] dark:text-[#A9C0CD] align-top border-r border-[#0C1E28]/10 dark:border-white/12">
                  Attribute
                </th>
                {phones.map((phone) => {
                  const media = phone.media.find((m) => m.isPrimary) ?? phone.media[0];
                  const theme = resolveShowcaseTheme(phone.color);
                  return (
                    <th
                      key={phone.id}
                      className="p-4 align-top min-w-[215px] border-l border-[#0C1E28]/10 dark:border-white/12 relative"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2px]"
                        style={{ backgroundColor: theme.ring }}
                      />
                      <div className="space-y-3 pt-1">
                        <div className="flex justify-between items-start gap-2">
                          <span className="font-mono text-[11px] uppercase tracking-wider font-medium text-[#456272] dark:text-[#A9C0CD]">
                            {phone.brand}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemove(phone)}
                            aria-label={`Remove ${phone.model} from compare`}
                            className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-xl text-[#456272] dark:text-[#A9C0CD] hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="rounded-xl overflow-hidden border border-[#0C1E28]/12 dark:border-white/12 mobix-studio-pedestal">
                          <PhoneImage
                            src={media?.url}
                            alt={media?.altText ?? phone.title}
                            title={phone.model}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenDetails(phone)}
                          className="text-left font-bold text-[#0C1E28] dark:text-[#F4F8FB] hover:text-[#B47A00] dark:hover:text-[#F5B700] cursor-pointer transition-colors"
                        >
                          {phone.model}
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
              <tr className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                <th className="sticky left-0 z-10 bg-white/80 dark:bg-[#0B1A24]/85 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Price (INR)
                </th>
                {phones.map((phone) => (
                  <td
                    key={phone.id}
                    className="p-4 font-mono font-bold tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] border-l border-[#0C1E28]/10 dark:border-white/12"
                  >
                    {formatMoney(phone.price)}
                  </td>
                ))}
              </tr>
              <tr className="bg-[#0C1E28]/[0.03] dark:bg-white/[0.03] hover:bg-white/60 dark:hover:bg-white/8 transition-colors">
                <th className="sticky left-0 z-10 bg-[#EEF4F7]/90 dark:bg-[#09161F]/90 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Type / Condition
                </th>
                {phones.map((phone) => {
                  const tone = resolveListingTypeTone(phone.listingType);
                  return (
                    <td key={phone.id} className="p-4 text-[#0C1E28] dark:text-[#F4F8FB] border-l border-[#0C1E28]/10 dark:border-white/12">
                      <span
                        className="font-mono text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: isDark ? tone.textColor : tone.lightTextColor }}
                      >
                        {tone.label}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-[#7A94A3]">·</span>
                      <span className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{CONDITION_LABELS[phone.conditionGrade]}</span>
                    </td>
                  );
                })}
              </tr>
              <tr className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                <th className="sticky left-0 z-10 bg-white/80 dark:bg-[#0B1A24]/85 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Battery &amp; Source
                </th>
                {phones.map((phone) => (
                  <td key={phone.id} className="p-4 border-l border-[#0C1E28]/10 dark:border-white/12">
                    <BatteryReadout battery={phone.battery} compact />
                  </td>
                ))}
              </tr>
              <tr className="bg-[#0C1E28]/[0.03] dark:bg-white/[0.03] hover:bg-white/60 dark:hover:bg-white/8 transition-colors">
                <th className="sticky left-0 z-10 bg-[#EEF4F7]/90 dark:bg-[#09161F]/90 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  RAM / Storage
                </th>
                {phones.map((phone) => (
                  <td
                    key={phone.id}
                    className="p-4 tabular-nums font-medium text-[#0C1E28] dark:text-[#F4F8FB] border-l border-[#0C1E28]/10 dark:border-white/12"
                  >
                    {phone.ramGb}GB / {phone.storageGb}GB
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                <th className="sticky left-0 z-10 bg-white/80 dark:bg-[#0B1A24]/85 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Warranty
                </th>
                {phones.map((phone) => (
                  <td key={phone.id} className="p-4 text-[#0C1E28] dark:text-[#F4F8FB] border-l border-[#0C1E28]/10 dark:border-white/12">
                    {phone.warranty.summary}
                  </td>
                ))}
              </tr>
              <tr className="bg-[#0C1E28]/[0.03] dark:bg-white/[0.03] hover:bg-white/60 dark:hover:bg-white/8 transition-colors">
                <th className="sticky left-0 z-10 bg-[#EEF4F7]/90 dark:bg-[#09161F]/90 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Seller
                </th>
                {phones.map((phone) => (
                  <td key={phone.id} className="p-4 text-[#0C1E28] dark:text-[#F4F8FB] border-l border-[#0C1E28]/10 dark:border-white/12">
                    {phone.seller.displayName} (
                    {phone.seller.isVerified ? 'Verified' : 'Unverified'})
                  </td>
                ))}
              </tr>
              <tr>
                <th className="sticky left-0 z-10 bg-white/80 dark:bg-[#0B1A24]/85 backdrop-blur-md p-4 font-medium text-[#456272] dark:text-[#A9C0CD] border-r border-[#0C1E28]/10 dark:border-white/12">
                  Action
                </th>
                {phones.map((phone) => (
                  <td key={phone.id} className="p-4 border-l border-[#0C1E28]/10 dark:border-white/12">
                    <Button variant="primary" onClick={() => onOpenDetails(phone)}>
                      View details
                    </Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
