import {
  BarChart3,
  Boxes,
  Building2,
  CreditCard,
  Edit3,
  LayoutDashboard,
  MessageSquare,
  Package,
  PlusCircle,
  Smartphone,
  Trash2,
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
  updateSellerProfilePlan,
} from '../../services/marketplaceService.ts';
import type { EnquiryThread, Order, PhoneListing, SellerProfileRecord } from '../../types/domain.ts';
import { EnquiryInbox } from './EnquiryInbox.tsx';

type BusinessTab =
  | 'dashboard'
  | 'products'
  | 'add'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'analytics'
  | 'subscription'
  | 'profile';

interface BusinessSellerDashboardProps {
  userId: string;
  userDisplayName: string;
  userEmail: string;
  sellerProfile: SellerProfileRecord | null;
  orders: readonly Order[];
  isAdmin: boolean;
  onNotify: (msg: string) => void;
  onProfileUpdated: () => Promise<void>;
}

const BUSINESS_TABS: ReadonlyArray<{ id: BusinessTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'products', label: 'My Products', Icon: Smartphone },
  { id: 'add', label: 'Add Phone', Icon: PlusCircle },
  { id: 'orders', label: 'Orders', Icon: Package },
  { id: 'inventory', label: 'Inventory', Icon: Boxes },
  { id: 'customers', label: 'Customers', Icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'subscription', label: 'Subscription', Icon: CreditCard },
  { id: 'profile', label: 'Business Profile', Icon: Building2 },
];

const PLANS: ReadonlyArray<{
  id: 'free' | 'starter' | 'pro';
  name: string;
  priceLabel: string;
  limitLabel: string;
}> = [
  { id: 'free', name: 'Free', priceLabel: '₹0 / month', limitLabel: 'Up to 5 active listings [TBD]' },
  { id: 'starter', name: 'Starter Shop', priceLabel: 'Pricing [TBD]', limitLabel: 'Bulk inventory & enquiry inbox' },
  { id: 'pro', name: 'Pro Retailer', priceLabel: 'Pricing [TBD]', limitLabel: 'Priority placement & reports [TBD]' },
];

/**
 * Dedicated Professional / Business Seller Dashboard.
 * Provides inventory, products, add/edit phone, customer enquiries, analytics (zero fake revenue),
 * subscription plans, and business profile.
 */
