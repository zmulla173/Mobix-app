import {
  CheckCircle2,
  Edit3,
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ListingForm, listingToFormValues, type ListingFormValues } from '../../components/phones/ListingForm.tsx';
import { Button, Card, EmptyState, Notice, SectionHeader } from '../../components/ui/index.ts';
import { formatMoney } from '../../config/regions.ts';
import {
  deleteRealPhoneListing,
  listEnquiriesForUser,
  listMyPhoneListings,
  replyToEnquiry,
  saveRealPhoneListing,
  updatePhoneListingStatus,
} from '../../services/marketplaceService.ts';
import type { EnquiryThread, PhoneListing, SellerProfileRecord } from '../../types/domain.ts';
import { EnquiryInbox } from './EnquiryInbox.tsx';

type IndividualTab =
  | 'dashboard'
  | 'listings'
  | 'sell'
  | 'enquiries'
  | 'messages'
  | 'sales'
  | 'profile';

interface IndividualSellerDashboardProps {
  userId: string;
  userDisplayName: string;
  userEmail: string;
  sellerProfile: SellerProfileRecord | null;
  isAdmin: boolean;
  onNotify: (msg: string) => void;
}

const NAV_TABS: ReadonlyArray<{ id: IndividualTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'listings', label: 'My Listings', Icon: Smartphone },
  { id: 'sell', label: 'Sell My Phone', Icon: PlusCircle },
  { id: 'enquiries', label: 'Enquiries', Icon: MessageSquare },
  { id: 'messages', label: 'Messages', Icon: MessageSquare },
  { id: 'sales', label: 'Sales', Icon: CheckCircle2 },
  { id: 'profile', label: 'Profile', Icon: User },
];

/**
 * Dedicated Individual Seller Dashboard.
 * Intentionally simple — excludes business-only inventory, business analytics, and subscription plans.
 */
