import { Eye, GitCompareArrows, Heart, Plus } from 'lucide-react';
import {
  resolveListingTypeTone,
  resolvePhoneSwatchHex,
  resolveShowcaseTheme,
} from '../../config/colorSwatch.ts';
import { formatMoney } from '../../config/regions.ts';
import { CONDITION_LABELS } from '../../data/mockCatalog.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import type { PhoneListing } from '../../types/domain.ts';
import { BatteryReadout } from './BatteryReadout.tsx';
import { PhoneImage } from './PhoneImage.tsx';

interface PhoneCardProps {
  phone: PhoneListing;
  isWishlisted: boolean;
  isCompared: boolean;
  onOpenDetails: (phone: PhoneListing) => void;
  onQuickView: (phone: PhoneListing) => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onAddToCart?: (phone: PhoneListing) => void;
}

/**
 * Architectural MOBIX phone card styled to match the dark-slate & amber-gold reference:
 * - Elevated obsidian card (#181F26) with hairline #252F3A border
 * - Deep midnight #0F141A image stage so devices stand out cleanly
 * - Signature amber-gold (+) quick-add action with dark obsidian icon
 * - Zero animation on PhoneImage and BatteryReadout
 */
export function PhoneCard({
  phone,
  isWishlisted,
  isCompared,
  onOpenDetails,
  onQuickView,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
}: PhoneCardProps) {
  const { isDark } = useTheme();
  const primaryMedia = phone.media.find((item) => item.isPrimary) ?? phone.media[0];
  const priceLabel = formatMoney(phone.price);
  const swatchHex = resolvePhoneSwatchHex(phone.color);
  const finishTheme = resolveShowcaseTheme(phone.color);
  const typeTone = resolveListingTypeTone(phone.listingType);

  return (
    <article className="group mobix-card-hover relative flex flex-col h-full mobix-panel-specular rounded-2xl overflow-hidden">
      {/* Anodized top hairline bar expanding on card hover */}
      <span
        aria-hidden="true"
        className="mobix-bar-reveal absolute top-0 inset-x-0 h-[2px] z-20"
        style={{ backgroundColor: finishTheme.ring }}
      />

      <div className="relative p-2.5 pb-0">
        <button
          type="button"
          onClick={() => onOpenDetails(phone)}
          aria-label={`View details for ${phone.title}`}
          className="block w-full rounded-xl overflow-hidden text-left cursor-pointer focus-visible:outline-offset-[-2px] border border-[#0C1E28]/10 dark:border-white/12 mobix-studio-pedestal"
        >
          <PhoneImage
            src={primaryMedia?.url}
            alt={primaryMedia?.altText ?? phone.title}
            title={phone.model}
          />
        </button>

        {/* Crisp quick-add (+) button matching WoodNest button contrast */}
        <button
          type="button"
          onClick={() => (onAddToCart ? onAddToCart(phone) : onQuickView(phone))}
          aria-label={onAddToCart ? `Add ${phone.model} to cart` : `Quick view ${phone.model}`}
          title={onAddToCart ? 'Add to cart' : 'Quick view'}
          className="mobix-tactile absolute top-4 right-4 inline-flex items-center justify-center h-11 w-11 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] hover:bg-[#F5B700] hover:text-[#0B1820] dark:hover:bg-[#F5B700] dark:hover:text-[#0B1820] shadow-lg cursor-pointer"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
        </button>

        {/* Finish color swatch + quiet inline listing type & DEMO indicator */}
        <div className="flex items-center justify-between gap-2 pt-2.5 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full ring-1 ring-black/20 dark:ring-white/35 shrink-0"
              style={{ backgroundColor: swatchHex }}
            />
            <span className="text-[11px] font-medium text-[#456272] dark:text-[#A9C0CD] truncate">
              {phone.color}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase">
            <span style={{ color: isDark ? typeTone.textColor : typeTone.lightTextColor }}>
              {typeTone.label}
            </span>
            {(phone.isDemo || phone.isMockData) && (
              <>
                <span aria-hidden="true" className="text-[#456272] dark:text-[#64748B]">·</span>
                <span className="text-[#C97D00] dark:text-[#F5B700] tracking-[0.12em]">DEMO</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col flex-1 p-4 pt-2 gap-2.5">
        <div className="space-y-1">
          <p className="text-xs text-[#456272] dark:text-[#A9C0CD] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{phone.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{CONDITION_LABELS[phone.conditionGrade]} grade</span>
            {phone.location && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{phone.location}</span>
              </>
            )}
          </p>

          <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] leading-snug">
            <button
              type="button"
              onClick={() => onOpenDetails(phone)}
              className="text-left hover:text-[#C97D00] dark:hover:text-[#F5B700] transition-colors duration-150 cursor-pointer"
            >
              {phone.model}
            </button>
          </h3>

          <p className="text-xs text-[#456272] dark:text-[#A9C0CD] tabular-nums">
            {phone.ramGb}GB RAM · {phone.storageGb}GB
          </p>
        </div>

        <BatteryReadout battery={phone.battery} compact />

        <div className="mt-auto pt-3 border-t border-[#0C1E28]/10 dark:border-white/12 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {priceLabel}
            </span>
            <span className="text-[11px] font-medium text-[#456272] dark:text-[#A9C0CD]">
              {phone.stockQty > 0
                ? phone.isMockData
                  ? `${phone.stockQty} left · Demo`
                  : `${phone.stockQty} in stock`
                : 'Out of stock'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onToggleWishlist(phone)}
              aria-pressed={isWishlisted}
              aria-label={isWishlisted ? `Remove ${phone.model} from wishlist` : `Save ${phone.model} to wishlist`}
              className={`mobix-tactile inline-flex items-center justify-center min-h-11 rounded-xl border text-xs font-medium cursor-pointer ${
                isWishlisted
                  ? 'bg-[#F5B700] text-[#0B1820] border-[#F5B700] hover:bg-[#FFCA28]'
                  : 'bg-white/55 dark:bg-white/6 text-[#395564] dark:text-[#A9C0CD] border-[#0C1E28]/10 dark:border-white/12 hover:text-[#C97D00] dark:hover:text-[#F5B700] hover:border-[#C97D00]/50 dark:hover:border-[#F5B700]/50'
              }`}
            >
              <Heart
                className="h-4 w-4"
                fill={isWishlisted ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span className="sr-only">Wishlist</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleCompare(phone)}
              aria-pressed={isCompared}
              aria-label={isCompared ? `Remove ${phone.model} from compare` : `Add ${phone.model} to compare`}
              className={`mobix-tactile inline-flex items-center justify-center min-h-11 rounded-xl border text-xs font-medium cursor-pointer ${
                isCompared
                  ? 'bg-[#0284C7] dark:bg-[#3B82F6] text-white border-[#0284C7] dark:border-[#3B82F6]'
                  : 'bg-white/55 dark:bg-white/6 text-[#395564] dark:text-[#A9C0CD] border-[#0C1E28]/10 dark:border-white/12 hover:text-[#0284C7] dark:hover:text-[#60A5FA] hover:border-[#0284C7]/50 dark:hover:border-[#3B82F6]/50'
              }`}
            >
              <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Compare</span>
            </button>

            <button
              type="button"
              onClick={() => onQuickView(phone)}
              aria-label={`Quick view ${phone.model}`}
              className="mobix-tactile inline-flex items-center justify-center min-h-11 rounded-xl border border-[#0C1E28]/10 dark:border-white/12 bg-white/55 dark:bg-white/6 text-[#395564] dark:text-[#A9C0CD] hover:bg-white/85 dark:hover:bg-white/14 hover:text-[#0C1E28] dark:hover:text-white cursor-pointer"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Quick view</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
