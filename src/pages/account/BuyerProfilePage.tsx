import {
  CheckCircle2,
  Download,
  Heart,
  MapPin,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Button, Card, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { FIRESTORE_MAX_LENGTHS } from '../../config/firebaseSchema.ts';
import { BRANDS } from '../../data/mockCatalog.ts';
import { listEnquiriesForUser, replyToEnquiry } from '../../services/marketplaceService.ts';
import {
  deleteAddress,
  exportBuyerDataJson,
  getUserProfileDoc,
  listSavedAddresses,
  requestAccountDeletion,
  saveAddress,
  saveBuyerProfile,
  setDefaultAddress,
  validateIndianOrGeneralPhone,
  validatePostalCode,
} from '../../services/profileService.ts';
import type {
  BudgetRangeInr,
  EnquiryThread,
  Order,
  SavedAddress,
  SellerProfileRecord,
  UserNotificationPrefs,
  UserProfile,
} from '../../types/domain.ts';
import { EnquiryInbox } from '../dashboards/EnquiryInbox.tsx';
import { RoleRegistrationCard } from '../dashboards/RoleRegistrationCard.tsx';

interface BuyerProfilePageProps {
  user: FirebaseUser;
  sellerProfile: SellerProfileRecord | null;
  wishlistCount: number;
  cartCount: number;
  orders: readonly Order[];
  catalogSource: 'mock' | 'firestore';
  firestoreBusy: boolean;
  onSyncFirestoreCatalog?: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onProfileRefreshed: () => Promise<void>;
  onNavigateBrowse?: () => void;
  onNavigateOrders: () => void;
  onNavigateExchange: () => void;
}

const BUDGET_OPTIONS: ReadonlyArray<{ value: BudgetRangeInr; label: string }> = [
  { value: 'any', label: 'Any budget' },
  { value: 'under_25k', label: 'Under ₹25,000' },
  { value: '25k_50k', label: '₹25,000 – ₹50,000' },
  { value: '50k_80k', label: '₹50,000 – ₹80,000' },
  { value: 'above_80k', label: 'Above ₹80,000' },
];

const EMPTY_ADDRESS = {
  id: '' as string,
  label: 'Home',
  recipientName: '',
  phoneNumber: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  postalCode: '',
  isDefault: false,
};

function formatDate(iso: string | null | undefined): string {
  if (!iso || iso.startsWith('1970-01-01')) return 'Not recorded yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded yet';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function BuyerProfilePage({
  user,
  sellerProfile,
  wishlistCount,
  cartCount,
  orders,
  catalogSource,
  firestoreBusy,
  onSyncFirestoreCatalog,
  onSignIn,
  onSignOut,
  onProfileRefreshed,
  onNavigateBrowse,
  onNavigateOrders,
  onNavigateExchange,
}: BuyerProfilePageProps) {
  const [loading, setLoading] = useState(true);
  const [profileDoc, setProfileDoc] = useState<UserProfile | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [threads, setThreads] = useState<EnquiryThread[]>([]);

  // Editable personal & preference fields
  const [fullName, setFullName] = useState(user.displayName ?? '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en-IN');
  const [preferredBrands, setPreferredBrands] = useState<string[]>([]);
  const [budgetRangeInr, setBudgetRangeInr] = useState<BudgetRangeInr>('any');
  const [notificationPrefs, setNotificationPrefs] = useState<UserNotificationPrefs>({
    orderUpdates: true,
    priceAlerts: false,
    marketing: false,
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Address form state
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [addressDraft, setAddressDraft] = useState(EMPTY_ADDRESS);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  // Data export / deletion state
  const [exporting, setExporting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [requestingDelete, setRequestingDelete] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      getUserProfileDoc(user.uid),
      listSavedAddresses(user.uid),
      listEnquiriesForUser(user.uid, 'buyer'),
    ])
      .then(([docRes, addrRes, threadRes]) => {
        if (!active) return;
        setProfileDoc(docRes);
        if (docRes) {
          setFullName(docRes.fullName || user.displayName || '');
          setPhoneNumber(docRes.phoneNumber ?? '');
          setAlternatePhone(docRes.alternatePhone ?? '');
          setPreferredLanguage(docRes.preferredLanguage ?? 'en-IN');
          setPreferredBrands(docRes.preferredBrands ?? []);
          setBudgetRangeInr(docRes.budgetRangeInr ?? 'any');
          setNotificationPrefs(
            docRes.notificationPrefs ?? {
              orderUpdates: true,
              priceAlerts: false,
              marketing: false,
            }
          );
        }
        setAddresses(addrRes);
        setThreads(threadRes);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.uid, user.displayName]);

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(fullName.trim().length >= 2),
      Boolean(user.emailVerified),
      Boolean(phoneNumber.trim().length >= 8),
      Boolean(addresses.length > 0),
      Boolean(preferredBrands.length > 0),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [fullName, user.emailVerified, phoneNumber, addresses.length, preferredBrands.length]);

  const toggleBrand = (brand: string) => {
    setPreferredBrands((prev) => {
      if (prev.includes(brand)) return prev.filter((b) => b !== brand);
      if (prev.length >= FIRESTORE_MAX_LENGTHS.maxPreferredBrands) return prev;
      return [...prev, brand];
    });
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileNotice(null);
    if (fullName.trim().length < 2) {
      setProfileNotice({ tone: 'error', text: 'Enter your full name (at least 2 characters).' });
      return;
    }
    const phoneErr = validateIndianOrGeneralPhone(phoneNumber, false);
    if (phoneErr) {
      setProfileNotice({ tone: 'error', text: phoneErr });
      return;
    }
    const altErr = validateIndianOrGeneralPhone(alternatePhone, false);
    if (altErr) {
      setProfileNotice({ tone: 'error', text: `Alternate phone: ${altErr}` });
      return;
    }

    setSavingProfile(true);
    try {
      await saveBuyerProfile(user.uid, {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        alternatePhone: alternatePhone.trim(),
        countryCode: 'IN',
        locale: preferredLanguage,
        preferredLanguage,
        preferredBrands,
        budgetRangeInr,
        notificationPrefs,
        photoUrl: user.photoURL ?? null,
      });
      setProfileNotice({ tone: 'success', text: 'Your buyer profile has been saved.' });
      await onProfileRefreshed();
    } catch (err) {
      setProfileNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile right now.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAddress = async (event: React.FormEvent) => {
    event.preventDefault();
    setAddressError(null);

    if (addressDraft.recipientName.trim().length < 2) {
      setAddressError('Enter the recipient name.');
      return;
    }
    const phoneErr = validateIndianOrGeneralPhone(addressDraft.phoneNumber, true);
    if (phoneErr) {
      setAddressError(phoneErr);
      return;
    }
    if (addressDraft.line1.trim().length < 3) {
      setAddressError('Enter house/flat number and street address.');
      return;
    }
    if (addressDraft.city.trim().length < 2 || addressDraft.state.trim().length < 2) {
      setAddressError('Enter both city and state.');
      return;
    }
    const pinErr = validatePostalCode(addressDraft.postalCode);
    if (pinErr) {
      setAddressError(pinErr);
      return;
    }

    setSavingAddress(true);
    try {
      await saveAddress(
        user.uid,
        {
          id: addressDraft.id || undefined,
          label: addressDraft.label,
          recipientName: addressDraft.recipientName,
          phoneNumber: addressDraft.phoneNumber,
          line1: addressDraft.line1,
          line2: addressDraft.line2,
          landmark: addressDraft.landmark,
          city: addressDraft.city,
          state: addressDraft.state,
          postalCode: addressDraft.postalCode,
          isDefault: addressDraft.isDefault,
        },
        addresses
      );
      const refreshed = await listSavedAddresses(user.uid);
      setAddresses(refreshed);
      setAddressDraft(EMPTY_ADDRESS);
      setAddressFormOpen(false);
    } catch (err) {
      setAddressError(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    setPrivacyNotice(null);
    try {
      const json = await exportBuyerDataJson(user.uid, orders);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mobix-buyer-data-${user.uid.slice(0, 8)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setPrivacyNotice('Downloaded your personal data snapshot as JSON.');
    } catch {
      setPrivacyNotice('Unable to export data right now. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleRequestDeletion = async () => {
    setRequestingDelete(true);
    setPrivacyNotice(null);
    try {
      await requestAccountDeletion(user.uid);
      setProfileDoc((prev) =>
        prev ? { ...prev, deletionRequestedAt: new Date().toISOString() } : prev
      );
      setConfirmDeleteOpen(false);
      setPrivacyNotice('Account deletion request recorded for admin review under DPDP Act 2023.');
    } catch {
      setPrivacyNotice('Unable to record deletion request right now.');
    } finally {
      setRequestingDelete(false);
    }
  };

  const initials = (fullName || user.email || 'MB').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Buyer Profile"
        description="Manage your contact details, saved delivery addresses, shopping preferences, and privacy controls."
      />

      {/* Header Identity & Completion Card */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={fullName || 'Buyer avatar'}
                className="h-14 w-14 rounded-2xl object-cover border border-[#0C1E28]/14 dark:border-white/18 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820] flex items-center justify-center font-display font-bold text-lg shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] truncate">
                  {fullName || user.displayName || 'Mobix Buyer'}
                </h2>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0C1E28] text-white dark:bg-white/15 dark:text-[#F5B700]">
                  Buyer
                </span>
                {user.emailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified
                  </span>
                )}
              </div>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] truncate">
                {user.email} · Catalog:{' '}
                <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                  {catalogSource === 'firestore' ? 'Live Firestore' : 'Demo catalog'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {onSyncFirestoreCatalog && (
              <Button variant="secondary" disabled={firestoreBusy} onClick={onSyncFirestoreCatalog}>
                {firestoreBusy ? 'Syncing…' : 'Sync catalog'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => void onSignOut()}>
              Sign out
            </Button>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-[#0C1E28]/10 dark:border-white/12">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#456272] dark:text-[#A9C0CD]">Profile completion</span>
            <span className="font-mono font-bold tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {completionPct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#0C1E28]/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#F5B700] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Activity Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Saved Wishlist</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {wishlistCount}
            </p>
          </div>
          <Heart className="h-5 w-5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
        </Card>
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Cart Items</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {cartCount}
            </p>
          </div>
          <ShoppingCart className="h-5 w-5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
        </Card>
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Orders</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
              {orders.length}
            </p>
          </div>
          <Button variant="secondary" onClick={onNavigateOrders}>
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>View</span>
          </Button>
        </Card>
      </div>

      {/* Personal & Contact Form */}
      <Card className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
              Personal &amp; Contact Details
            </h2>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
            Private
          </span>
        </div>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={FIRESTORE_MAX_LENGTHS.fullName}
              disabled={loading}
            />
            <Input
              label="Verified Email (Google)"
              value={user.email ?? ''}
              disabled
            />
            <Input
              label="Mobile Number"
              placeholder="+91 98765 43210"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              maxLength={FIRESTORE_MAX_LENGTHS.phoneNumber}
              disabled={loading}
            />
            <Input
              label="Alternate Phone (optional)"
              placeholder="+91 91234 56789"
              value={alternatePhone}
              onChange={(e) => setAlternatePhone(e.target.value)}
              maxLength={FIRESTORE_MAX_LENGTHS.phoneNumber}
              disabled={loading}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="buyer-lang" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Preferred Language
              </label>
              <select
                id="buyer-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
              >
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hindi (India)</option>
                <option value="mr-IN">Marathi (India)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="buyer-budget" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Typical Budget Range
              </label>
              <select
                id="buyer-budget"
                value={budgetRangeInr}
                onChange={(e) => setBudgetRangeInr(e.target.value as BudgetRangeInr)}
                className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
              >
                {BUDGET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
              Preferred Brands ({preferredBrands.length}/{FIRESTORE_MAX_LENGTHS.maxPreferredBrands})
            </p>
            <div className="flex flex-wrap gap-2">
              {BRANDS.map((brand) => {
                const active = preferredBrands.includes(brand);
                return (
                  <button
                    key={brand}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleBrand(brand)}
                    className={`min-h-10 px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700]'
                        : 'bg-white/60 dark:bg-[#08151E]/50 text-[#314E5E] dark:text-[#C8DCE6] border-[#0C1E28]/14 dark:border-white/14 hover:border-[#F5B700]'
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/12">
            <p className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
              Notification Preferences
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#2D4856] dark:text-[#C8DCE6]">
              {(
                [
                  { key: 'orderUpdates', label: 'Order & delivery updates' },
                  { key: 'priceAlerts', label: 'Wishlist price drop alerts' },
                  { key: 'marketing', label: 'New launch announcements' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 rounded-xl border border-[#0C1E28]/10 dark:border-white/12 bg-white/45 dark:bg-white/5 px-3.5 py-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={notificationPrefs[key]}
                    onChange={(e) =>
                      setNotificationPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#F5B700]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {profileNotice && (
            <Notice tone={profileNotice.tone} title={profileNotice.tone === 'success' ? 'Saved' : 'Check details'}>
              {profileNotice.text}
            </Notice>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={savingProfile || loading}>
              {savingProfile ? 'Saving…' : 'Save buyer profile'}
            </Button>
            {onNavigateBrowse && (
              <Button type="button" variant="secondary" onClick={onNavigateBrowse}>
                Browse phones
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onNavigateExchange}>
              Exchange a device
            </Button>
          </div>
        </form>
      </Card>

      {/* Saved Delivery Addresses */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                Saved Delivery Addresses
              </h2>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Private delivery book ({addresses.length}/{FIRESTORE_MAX_LENGTHS.maxSavedAddresses} saved).
              </p>
            </div>
          </div>
          {addresses.length < FIRESTORE_MAX_LENGTHS.maxSavedAddresses && !addressFormOpen && (
            <Button
              variant="secondary"
              onClick={() => {
                setAddressDraft({
                  ...EMPTY_ADDRESS,
                  recipientName: fullName,
                  phoneNumber,
                  isDefault: addresses.length === 0,
                });
                setAddressError(null);
                setAddressFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add address</span>
            </Button>
          )}
        </div>

        {addresses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/55 dark:bg-[#08151E]/45 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#0C1E28] dark:text-[#F4F8FB]">
                    {addr.label}
                  </span>
                  {addr.isDefault && (
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F5B700] text-[#0B1820]">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#2D4856] dark:text-[#C8DCE6]">
                  {addr.recipientName} · {addr.phoneNumber}
                </p>
                <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ''}
                  {addr.landmark ? ` (Near ${addr.landmark})` : ''}
                  <br />
                  {addr.city}, {addr.state} – {addr.postalCode}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setAddressDraft({
                        id: addr.id,
                        label: addr.label,
                        recipientName: addr.recipientName,
                        phoneNumber: addr.phoneNumber,
                        line1: addr.line1,
                        line2: addr.line2 ?? '',
                        landmark: addr.landmark ?? '',
                        city: addr.city,
                        state: addr.state,
                        postalCode: addr.postalCode,
                        isDefault: addr.isDefault,
                      });
                      setAddressError(null);
                      setAddressFormOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  {!addr.isDefault && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        void setDefaultAddress(user.uid, addr.id, addresses).then(() =>
                          listSavedAddresses(user.uid).then(setAddresses)
                        );
                      }}
                    >
                      Set default
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    aria-label={`Delete ${addr.label} address`}
                    onClick={() => {
                      void deleteAddress(user.uid, addr.id).then(() =>
                        listSavedAddresses(user.uid).then(setAddresses)
                      );
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          !addressFormOpen && (
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              No saved addresses yet. Add a delivery address for faster checkout.
            </p>
          )
        )}

        {addressFormOpen && (
          <form
            onSubmit={(e) => void handleSaveAddress(e)}
            className="rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/50 dark:bg-[#08151E]/40 p-4 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
              {addressDraft.id ? 'Edit delivery address' : 'Add delivery address'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="addr-label" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Label
                </label>
                <select
                  id="addr-label"
                  value={addressDraft.label}
                  onChange={(e) => setAddressDraft((prev) => ({ ...prev, label: e.target.value }))}
                  className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <Input
                label="Recipient Name *"
                value={addressDraft.recipientName}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, recipientName: e.target.value }))}
              />
              <Input
                label="Recipient Mobile *"
                placeholder="+91 98765 43210"
                value={addressDraft.phoneNumber}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, phoneNumber: e.target.value }))}
              />
              <Input
                label="PIN / Postal Code *"
                placeholder="411001"
                value={addressDraft.postalCode}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, postalCode: e.target.value }))}
              />
              <Input
                label="Address Line 1 *"
                placeholder="Flat / House No., Building, Street"
                value={addressDraft.line1}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, line1: e.target.value }))}
              />
              <Input
                label="Address Line 2 (optional)"
                placeholder="Area, Locality"
                value={addressDraft.line2}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, line2: e.target.value }))}
              />
              <Input
                label="Landmark (optional)"
                value={addressDraft.landmark}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, landmark: e.target.value }))}
              />
              <Input
                label="City *"
                value={addressDraft.city}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, city: e.target.value }))}
              />
              <Input
                label="State *"
                value={addressDraft.state}
                onChange={(e) => setAddressDraft((prev) => ({ ...prev, state: e.target.value }))}
              />
              <label className="flex items-center gap-2 text-xs text-[#2D4856] dark:text-[#C8DCE6] self-end pb-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addressDraft.isDefault}
                  onChange={(e) => setAddressDraft((prev) => ({ ...prev, isDefault: e.target.checked }))}
                  className="h-4 w-4 accent-[#F5B700]"
                />
                <span>Use as default delivery address</span>
              </label>
            </div>
            {addressError && (
              <Notice tone="error" title="Check address">
                {addressError}
              </Notice>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={savingAddress}>
                {savingAddress ? 'Saving…' : 'Save address'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setAddressFormOpen(false);
                  setAddressError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Buyer's Sent Enquiries */}
      <section className="space-y-4">
        <SectionHeader
          title="My Enquiries & Messages"
          description="Private conversations with sellers regarding phones you asked about."
        />
        <EnquiryInbox
          threads={threads}
          role="buyer"
          emptyTitle="No enquiries sent yet"
          emptyDescription="Open any phone detail page and click 'Message seller' to start a conversation."
          onReply={async (thread, text) => {
            const updated = await replyToEnquiry(
              thread,
              'buyer',
              fullName || user.displayName || user.email || 'Buyer',
              text
            );
            setThreads((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }}
        />
      </section>

      {/* Privacy & Data Rights (DPDP Act 2023) */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
            Privacy &amp; Data Controls
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#456272] dark:text-[#A9C0CD]">
          <p>
            Consent recorded:{' '}
            <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
              {formatDate(profileDoc?.consentAt)}
            </span>
          </p>
          <p>
            Last sign-in:{' '}
            <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
              {formatDate(profileDoc?.lastSignInAt)}
            </span>
          </p>
        </div>

        {profileDoc?.deletionRequestedAt && (
          <Notice tone="warning" title="Deletion request recorded">
            Your account deletion request was submitted on {formatDate(profileDoc.deletionRequestedAt)}.
          </Notice>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={exporting} onClick={() => void handleExportData()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? 'Preparing…' : 'Download my data (JSON)'}</span>
          </Button>
          {!profileDoc?.deletionRequestedAt && !confirmDeleteOpen && (
            <Button variant="secondary" onClick={() => setConfirmDeleteOpen(true)}>
              Request account deletion
            </Button>
          )}
        </div>

        {confirmDeleteOpen && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
            <p className="text-xs text-[#0C1E28] dark:text-[#F4F8FB]">
              This flags your account for deletion review by an administrator. You can cancel by
              contacting support before removal is finalized.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                disabled={requestingDelete}
                onClick={() => void handleRequestDeletion()}
              >
                {requestingDelete ? 'Submitting…' : 'Confirm deletion request'}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {privacyNotice && (
          <Notice tone="info" title="Privacy update">
            {privacyNotice}
          </Notice>
        )}
      </Card>

      {/* Apply to upgrade to Seller */}
      <RoleRegistrationCard
        userId={user.uid}
        userEmail={user.email ?? ''}
        userDisplayName={fullName || user.displayName || ''}
        existingProfile={sellerProfile}
        onSignIn={onSignIn}
        onSubmitted={onProfileRefreshed}
      />
    </div>
  );
}