export function IndividualSellerDashboard({
  userId,
  userDisplayName,
  userEmail,
  sellerProfile,
  isAdmin,
  onNotify,
}: IndividualSellerDashboardProps) {
  const [tab, setTab] = useState<IndividualTab>('dashboard');
  const [listings, setListings] = useState<PhoneListing[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryThread[]>([]);
  const [editing, setEditing] = useState<PhoneListing | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [myPhones, myThreads] = await Promise.all([
        listMyPhoneListings(userId),
        listEnquiriesForUser(userId, 'seller'),
      ]);
      setListings(myPhones);
      setEnquiries(myThreads);
    } catch {
      // Keep current list on transient offline error.
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveListing = async (values: ListingFormValues) => {
    setBusy(true);
    try {
      const id = editing?.id || `phone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const slug =
        `${values.brand}-${values.model}-${id.slice(-5)}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 160)
          .replace(/^-+|-+$/g, '') || 'mobix-phone';
      const listing: PhoneListing = {
        id,
        slug,
        brand: values.brand,
        model: values.model,
        title: values.title,
        variant: values.variant,
        description: values.description,
        listingType: values.listingType,
        conditionGrade: values.conditionGrade,
        ramGb: values.ramGb,
        storageGb: values.storageGb,
        color: values.color,
        specs: {
          Display: values.displaySpec || 'TBD',
          Processor: values.processor || 'TBD',
          Camera: values.cameraSpec || 'TBD',
          Battery: `${values.batteryCapacityMah} mAh`,
          Network: values.network || '5G',
          OS: values.os || 'Android',
        },
        battery: {
          healthPct: values.batteryHealthPct ? Number(values.batteryHealthPct) : null,
          source: values.batterySource,
          verifiedAt: null,
        },
        batteryCapacityMah: values.batteryCapacityMah,
        warranty: { durationMonths: null, provider: 'none', summary: 'Personal sale — warranty [TBD]' },
        price: { amountMinor: Math.round(Number(values.priceInr) * 100), currency: 'INR' },
        originalPriceMinor: values.originalPriceInr ? Math.round(Number(values.originalPriceInr) * 100) : null,
        isNegotiable: values.isNegotiable,
        location: values.sellerLocation,
        purchaseDate: values.purchaseDate || null,
        accessories: values.accessories || undefined,
        deliveryMode: values.deliveryMode,
        countryCode: 'IN',
        stockQty: 1,
        status: values.status,
        seller: {
          id: userId,
          displayName: sellerProfile?.fullName || userDisplayName || 'Individual Seller',
          sellerType: 'individual',
          isVerified: sellerProfile?.approvalStatus === 'approved',
        },
        media: values.images
          .filter((img) => !img.localPreview)
          .map((img, idx) => ({
            id: `m_${idx + 1}`,
            phoneId: id,
            mediaType: 'photo',
            url: img.url,
            altText: img.altText,
            sortOrder: idx,
            isPrimary: img.isPrimary,
          })),
        createdAt: editing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveRealPhoneListing(listing, userId, !editing, isAdmin);
      onNotify(editing ? 'Listing updated.' : 'Personal phone submitted for review.');
      setEditing(null);
      setTab('listings');
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to save listing.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkSold = async (phone: PhoneListing) => {
    try {
      await updatePhoneListingStatus(phone.id, 'sold', isAdmin);
      onNotify(`Marked ${phone.model} as sold.`);
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update listing status.');
    }
  };

  const handleDelete = async (phone: PhoneListing) => {
    if (!window.confirm(`Remove listing "${phone.title}"?`)) return;
    try {
      await deleteRealPhoneListing(phone.id, isAdmin);
      onNotify('Listing removed.');
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to delete listing.');
    }
  };

  const soldListings = listings.filter((p) => p.status === 'sold');
  const activeCount = listings.filter((p) => p.status === 'available').length;
  const pendingCount = listings.filter((p) => p.status === 'pending_review').length;

  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title="Individual Seller"
        description="Simple personal dashboard to list your phone, reply to buyers, and track sales."
      />

      <div className="flex flex-wrap gap-2 pb-3 border-b border-[#0C1E28]/12 dark:border-white/12">
        {NAV_TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setTab(id);
                if (id !== 'sell') setEditing(null);
              }}
              className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-bold'
                  : 'bg-white/55 dark:bg-[#0B1A24]/50 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/14 hover:border-[#0C1E28]/25 dark:hover:border-white/28 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Active Listings</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">{activeCount}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Awaiting Approval</p>
              <p className="text-2xl font-extrabold font-mono text-[#A36900] dark:text-[#F5B700] tabular-nums">{pendingCount}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Buyer Enquiries</p>
              <p className="text-2xl font-extrabold font-mono text-sky-700 dark:text-[#60A5FA] tabular-nums">{enquiries.length}</p>
            </Card>
          </div>
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Ready to sell your personal smartphone?</h3>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Add photos, specs, purchase date, accessories, and expected price.</p>
            </div>
            <Button variant="primary" onClick={() => setTab('sell')}>
              Sell My Phone
            </Button>
          </Card>
        </div>
      )}

      {tab === 'listings' && (
        <div className="space-y-4">
          {listings.length === 0 ? (
            <EmptyState
              title="No personal listings yet"
              description="Create your first listing to sell your smartphone to Mobix buyers."
              actionLabel="Sell My Phone"
              onAction={() => setTab('sell')}
            />
          ) : (
            listings.map((phone) => (
              <Card key={phone.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{phone.title}</p>
                    <span className="text-[11px] text-[#7A94A3]" aria-hidden="true">·</span>
                    <span className="text-[11px] uppercase font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">
                      {phone.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] font-mono tabular-nums">
                    {formatMoney(phone.price)} · {phone.location || 'Location TBD'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditing(phone);
                      setTab('sell');
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  {phone.status === 'available' && (
                    <Button variant="primary" onClick={() => void handleMarkSold(phone)}>
                      Mark Sold
                    </Button>
                  )}
                  {(phone.status === 'draft' || phone.status === 'pending_review' || phone.status === 'rejected' || phone.status === 'archived') && (
                    <Button variant="danger" onClick={() => void handleDelete(phone)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'sell' && (
        <ListingForm
          mode="individual_seller"
          initialValues={editing ? listingToFormValues(editing) : undefined}
          submitting={busy}
          onCancel={() => {
            setEditing(null);
            setTab('listings');
          }}
          onSubmit={handleSaveListing}
        />
      )}

      {(tab === 'enquiries' || tab === 'messages') && (
        <EnquiryInbox
          threads={enquiries}
          role="seller"
          emptyTitle="No buyer messages yet"
          emptyDescription="Interested buyers can enquire directly from your approved smartphone listing."
          onReply={async (thread, text) => {
            await replyToEnquiry(thread, 'seller', sellerProfile?.fullName || userDisplayName, text);
            await loadData();
          }}
        />
      )}

      {tab === 'sales' && (
        soldListings.length === 0 ? (
          <EmptyState
            title="No completed sales yet"
            description="Mark a listing as sold once handover is complete."
          />
        ) : (
          <div className="space-y-3">
            {soldListings.map((phone) => (
              <Card key={phone.id} className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{phone.title}</p>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">{phone.color} · Sold</p>
                </div>
                <span className="font-mono font-bold text-emerald-700 dark:text-[#4ADE80] tabular-nums">{formatMoney(phone.price)}</span>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'profile' && (
        <Card className="space-y-3 max-w-xl">
          <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Individual Seller Profile</h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Name</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.fullName || userDisplayName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Email</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{userEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">City / Location</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.cityLocation || 'Not set'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Contact</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.contactNumber || 'Not set'}</dd>
            </div>
          </dl>
          <Notice tone="info" title="Personal seller view">
            Business-only tools (store inventory, business analytics, subscriptions) are hidden for individual sellers.
          </Notice>
        </Card>
      )}
    </div>
  );
}
