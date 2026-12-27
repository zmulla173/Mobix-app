import { PhoneCard } from '../../components/phones/PhoneCard.tsx';
import { EmptyState, SectionHeader } from '../../components/ui/index.ts';
import type { PhoneListing } from '../../types/domain.ts';

interface WishlistPageProps {
  phones: readonly PhoneListing[];
  compareIds: readonly string[];
  onOpenDetails: (phone: PhoneListing) => void;
  onQuickView: (phone: PhoneListing) => void;
  onToggleWishlist: (phone: PhoneListing) => void;
  onToggleCompare: (phone: PhoneListing) => void;
  onOpenBrowse: () => void;
  onAddToCart?: (phone: PhoneListing) => void;
}

export function WishlistPage({
  phones,
  compareIds,
  onOpenDetails,
  onQuickView,
  onToggleWishlist,
  onToggleCompare,
  onOpenBrowse,
  onAddToCart,
}: WishlistPageProps) {
  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title="Wishlist"
        description={`${phones.length} saved ${phones.length === 1 ? 'phone' : 'phones'} stored locally in this browser.`}
      />

      {phones.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Save phones you want to revisit while browsing Mobix."
          actionLabel="Browse phones"
          onAction={onOpenBrowse}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {phones.map((phone) => (
            <PhoneCard
              key={phone.id}
              phone={phone}
              isWishlisted
              isCompared={compareIds.includes(phone.id)}
              onOpenDetails={onOpenDetails}
              onQuickView={onQuickView}
              onToggleWishlist={onToggleWishlist}
              onToggleCompare={onToggleCompare}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      )}
    </div>
  );
}
