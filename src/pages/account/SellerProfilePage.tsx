import {
  Building2,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Smartphone,
  Store,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Button, Card, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import { FIRESTORE_MAX_LENGTHS } from '../../config/firebaseSchema.ts';
import { listEnquiriesForUser, replyToEnquiry } from '../../services/marketplaceService.ts';
import {
  countSellerListingsSummary,
  saveSellerProfileDetails,
  validateGstin,
  validateIndianOrGeneralPhone,
  validateMaskedPayoutRef,
} from '../../services/profileService.ts';
import type {
  EnquiryThread,
  SellerPayoutMethod,
  SellerProfileRecord,
} from '../../types/domain.ts';
import { EnquiryInbox } from '../dashboards/EnquiryInbox.tsx';

interface SellerProfilePageProps {
  user: FirebaseUser;
  sellerProfile: SellerProfileRecord | null;
  onSignOut: () => Promise<void>;
  onProfileRefreshed: () => Promise<void>;
  onOpenSellerWorkspace: () => void;
  onNavigateSell: () => void;
}

export function SellerProfilePage({
  user,
  sellerProfile,
  onSignOut,
  onProfileRefreshed,
  onOpenSellerWorkspace,
  onNavigateSell,
}: SellerProfilePageProps) {
  const isBusiness = sellerProfile?.sellerType === 'business_seller';
  const [threads, setThreads] = useState<EnquiryThread[]>([]);
  const [listingCounts, setListingCounts] = useState({ total: 0, live: 0, pending: 0 });

  const [fullName, setFullName] = useState(sellerProfile?.fullName ?? user.displayName ?? '');
  const [contactNumber, setContactNumber] = useState(sellerProfile?.contactNumber ?? '');
  const [cityLocation, setCityLocation] = useState(sellerProfile?.cityLocation ?? '');
  const [publicDisplayName, setPublicDisplayName] = useState(sellerProfile?.publicDisplayName ?? '');
  const [bio, setBio] = useState(sellerProfile?.bio ?? '');
  const [dispatchNote, setDispatchNote] = useState(sellerProfile?.dispatchNote ?? '');
  const [responseTime, setResponseTime] = useState(sellerProfile?.responseTime ?? '');
  const [returnPolicyNote, setReturnPolicyNote] = useState(sellerProfile?.returnPolicyNote ?? '');

  // Business-only fields
  const [businessName, setBusinessName] = useState(sellerProfile?.businessName ?? '');
  const [businessAddress, setBusinessAddress] = useState(sellerProfile?.businessAddress ?? '');
  const [shopDetails, setShopDetails] = useState(sellerProfile?.shopDetails ?? '');
  const [verificationDocRef, setVerificationDocRef] = useState(
    sellerProfile?.verificationDocRef ?? ''
  );
  const [gstin, setGstin] = useState(sellerProfile?.gstin ?? '');
  const [storeHours, setStoreHours] = useState(sellerProfile?.storeHours ?? '');
  const [pickupLocation, setPickupLocation] = useState(sellerProfile?.pickupLocation ?? '');
  const [supportEmail, setSupportEmail] = useState(sellerProfile?.supportEmail ?? '');
  const [supportPhone, setSupportPhone] = useState(sellerProfile?.supportPhone ?? '');

  // Masked payout reference only (never full bank/card numbers)
  const [payoutMethod, setPayoutMethod] = useState<SellerPayoutMethod | ''>(
    sellerProfile?.payoutMethod ?? ''
  );
  const [maskedPayoutRef, setMaskedPayoutRef] = useState(sellerProfile?.maskedPayoutRef ?? '');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!sellerProfile) return;
    setFullName(sellerProfile.fullName ?? user.displayName ?? '');
    setContactNumber(sellerProfile.contactNumber ?? '');
    setCityLocation(sellerProfile.cityLocation ?? '');
    setPublicDisplayName(sellerProfile.publicDisplayName ?? '');
    setBio(sellerProfile.bio ?? '');
    setDispatchNote(sellerProfile.dispatchNote ?? '');
    setResponseTime(sellerProfile.responseTime ?? '');
    setReturnPolicyNote(sellerProfile.returnPolicyNote ?? '');
    setBusinessName(sellerProfile.businessName ?? '');
    setBusinessAddress(sellerProfile.businessAddress ?? '');
    setShopDetails(sellerProfile.shopDetails ?? '');
    setVerificationDocRef(sellerProfile.verificationDocRef ?? '');
    setGstin(sellerProfile.gstin ?? '');
    setStoreHours(sellerProfile.storeHours ?? '');
    setPickupLocation(sellerProfile.pickupLocation ?? '');
    setSupportEmail(sellerProfile.supportEmail ?? '');
    setSupportPhone(sellerProfile.supportPhone ?? '');
    setPayoutMethod(sellerProfile.payoutMethod ?? '');
    setMaskedPayoutRef(sellerProfile.maskedPayoutRef ?? '');
  }, [sellerProfile, user.displayName]);

  useEffect(() => {
    let active = true;
    Promise.all([
      listEnquiriesForUser(user.uid, 'seller'),
      countSellerListingsSummary(user.uid),
    ]).then(([threadRes, countsRes]) => {
      if (!active) return;
      setThreads(threadRes);
      setListingCounts(countsRes);
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(fullName.trim().length >= 2),
      Boolean(contactNumber.trim().length >= 8),
      Boolean(cityLocation.trim().length >= 2),
      Boolean(publicDisplayName.trim().length >= 2),
      Boolean(maskedPayoutRef.trim().length >= 3),
    ];
    if (isBusiness) {
      checks.push(Boolean(businessName.trim().length >= 2));
      checks.push(Boolean(businessAddress.trim().length >= 5));
    }
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [fullName, contactNumber, cityLocation, publicDisplayName, maskedPayoutRef, isBusiness, businessName, businessAddress]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sellerProfile) return;
    setNotice(null);

    if (fullName.trim().length < 2) {
      setNotice({ tone: 'error', text: 'Enter your full name.' });
      return;
    }
    const phoneErr = validateIndianOrGeneralPhone(contactNumber, true);
    if (phoneErr) {
      setNotice({ tone: 'error', text: phoneErr });
      return;
    }
    if (cityLocation.trim().length < 2) {
      setNotice({ tone: 'error', text: 'Enter your city and location.' });
      return;
    }
    if (isBusiness) {
      if (businessName.trim().length < 2) {
        setNotice({ tone: 'error', text: 'Business / shop name is required.' });
        return;
      }
      const gstErr = validateGstin(gstin);
      if (gstErr) {
        setNotice({ tone: 'error', text: gstErr });
        return;
      }
      const supportPhoneErr = validateIndianOrGeneralPhone(supportPhone, false);
      if (supportPhoneErr) {
        setNotice({ tone: 'error', text: `Support phone: ${supportPhoneErr}` });
        return;
      }
    }
    const payoutMethodVal = payoutMethod === 'upi' || payoutMethod === 'bank_transfer' ? payoutMethod : null;
    const payoutErr = validateMaskedPayoutRef(payoutMethodVal, maskedPayoutRef);
    if (payoutErr) {
      setNotice({ tone: 'error', text: payoutErr });
      return;
    }

    setSaving(true);
    try {
      await saveSellerProfileDetails(user.uid, sellerProfile, {
        fullName,
        contactNumber,
        cityLocation,
        publicDisplayName,
        bio,
        dispatchNote,
        responseTime,
        returnPolicyNote,
        businessName,
        businessAddress,
        shopDetails,
        verificationDocRef,
        gstin,
        storeHours,
        pickupLocation,
        supportEmail,
        supportPhone,
        payoutMethod: payoutMethodVal,
        maskedPayoutRef,
      });
      await onProfileRefreshed();
      setNotice({ tone: 'success', text: 'Your seller profile has been updated.' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save seller profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const initials = (publicDisplayName || fullName || 'SL').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title={isBusiness ? 'Business Seller Profile' : 'Individual Seller Profile'}
        description="Manage your public storefront identity, private contact info, masked payout reference, and buyer messages."
      />

      {/* Header Card */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={fullName || 'Seller avatar'}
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
                  {isBusiness
                    ? sellerProfile?.businessName || fullName || 'Business Seller'
                    : publicDisplayName || fullName || 'Individual Seller'}
                </h2>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0C1E28] text-white dark:bg-white/15 dark:text-[#F5B700]">
                  {isBusiness ? 'Business Seller' : 'Individual Seller'}
                </span>
              </div>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] truncate">
                {user.email}
                {isBusiness && sellerProfile?.subscriptionPlan
                  ? ` · Plan: ${sellerProfile.subscriptionPlan.toUpperCase()}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={onOpenSellerWorkspace}>
              {isBusiness ? (
                <Building2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Smartphone className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isBusiness ? 'Seller Console' : 'My Listings'}</span>
            </Button>
            <Button variant="secondary" onClick={onNavigateSell}>
              Sell a Phone
            </Button>
            <Button variant="secondary" onClick={() => void onSignOut()}>
              Sign out
            </Button>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-[#0C1E28]/10 dark:border-white/12">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#456272] dark:text-[#A9C0CD]">Seller profile completion</span>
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

      {/* Read-only Verification Status */}
      {sellerProfile ? (
        <Notice
          tone={
            sellerProfile.approvalStatus === 'approved'
              ? 'success'
              : sellerProfile.approvalStatus === 'rejected'
                ? 'error'
                : 'info'
          }
          title={`Verification status: ${sellerProfile.approvalStatus.replace('_', ' ').toUpperCase()}`}
        >
          <span className="inline-flex items-center gap-1.5">
            {sellerProfile.approvalStatus === 'approved' ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Clock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              Approval status, seller tier, and payout verification are managed by Mobix admins.
              {sellerProfile.adminNote ? ` Admin note: ${sellerProfile.adminNote}` : ''}
            </span>
          </span>
        </Notice>
      ) : (
        <Notice tone="warning" title="Seller profile record not found">
          Your account role is active, but detailed seller metadata is not initialized yet. Contact
          support if you need assistance updating your verification details.
        </Notice>
      )}

      {/* Performance Snapshot */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Total Listings</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
            {listingCounts.total}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Live &amp; Available</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {listingCounts.live}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Pending Review</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#A36900] dark:text-[#F5B700]">
            {listingCounts.pending}
          </p>
        </Card>
      </div>

      {/* Editable Seller Profile Form */}
      {sellerProfile && (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
          {/* Public Storefront */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                  Storefront Details
                </h2>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                Public
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Public Display Name"
                placeholder={isBusiness ? 'e.g. Pune Tech Hub' : 'e.g. Aarav S.'}
                value={publicDisplayName}
                onChange={(e) => setPublicDisplayName(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.fullName}
              />
              <Input
                label="Typical Response Time"
                placeholder="e.g. Within 2 hours"
                value={responseTime}
                onChange={(e) => setResponseTime(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.responseTime}
              />
              <Input
                label="Dispatch Note"
                placeholder="e.g. Ships within 24–48 hrs"
                value={dispatchNote}
                onChange={(e) => setDispatchNote(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.dispatchNote}
              />
              <Input
                label="Return / Warranty Policy Note"
                placeholder="e.g. 7-day checking warranty [TBD]"
                value={returnPolicyNote}
                onChange={(e) => setReturnPolicyNote(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.returnPolicyNote}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="seller-bio" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                About / Seller Bio
              </label>
              <textarea
                id="seller-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.bio}
                placeholder="Share what makes your devices trustworthy (no phone numbers or links in bio)."
                className="rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 py-3 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
              />
            </div>
          </Card>

          {/* Private Identity & Contact */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                  {isBusiness ? 'Owner & Contact Details' : 'Private Contact Details'}
                </h2>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0C1E28]/10 text-[#0C1E28] dark:bg-white/12 dark:text-[#C8DCE6]">
                Private
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={isBusiness ? 'Owner Full Name *' : 'Full Name *'}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.fullName}
              />
              <Input
                label="Verified Email (Google)"
                value={sellerProfile.email}
                disabled
              />
              <Input
                label="Contact Number *"
                placeholder="+91 98765 43210"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.phoneNumber}
              />
              <Input
                label="City & Location *"
                placeholder="e.g. Pune, Maharashtra"
                value={cityLocation}
                onChange={(e) => setCityLocation(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.location}
              />
            </div>
          </Card>

          {/* Business-Only Store Info */}
          {isBusiness && (
            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                    Business &amp; Shop Information
                  </h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#456272] dark:text-[#A9C0CD]">
                  Business Only
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Registered Business / Shop Name *"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.businessName}
                />
                <Input
                  label="GSTIN (optional [TBD])"
                  placeholder="27ABCDE1234F1Z5"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  maxLength={FIRESTORE_MAX_LENGTHS.gstin}
                />
                <Input
                  label="Business Address"
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.businessAddress}
                />
                <Input
                  label="Pickup Location"
                  placeholder="Landmark or courier pickup counter"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.pickupLocation}
                />
                <Input
                  label="Store Hours"
                  placeholder="e.g. Mon–Sat, 10:30 AM – 8:30 PM"
                  value={storeHours}
                  onChange={(e) => setStoreHours(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.storeHours}
                />
                <Input
                  label="Shop Details"
                  placeholder="Brands stocked, service notes..."
                  value={shopDetails}
                  onChange={(e) => setShopDetails(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.shopDetails}
                />
                <Input
                  label="Support Email"
                  placeholder="support@yourshop.in"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.email}
                />
                <Input
                  label="Support Phone"
                  placeholder="+91 98765 43210"
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.phoneNumber}
                />
                <Input
                  label="Verification Document Reference (optional)"
                  placeholder="Reference ID only — never paste raw IDs"
                  value={verificationDocRef}
                  onChange={(e) => setVerificationDocRef(e.target.value)}
                  maxLength={FIRESTORE_MAX_LENGTHS.docRef}
                />
              </div>
            </Card>
          )}

          {/* Masked Payout Preference */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                  Payout Preferences
                </h2>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0C1E28]/10 text-[#0C1E28] dark:bg-white/12 dark:text-[#C8DCE6]">
                Masked · {sellerProfile.payoutStatus === 'verified' ? 'Verified' : 'Unverified'}
              </span>
            </div>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              For your safety, Mobix never stores full bank account numbers, card numbers, CVVs, or
              UPI PINs. Save only a masked reference (for example <span className="font-mono">XXXX-4821</span>) or UPI handle.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="payout-method" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                  Payout Method
                </label>
                <select
                  id="payout-method"
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as SellerPayoutMethod | '')}
                  className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
                >
                  <option value="">Not configured</option>
                  <option value="upi">UPI Handle</option>
                  <option value="bank_transfer">Bank Transfer (masked ref)</option>
                </select>
              </div>
              <Input
                label="Masked Payout Reference"
                placeholder={payoutMethod === 'upi' ? 'shopname@okaxis' : 'HDFC XXXX-4821'}
                value={maskedPayoutRef}
                onChange={(e) => setMaskedPayoutRef(e.target.value)}
                maxLength={FIRESTORE_MAX_LENGTHS.maskedPayoutRef}
              />
            </div>
          </Card>

          {notice && (
            <Notice tone={notice.tone} title={notice.tone === 'success' ? 'Saved' : 'Check details'}>
              {notice.text}
            </Notice>
          )}

          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save seller profile'}
          </Button>
        </form>
      )}

      {/* Buyer Enquiries Received */}
      <section className="space-y-4">
        <SectionHeader
          title="Buyer Enquiries"
          description="Respond directly to buyers asking about your listed smartphones."
        />
        <EnquiryInbox
          threads={threads}
          role="seller"
          emptyTitle="No buyer enquiries yet"
          emptyDescription="When a buyer sends a question about one of your listings, it will appear here."
          onReply={async (thread, text) => {
            const updated = await replyToEnquiry(
              thread,
              'seller',
              publicDisplayName || businessName || fullName || 'Seller',
              text
            );
            setThreads((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }}
        />
      </section>
    </div>
  );
}
