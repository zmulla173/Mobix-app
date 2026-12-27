import {
  Building2,
  Edit3,
  Eye,
  PlusCircle,
  RefreshCw,
  Smartphone,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ListingForm, type ListingFormValues } from '../../components/phones/ListingForm.tsx';
import { Button, Card, EmptyState, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { formatMoney } from '../../config/regions.ts';
import { demoItemToPhoneListing } from '../../data/demoCatalogSeed.ts';
import {
  createDemoListingApi,
  createDemoSellerProfile,
  deleteDemoListingApi,
  fetchDemoListings,
  fetchMyDemoSellerProfile,
  loadStoredDemoSession,
  saveStoredDemoSession,
  updateDemoListingApi,
  updateDemoSellerProfile,
  uploadDemoProductImage,
  type DemoSellerListing,
  type DemoSellerProfile,
} from '../../services/demoSellerService.ts';
import type { PhoneListing } from '../../types/domain.ts';

type DemoTab = 'listings' | 'add' | 'profile';

interface DemoSellerDashboardProps {
  demoModeEnabled: boolean;
  onCatalogChanged: () => Promise<void>;
  onOpenListingDetails: (phone: PhoneListing) => void;
  onGoToAccount: () => void;
  onNotify: (message: string) => void;
}

function demoListingToFormValues(item: DemoSellerListing): ListingFormValues {
  const urls =
    Array.isArray(item.mediaUrls) && item.mediaUrls.length > 0
      ? item.mediaUrls
      : item.imageUrl
        ? [item.imageUrl]
        : [];
  return {
    id: item.id,
    brand: item.brand,
    model: item.model,
    variant: item.variant || `${item.ramGb}GB / ${item.storageGb}GB`,
    ramGb: item.ramGb,
    storageGb: item.storageGb,
    color: item.color,
    title: item.title,
    description: item.description || '',
    listingType: item.listingType,
    conditionGrade: item.conditionGrade,
    displaySpec: item.displaySpec || '',
    processor: item.processor || '',
    cameraSpec: item.cameraSpec || '',
    batteryCapacityMah: item.batteryCapacityMah || 5000,
    batteryHealthPct: item.batteryHealthPct !== null ? String(item.batteryHealthPct) : '',
    batterySource: item.batterySource,
    os: item.os || 'Android',
    network: item.network || '5G Dual SIM',
    priceInr: String(item.priceInr),
    originalPriceInr: item.originalPriceInr ? String(item.originalPriceInr) : '',
    stockQty: item.stockQty,
    isNegotiable: item.isNegotiable,
    sellerLocation: item.sellerLocation,
    purchaseDate: '',
    accessories: '',
    deliveryMode: item.deliveryMode,
    status: item.isActive ? 'available' : 'archived',
    images: urls.map((url, idx) => ({
      url,
      altText: item.imageAlt || item.title,
      isPrimary: idx === 0,
    })),
  };
}

/**
 * Fully functional No-Authentication Demo Seller Dashboard.
 * Gated strictly by DEMO_MODE; writes exclusively to isolated demo backend storage
 * so real users, real listings, and real orders are never touched.
 */
export function DemoSellerDashboard({
  demoModeEnabled,
  onCatalogChanged,
  onOpenListingDetails,
  onGoToAccount,
  onNotify,
}: DemoSellerDashboardProps) {
  const [seller, setSeller] = useState<DemoSellerProfile | null>(null);
  const [ownerToken, setOwnerToken] = useState<string>('');
  const [listings, setListings] = useState<DemoSellerListing[]>([]);
  const [tab, setTab] = useState<DemoTab>('listings');
  const [editing, setEditing] = useState<DemoSellerListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Create / Edit demo seller profile form state
  const [sellerName, setSellerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [sellerType, setSellerType] = useState<'individual' | 'business'>('individual');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const loadMyListings = useCallback(async (sellerId: string, token: string) => {
    try {
      const resp = await fetchDemoListings({ demoSellerId: sellerId, ownerToken: token });
      setListings(resp.items);
    } catch {
      setListings([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      const stored = loadStoredDemoSession();
      if (!stored) {
        if (active) setLoading(false);
        return;
      }
      const existing = await fetchMyDemoSellerProfile(stored.sellerId, stored.ownerToken);
      if (!active) return;
      if (existing) {
        setSeller(existing);
        setOwnerToken(stored.ownerToken);
        setSellerName(existing.sellerName);
        setPhoneNumber(existing.phoneNumber ?? '');
        setEmail(existing.email ?? '');
        setLocation(existing.location);
        setSellerType(existing.sellerType);
        await loadMyListings(existing.id, stored.ownerToken);
      } else {
        saveStoredDemoSession(null);
      }
      if (active) setLoading(false);
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [loadMyListings]);

  const validateProfile = (): boolean => {
    const errs: Record<string, string> = {};
    if (sellerName.trim().length < 2) errs.sellerName = 'Enter a seller name (at least 2 characters).';
    if (location.trim().length < 2) errs.location = 'Enter your city or location.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email or leave blank.';
    }
    setProfileErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreateProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateProfile()) return;
    setBusy(true);
    try {
      const created = await createDemoSellerProfile({
        sellerName: sellerName.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
        location: location.trim(),
        sellerType,
      });
      setSeller(created.seller);
      setOwnerToken(created.ownerToken);
      setListings([]);
      setTab('add');
      onNotify(`DEMO seller profile created for ${created.seller.sellerName}. Start adding phones!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create demo seller profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!seller || !ownerToken || !validateProfile()) return;
    setBusy(true);
    try {
      const updated = await updateDemoSellerProfile(seller.id, ownerToken, {
        sellerName: sellerName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        location: location.trim(),
        sellerType,
      });
      setSeller(updated);
      await loadMyListings(updated.id, ownerToken);
      await onCatalogChanged();
      onNotify('DEMO seller profile updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update demo seller profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchProfile = () => {
    saveStoredDemoSession(null);
    setSeller(null);
    setOwnerToken('');
    setListings([]);
    setEditing(null);
    setSellerName('');
    setPhoneNumber('');
    setEmail('');
    setLocation('');
    setSellerType('individual');
    setTab('listings');
    onNotify('Cleared local demo seller session. Create a new demo profile anytime.');
  };

  const handleUploadImage = async (file: File): Promise<string> => {
    const uploaded = await uploadDemoProductImage(file);
    return uploaded.url;
  };

  const handleSaveListing = async (values: ListingFormValues) => {
    if (!seller || !ownerToken) return;
    setBusy(true);
    try {
      const primary = values.images.find((i) => i.isPrimary) ?? values.images[0];
      const mediaUrls = values.images
        .filter((i) => !i.localPreview)
        .map((i) => i.url);
      const payload: Record<string, unknown> = {
        demoSellerId: seller.id,
        brand: values.brand,
        model: values.model,
        variant: values.variant,
        title: values.title,
        description: values.description || `DEMO listing by ${seller.sellerName}.`,
        listingType: values.listingType,
        conditionGrade: values.conditionGrade,
        ramGb: values.ramGb,
        storageGb: values.storageGb,
        color: values.color,
        displaySpec: values.displaySpec || 'AMOLED Display',
        processor: values.processor || 'Not specified',
        cameraSpec: values.cameraSpec || 'Not specified',
        batteryCapacityMah: values.batteryCapacityMah,
        batteryHealthPct: values.batteryHealthPct ? Number(values.batteryHealthPct) : null,
        batterySource: values.batterySource,
        os: values.os,
        network: values.network,
        priceInr: Number(values.priceInr),
        originalPriceInr: values.originalPriceInr ? Number(values.originalPriceInr) : null,
        isNegotiable: values.isNegotiable,
        sellerLocation: values.sellerLocation || seller.location,
        deliveryMode: values.deliveryMode,
        stockQty: seller.sellerType === 'individual' ? 1 : values.stockQty,
        imageUrl: primary && !primary.localPreview ? primary.url : mediaUrls[0] || '',
        imageAlt: primary?.altText || values.title,
        mediaUrls,
        isActive: values.status !== 'archived',
      };

      if (editing) {
        await updateDemoListingApi(editing.id, ownerToken, payload);
        onNotify(`Updated DEMO listing "${values.title}".`);
      } else {
        await createDemoListingApi(ownerToken, payload);
        onNotify(`Published DEMO listing "${values.title}" to the marketplace!`);
      }
      setEditing(null);
      setTab('listings');
      await loadMyListings(seller.id, ownerToken);
      await onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save demo listing.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteListing = async (item: DemoSellerListing) => {
    if (!seller || !ownerToken) return;
    setBusy(true);
    try {
      await deleteDemoListingApi(item.id, ownerToken);
      await loadMyListings(seller.id, ownerToken);
      await onCatalogChanged();
      onNotify(`Deleted DEMO listing "${item.title}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete demo listing.');
    } finally {
      setBusy(false);
    }
  };

  if (!demoModeEnabled) {
    return (
      <div className="space-y-6">
        <SectionHeader
          as="h1"
          title="Demo Seller Mode Disabled"
          description="DEMO_MODE is currently turned off by the administrator."
        />
        <Notice tone="warning" title="Standard authentication active">
          No-login demo selling is disabled right now. Sign in with Google in Profile &amp; Roles
          to register and submit verified seller listings.
        </Notice>
        <Button variant="primary" onClick={onGoToAccount}>
          Go to Profile &amp; Roles
        </Button>
      </div>
    );
  }

  if (loading) {
    return (
      <Card className="p-8 text-center text-sm text-[#456272] dark:text-[#A9C0CD]">
        Loading demo seller workspace...
      </Card>
    );
  }

  if (!seller) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <SectionHeader
          as="h1"
          title="Become a Demo Seller"
          description="No sign-up, password, OTP, or email verification required while DEMO_MODE is active."
        />

        <Notice tone="info" title="DEMO environment — isolated from real data">
          Your temporary seller profile and smartphone listings are saved in the separate demo
          database so they persist after refreshing the page. Real users, listings, and payments
          are never exposed or processed in demo mode.
        </Notice>

        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-white/75 dark:bg-[#08151E]/55 border border-[#0C1E28]/12 dark:border-white/12 text-[#A36900] dark:text-[#F5B700] flex items-center justify-center shrink-0">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] flex items-center gap-2">
                Create Temporary Seller Profile
                <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                <span className="text-[11px] font-mono font-bold tracking-wider text-[#A36900] dark:text-[#F5B700]">
                  DEMO
                </span>
              </h2>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Enter basic display info to immediately add, edit, and delete demo smartphones.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleCreateProfile(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSellerType('individual')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  sellerType === 'individual'
                    ? 'border-[#B47A00] dark:border-[#F5B700] bg-[#F5B700]/14 dark:bg-[#F5B700]/12 text-[#0C1E28] dark:text-[#F4F8FB]'
                    : 'border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 text-[#314E5E] dark:text-[#C8DCE6] hover:border-[#0C1E28]/25 dark:hover:border-white/28'
                }`}
              >
                <User
                  className={`h-5 w-5 mb-1.5 ${sellerType === 'individual' ? 'text-[#A36900] dark:text-[#F5B700]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}
                  aria-hidden="true"
                />
                <p className="text-sm font-bold">Individual Seller</p>
                <p className="text-xs mt-0.5 text-[#456272] dark:text-[#A9C0CD]">
                  List a personal smartphone
                </p>
              </button>
              <button
                type="button"
                onClick={() => setSellerType('business')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  sellerType === 'business'
                    ? 'border-[#B47A00] dark:border-[#F5B700] bg-[#F5B700]/14 dark:bg-[#F5B700]/12 text-[#0C1E28] dark:text-[#F4F8FB]'
                    : 'border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 text-[#314E5E] dark:text-[#C8DCE6] hover:border-[#0C1E28]/25 dark:hover:border-white/28'
                }`}
              >
                <Building2
                  className={`h-5 w-5 mb-1.5 ${sellerType === 'business' ? 'text-[#A36900] dark:text-[#F5B700]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}
                  aria-hidden="true"
                />
                <p className="text-sm font-bold">Business Seller</p>
                <p className="text-xs mt-0.5 text-[#456272] dark:text-[#A9C0CD]">
                  Manage shop demo inventory
                </p>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Seller name *"
                placeholder={sellerType === 'business' ? 'e.g. Demo Mobile Hub' : 'e.g. Priya Sharma'}
                value={sellerName}
                error={profileErrors.sellerName}
                onChange={(e) => setSellerName(e.target.value)}
              />
              <Input
                label="Location / City *"
                placeholder="e.g. Mumbai, Maharashtra"
                value={location}
                error={profileErrors.location}
                onChange={(e) => setLocation(e.target.value)}
              />
              <Input
                label="Phone number (optional)"
                placeholder="e.g. +91 98XXXXXX10"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
              <Input
                label="Email (optional)"
                type="email"
                placeholder="name@example.com"
                value={email}
                error={profileErrors.email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? 'Creating profile...' : 'Start Selling (DEMO)'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0C1E28] dark:text-[#F4F8FB]">
              Demo Seller Dashboard
            </h1>
            <span className="text-xs text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
            <span className="text-xs font-mono font-bold tracking-wider text-[#A36900] dark:text-[#F5B700]">
              DEMO
            </span>
          </div>
          <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">
            {seller.sellerName} · {seller.sellerType === 'business' ? 'Business Seller' : 'Individual Seller'} · {seller.location}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => void loadMyListings(seller.id, ownerToken)}
            disabled={busy}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null);
              setTab('add');
            }}
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Add Phone</span>
          </Button>
        </div>
      </div>

      <Notice tone="info" title="DEMO seller session active (no login required)">
        Listings you add appear immediately on the marketplace marked <strong>DEMO</strong> and
        persist after refreshing the page. Payments and real orders are disabled in demo mode.
      </Notice>

      <div className="flex flex-wrap gap-2 pb-2 border-b border-[#0C1E28]/12 dark:border-white/12" role="tablist" aria-label="Demo seller sections">
        {(
          [
            { id: 'listings', label: `My Listings (${listings.length})`, Icon: Smartphone },
            { id: 'add', label: editing ? 'Edit Phone' : 'Add Smartphone', Icon: PlusCircle },
            { id: 'profile', label: 'Demo Profile', Icon: User },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (id !== 'add') setEditing(null);
                setTab(id);
              }}
              className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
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

      {tab === 'listings' && (
        <div className="space-y-4">
          {listings.length === 0 ? (
            <EmptyState
              title="No demo phones listed yet"
              description="Add your first smartphone to see it live on the Mobix marketplace marked DEMO."
              actionLabel="Add Smartphone"
              onAction={() => {
                setEditing(null);
                setTab('add');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {listings.map((item) => {
                const phoneCardData = demoItemToPhoneListing(item);
                const img = phoneCardData.media[0]?.url;
                return (
                  <Card key={item.id} className="flex flex-col sm:flex-row gap-4">
                    <div className="w-full sm:w-28 h-36 sm:h-28 rounded-xl overflow-hidden mobix-studio-pedestal border border-[#0C1E28]/12 dark:border-white/12 shrink-0">
                      {img ? (
                        <img
                          src={img}
                          alt={item.imageAlt || item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#7A94A3] dark:text-[#86A1B0] text-xs">
                          No image
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                          <span className="font-bold tracking-wider text-[#A36900] dark:text-[#F5B700]">
                            DEMO
                          </span>
                          <span className="text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                          <span className="text-[#456272] dark:text-[#A9C0CD] font-semibold uppercase">
                            {item.listingType} · {item.conditionGrade}
                          </span>
                          {!item.isActive && (
                            <>
                              <span className="text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                              <span className="text-rose-600 dark:text-[#F87171] font-semibold">
                                Hidden
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB] truncate">{item.title}</h3>
                        <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                          {item.ramGb}GB / {item.storageGb}GB · {item.color} · {item.sellerLocation}
                        </p>
                        <p className="text-lg font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">
                          {formatMoney(phoneCardData.price)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => onOpenListingDetails(phoneCardData)}
                          className="min-h-10 px-3 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditing(item);
                            setTab('add');
                          }}
                          className="min-h-10 px-3 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="danger"
                          disabled={busy}
                          onClick={() => void handleDeleteListing(item)}
                          className="min-h-10 px-3 text-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'add' && (
        <ListingForm
          key={editing?.id ?? 'new-demo-listing'}
          mode="demo_seller"
          initialValues={
            editing
              ? demoListingToFormValues(editing)
              : {
                  sellerLocation: seller.location,
                  listingType: seller.sellerType === 'individual' ? 'used' : 'new',
                }
          }
          submitting={busy}
          submitLabel={editing ? 'Save DEMO Changes' : 'Publish DEMO Phone'}
          onUploadImage={handleUploadImage}
          onCancel={() => {
            setEditing(null);
            setTab('listings');
          }}
          onSubmit={handleSaveListing}
        />
      )}

      {tab === 'profile' && (
        <Card className="space-y-5 max-w-2xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] flex items-center gap-2">
                Temporary Seller Profile
                <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                <span className="text-[11px] font-mono font-bold tracking-wider text-[#A36900] dark:text-[#F5B700]">
                  DEMO
                </span>
              </h2>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Changes automatically update your DEMO listings on the marketplace.
              </p>
            </div>
            <Button variant="ghost" onClick={handleSwitchProfile}>
              Switch / New Profile
            </Button>
          </div>

          <form onSubmit={(e) => void handleUpdateProfile(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Seller name *"
                value={sellerName}
                error={profileErrors.sellerName}
                onChange={(e) => setSellerName(e.target.value)}
              />
              <Input
                label="Location / City *"
                value={location}
                error={profileErrors.location}
                onChange={(e) => setLocation(e.target.value)}
              />
              <Input
                label="Phone number (optional)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
              <Input
                label="Email (optional)"
                type="email"
                value={email}
                error={profileErrors.email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="ds-seller-type" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Seller type
              </label>
              <select
                id="ds-seller-type"
                value={sellerType}
                onChange={(e) => setSellerType(e.target.value as 'individual' | 'business')}
                className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] max-w-xs hover:border-[#0C1E28]/25 dark:hover:border-white/28 focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
              >
                <option value="individual">Individual Seller</option>
                <option value="business">Business Seller</option>
              </select>
            </div>

            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Saving...' : 'Save Demo Profile'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