export function BusinessSellerDashboard({
  userId,
  userDisplayName,
  userEmail,
  sellerProfile,
  orders,
  isAdmin,
  onNotify,
  onProfileUpdated,
}: BusinessSellerDashboardProps) {
  const [tab, setTab] = useState<BusinessTab>('dashboard');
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
      // Preserve current state on offline read.
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeListings = listings.filter((p) => p.status === 'available');
  const soldListings = listings.filter((p) => p.status === 'sold');
  const totalStockUnits = listings.reduce((sum, p) => sum + (p.status === 'available' ? p.stockQty : 0), 0);
  const pendingOrders = orders.filter((o) => o.status === 'pending_payment' || o.status === 'confirmed');
  const realRevenueMinor = orders
    .filter((o) => o.status === 'confirmed' || o.status === 'delivered')
    .reduce((sum, o) => sum + o.total.amountMinor, 0);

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
        warranty: { durationMonths: null, provider: 'seller', summary: 'Seller warranty [TBD]' },
        price: { amountMinor: Math.round(Number(values.priceInr) * 100), currency: 'INR' },
        originalPriceMinor: values.originalPriceInr ? Math.round(Number(values.originalPriceInr) * 100) : null,
        isNegotiable: values.isNegotiable,
        location: values.sellerLocation,
        deliveryMode: values.deliveryMode,
        countryCode: 'IN',
        stockQty: values.stockQty,
        status: values.status,
        seller: {
          id: userId,
          displayName: sellerProfile?.businessName || sellerProfile?.fullName || userDisplayName,
          sellerType: 'business',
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
      onNotify(editing ? 'Product updated in Firestore.' : 'Product submitted for moderation.');
      setEditing(null);
      setTab('products');
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to save product.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustStock = async (phone: PhoneListing, delta: number) => {
    const nextQty = Math.max(0, Math.min(10000, phone.stockQty + delta));
    try {
      await saveRealPhoneListing({ ...phone, stockQty: nextQty }, userId, false, isAdmin);
      onNotify(`Stock updated to ${nextQty} for ${phone.model}.`);
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update stock.');
    }
  };

  const handleToggleArchive = async (phone: PhoneListing) => {
    const nextStatus: PhoneListing['status'] = phone.status === 'archived' ? 'pending_review' : 'archived';
    try {
      await updatePhoneListingStatus(phone.id, nextStatus, isAdmin);
      onNotify(`${phone.model} moved to ${nextStatus.replace('_', ' ')}.`);
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update listing.');
    }
  };

  const handleDelete = async (phone: PhoneListing) => {
    if (!window.confirm(`Delete listing "${phone.title}"?`)) return;
    try {
      await deleteRealPhoneListing(phone.id, isAdmin);
      onNotify('Listing deleted.');
      await loadData();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to delete listing.');
    }
  };

  const handlePlanChange = async (plan: 'free' | 'starter' | 'pro') => {
    if (!sellerProfile) {
      onNotify('Submit your Business Seller profile first to save a subscription preference.');
      return;
    }
    try {
      await updateSellerProfilePlan(userId, plan);
      await onProfileUpdated();
      onNotify(`Subscription plan preference updated to ${plan.toUpperCase()} (billing [TBD]).`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update plan preference.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title={sellerProfile?.businessName || 'Business Seller Console'}
        description="Manage smartphone inventory, listings, buyer enquiries, orders, analytics, and shop profile."
      />

      <div className="flex flex-wrap gap-2 pb-3 border-b border-[#0C1E28]/12 dark:border-white/12">
        {BUSINESS_TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setTab(id);
                if (id !== 'add') setEditing(null);
              }}
              className={`inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-bold'
                  : 'bg-white/55 dark:bg-[#0B1A24]/50 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:border-[#0C1E28]/25 dark:hover:border-white/28 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Active Listings</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">{activeListings.length}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Units In Stock</p>
              <p className="text-2xl font-extrabold font-mono text-sky-700 dark:text-[#60A5FA] tabular-nums">{totalStockUnits}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Products Sold</p>
              <p className="text-2xl font-extrabold font-mono text-[#A36900] dark:text-[#F5B700] tabular-nums">{soldListings.length}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Confirmed Revenue</p>
              <p className="text-2xl font-extrabold font-mono text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                {formatMoney({ amountMinor: realRevenueMinor, currency: 'INR' })}
              </p>
            </Card>
          </div>
          <Notice tone="info" title="Honest reporting">
            Revenue and order KPIs reflect strictly verified orders — Mobix never displays fabricated sales numbers.
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setTab('add')}>
              Add new smartphone
            </Button>
            <Button variant="secondary" onClick={() => setTab('inventory')}>
              Manage inventory
            </Button>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">{listings.length} total listings</p>
            <Button variant="primary" onClick={() => setTab('add')}>Add Phone</Button>
          </div>
          {listings.length === 0 ? (
            <EmptyState
              title="No products in your store yet"
              description="Add new, used, or refurbished smartphones to populate your store catalog."
              actionLabel="Add Phone"
              onAction={() => setTab('add')}
            />
          ) : (
            listings.map((phone) => (
              <Card key={phone.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{phone.title}</p>
                    <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                    <span className="text-[11px] uppercase font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">
                      {phone.status.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                    <span className="text-[11px] uppercase font-mono font-medium text-[#456272] dark:text-[#A9C0CD]">
                      {phone.listingType}
                    </span>
                  </div>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] font-mono tabular-nums">
                    {formatMoney(phone.price)} · Stock: {phone.stockQty} · {phone.color}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => { setEditing(phone); setTab('add'); }}>
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button variant="secondary" onClick={() => void handleToggleArchive(phone)}>
                    {phone.status === 'archived' ? 'Resubmit' : 'Deactivate'}
                  </Button>
                  {phone.status !== 'available' && (
                    <Button variant="danger" onClick={() => void handleDelete(phone)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'add' && (
        <ListingForm
          mode="business_seller"
          initialValues={editing ? listingToFormValues(editing) : undefined}
          submitting={busy}
          onCancel={() => { setEditing(null); setTab('products'); }}
          onSubmit={handleSaveListing}
        />
      )}

      {tab === 'inventory' && (
        listings.length === 0 ? (
          <EmptyState title="No inventory items" description="Add smartphones first to adjust stock quantities." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#0C1E28]/12 dark:border-white/12 text-xs text-[#456272] dark:text-[#A9C0CD]">
                  <th className="py-2.5 pr-4">Model</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Price</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Stock Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                {listings.map((phone) => (
                  <tr key={phone.id} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 pr-4 font-medium text-[#0C1E28] dark:text-[#F4F8FB]">{phone.title}</td>
                    <td className="py-3 pr-4 capitalize text-[#456272] dark:text-[#A9C0CD]">{phone.listingType}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">{formatMoney(phone.price)}</td>
                    <td className="py-3 pr-4 text-xs uppercase font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">{phone.status.replace('_', ' ')}</td>
                    <td className="py-3">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(phone, -1)}
                          className="h-9 w-9 rounded-lg bg-white/75 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/12 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#F5B700] font-semibold cursor-pointer transition-colors"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold tabular-nums w-8 text-center text-[#0C1E28] dark:text-[#F4F8FB]">{phone.stockQty}</span>
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(phone, 1)}
                          className="h-9 w-9 rounded-lg bg-white/75 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/12 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#F5B700] font-semibold cursor-pointer transition-colors"
                        >
                          +
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}

      {tab === 'orders' && (
        pendingOrders.length === 0 ? (
          <EmptyState title="No pending orders" description="Orders containing your store listings will appear here once live checkout completes." />
        ) : (
          <div className="space-y-3">
            {pendingOrders.map((order) => (
              <Card key={order.id} className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{order.orderNumber}</p>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD] capitalize">{order.status.replace('_', ' ')} · {order.items.length} item(s)</p>
                </div>
                <span className="font-mono font-bold text-[#A36900] dark:text-[#F5B700] tabular-nums">{formatMoney(order.total)}</span>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'customers' && (
        <EnquiryInbox
          threads={enquiries}
          role="seller"
          emptyTitle="No customer enquiries"
          emptyDescription="Questions from buyers about your listings will appear in this inbox."
          onReply={async (thread, text) => {
            await replyToEnquiry(thread, 'seller', sellerProfile?.businessName || userDisplayName, text);
            await loadData();
          }}
        />
      )}

      {tab === 'analytics' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5 space-y-1">
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">New / Used / Refurbished</p>
            <p className="text-lg font-mono font-bold text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
              {listings.filter((p) => p.listingType === 'new').length} /{' '}
              {listings.filter((p) => p.listingType === 'used').length} /{' '}
              {listings.filter((p) => p.listingType === 'refurbished').length}
            </p>
          </Card>
          <Card className="p-5 space-y-1">
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Customer Enquiries</p>
            <p className="text-lg font-mono font-bold text-sky-700 dark:text-[#60A5FA] tabular-nums">{enquiries.length}</p>
          </Card>
          <Card className="p-5 space-y-1">
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Pending Review</p>
            <p className="text-lg font-mono font-bold text-[#A36900] dark:text-[#F5B700] tabular-nums">
              {listings.filter((p) => p.status === 'pending_review').length}
            </p>
          </Card>
        </div>
      )}

      {tab === 'subscription' && (
        <div className="space-y-4">
          <Notice tone="info" title="Subscription billing [TBD]">
            Choose a preferred seller plan below. Live payment billing connects once commercial pricing is finalized.
          </Notice>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLANS.map((plan) => {
              const current = (sellerProfile?.subscriptionPlan ?? 'free') === plan.id;
              return (
                <Card key={plan.id} className={`space-y-3 ${current ? 'border-[#F5B700] ring-1 ring-[#F5B700]/40' : ''}`}>
                  <h3 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{plan.name}</h3>
                  <p className="font-mono text-sm font-semibold text-[#A36900] dark:text-[#F5B700]">{plan.priceLabel}</p>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">{plan.limitLabel}</p>
                  <Button
                    variant={current ? 'primary' : 'secondary'}
                    fullWidth
                    disabled={current}
                    onClick={() => void handlePlanChange(plan.id)}
                  >
                    {current ? 'Current plan' : 'Select preference'}
                  </Button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <Card className="space-y-3 max-w-2xl">
          <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Business Profile</h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Business Name</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.businessName || 'Not submitted'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Owner Name</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.fullName || userDisplayName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Email</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{userEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Verification Status</dt>
              <dd className="text-[#A36900] dark:text-[#F5B700] font-semibold uppercase font-mono text-xs">{sellerProfile?.approvalStatus || 'pending'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Business Address</dt>
              <dd className="text-[#0C1E28] dark:text-[#F4F8FB] font-medium">{sellerProfile?.businessAddress || 'Not set'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#456272] dark:text-[#A9C0CD]">Shop Details</dt>
              <dd className="text-[#314E5E] dark:text-[#C8DCE6]">{sellerProfile?.shopDetails || 'Not provided'}</dd>
            </div>
          </dl>
        </Card>
      )}
    </div>
  );
}
