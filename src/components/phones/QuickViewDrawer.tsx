import { formatMoney } from '../../config/regions.ts';
import { CONDITION_LABELS } from '../../data/mockCatalog.ts';
import type { PhoneListing } from '../../types/domain.ts';
import { Button, Drawer } from '../ui/index.ts';
import { BatteryReadout } from './BatteryReadout.tsx';
import { PhoneImage } from './PhoneImage.tsx';

interface QuickViewDrawerProps {
  phone: PhoneListing | null;
  isWishlisted: boolean;
  isCompared: boolean;
  onClose: () => void;
  onOpenDetails: (phone: PhoneListing) => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onAddToCart: (phone: PhoneListing) => void;
}

export function QuickViewDrawer({
  phone,
  isWishlisted,
  isCompared,
  onClose,
  onOpenDetails,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
}: QuickViewDrawerProps) {
  const primaryMedia = phone?.media.find((item) => item.isPrimary) ?? phone?.media[0];

  return (
    <Drawer
      open={Boolean(phone)}
      onClose={onClose}
      title={phone ? phone.model : 'Quick view'}
      side="right"
      tone="dark"
    >
      {phone && (
        <div className="space-y-5">
          <div className="rounded-xl overflow-hidden border border-[#0C1E28]/10 dark:border-white/14 mobix-studio-pedestal">
            <PhoneImage
              src={primaryMedia?.url}
              alt={primaryMedia?.altText ?? phone.title}
              title={phone.model}
            />
          </div>

          <div className="space-y-1">
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              {phone.brand} · {CONDITION_LABELS[phone.conditionGrade]} ·{' '}
              <span className={phone.isMockData || phone.isDemo ? 'text-[#C97D00] dark:text-[#F5B700] font-semibold' : 'text-[#059669] dark:text-[#4ADE80] font-semibold'}>
                {phone.isMockData || phone.isDemo ? 'DEMO Listing' : 'Live'}
              </span>
            </p>
            <h3 className="text-lg font-extrabold text-[#0C1E28] dark:text-[#F4F8FB] uppercase">{phone.title}</h3>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB] pt-1">
              {formatMoney(phone.price)}
            </p>
          </div>

          <BatteryReadout battery={phone.battery} />

          <dl className="divide-y divide-[#0C1E28]/10 dark:divide-white/12 border border-[#0C1E28]/10 dark:border-white/14 rounded-xl text-sm bg-white/55 dark:bg-white/6">
            <div className="flex justify-between gap-4 px-3.5 py-2.5">
              <dt className="text-[#456272] dark:text-[#A9C0CD]">Memory</dt>
              <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                {phone.ramGb}GB / {phone.storageGb}GB
              </dd>
            </div>
            <div className="flex justify-between gap-4 px-3.5 py-2.5">
              <dt className="text-[#456272] dark:text-[#A9C0CD]">Warranty</dt>
              <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">{phone.warranty.summary}</dd>
            </div>
            <div className="flex justify-between gap-4 px-3.5 py-2.5">
              <dt className="text-[#456272] dark:text-[#A9C0CD]">Seller</dt>
              <dd className="font-medium text-[#0C1E28] dark:text-[#F4F8FB] text-right">
                {phone.seller.displayName} (
                {phone.seller.isVerified ? 'Verified' : 'Unverified'})
              </dd>
            </div>
          </dl>

          <div className="space-y-2.5">
            <Button variant="primary" fullWidth onClick={() => onAddToCart(phone)}>
              ADD TO CART
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                onClose();
                onOpenDetails(phone);
              }}
            >
              View full details
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => onToggleWishlist(phone)}>
                {isWishlisted ? 'Saved' : 'Wishlist'}
              </Button>
              <Button variant="secondary" onClick={() => onToggleCompare(phone)}>
                {isCompared ? 'In compare' : 'Compare'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
