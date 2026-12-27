import { Building2, CheckCircle2, Clock, ShoppingBag, User } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Input, Notice } from '../../components/ui/index.ts';
import { submitSellerApplication } from '../../services/marketplaceService.ts';
import type { SellerAccountKind, SellerProfileRecord } from '../../types/domain.ts';

interface RoleRegistrationCardProps {
  userId: string | null;
  userEmail: string;
  userDisplayName: string;
  existingProfile: SellerProfileRecord | null;
  onSignIn: () => Promise<void>;
  onSubmitted: () => Promise<void>;
}

type AccountChoice = 'customer' | SellerAccountKind;

/**
 * Role selection & secure account-upgrade request form.
 * - Customer: immediate access, no seller approval needed.
 * - Individual Seller: full name, contact number, email, city/location.
 * - Professional Seller / Business: business name, owner name, phone, email, address, shop details, verification doc reference.
 * All seller upgrades persist as approvalStatus = 'pending' in Firestore for Admin review.
 */
export function RoleRegistrationCard({
  userId,
  userEmail,
  userDisplayName,
  existingProfile,
  onSignIn,
  onSubmitted,
}: RoleRegistrationCardProps) {
  const [choice, setChoice] = useState<AccountChoice>(existingProfile?.sellerType ?? 'customer');
  const [fullName, setFullName] = useState(existingProfile?.fullName ?? userDisplayName);
  const [contactNumber, setContactNumber] = useState(existingProfile?.contactNumber ?? '');
  const [cityLocation, setCityLocation] = useState(existingProfile?.cityLocation ?? '');
  const [businessName, setBusinessName] = useState(existingProfile?.businessName ?? '');
  const [businessAddress, setBusinessAddress] = useState(existingProfile?.businessAddress ?? '');
  const [shopDetails, setShopDetails] = useState(existingProfile?.shopDetails ?? '');
  const [verificationDocRef, setVerificationDocRef] = useState(existingProfile?.verificationDocRef ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!userId) {
      setError('Sign in with Google first to link your account.');
      return;
    }
    if (choice === 'customer') {
      setSuccess('Your account is ready as a Customer. You can browse, wishlist, compare, and place orders.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[+\d\s-]{8,20}$/.test(contactNumber.trim())) {
      setError('Enter a valid contact number.');
      return;
    }
    if (cityLocation.trim().length < 2) {
      setError('Enter your city and location.');
      return;
    }
    if (choice === 'business_seller') {
      if (businessName.trim().length < 2) {
        setError('Enter your registered business or shop name.');
        return;
      }
      if (businessAddress.trim().length < 5) {
        setError('Enter your complete business address.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await submitSellerApplication({
        userId,
        sellerType: choice,
        fullName: fullName.trim(),
        contactNumber: contactNumber.trim(),
        email: userEmail,
        cityLocation: cityLocation.trim(),
        businessName: choice === 'business_seller' ? businessName.trim() : undefined,
        businessAddress: choice === 'business_seller' ? businessAddress.trim() : undefined,
        shopDetails: choice === 'business_seller' ? shopDetails.trim() : undefined,
        verificationDocRef: choice === 'business_seller' ? verificationDocRef.trim() : undefined,
      });
      await onSubmitted();
      setSuccess(
        choice === 'business_seller'
          ? 'Business Seller application submitted for Admin approval.'
          : 'Individual Seller application submitted for Admin approval.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit seller application.');
    } finally {
      setSubmitting(false);
    }
  };

  const options: ReadonlyArray<{
    id: AccountChoice;
    title: string;
    subtitle: string;
    Icon: typeof User;
  }> = [
    {
      id: 'customer',
      title: 'Customer',
      subtitle: 'Discover, compare, buy & track phones.',
      Icon: ShoppingBag,
    },
    {
      id: 'business_seller',
      title: 'Professional Seller',
      subtitle: 'Mobile shops, retailers & wholesalers.',
      Icon: Building2,
    },
    {
      id: 'individual_seller',
      title: 'Individual Seller',
      subtitle: 'Sell your personal smartphone simply.',
      Icon: User,
    },
  ];

  return (
    <Card className="space-y-5">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
          Account Type &amp; Seller Upgrade
        </h2>
        <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
          Verified roles are granted only after Admin approval — users cannot self-elevate permissions.
        </p>
      </div>

      {existingProfile && (
        <Notice
          tone={
            existingProfile.approvalStatus === 'approved'
              ? 'success'
              : existingProfile.approvalStatus === 'rejected'
                ? 'error'
                : 'info'
          }
          title={`Seller application: ${existingProfile.approvalStatus.toUpperCase()}`}
        >
          <span className="inline-flex items-center gap-1.5">
            {existingProfile.approvalStatus === 'approved' ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Clock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {existingProfile.sellerType === 'business_seller'
                ? `Business Seller (${existingProfile.businessName || existingProfile.fullName})`
                : `Individual Seller (${existingProfile.fullName})`}
              {existingProfile.adminNote ? ` · Note: ${existingProfile.adminNote}` : ''}
            </span>
          </span>
        </Notice>
      )}

      {!userId ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#0C1E28]/14 dark:border-white/14 bg-white/60 dark:bg-[#08151E]/50 p-4">
          <p className="text-sm text-[#314E5E] dark:text-[#C8DCE6]">
            Sign in with Google to register or apply to upgrade your account to a Seller.
          </p>
          <Button variant="primary" onClick={() => void onSignIn()}>
            Sign in with Google
          </Button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {options.map(({ id, title, subtitle, Icon }) => {
              const active = choice === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setChoice(id);
                    setError(null);
                    setSuccess(null);
                  }}
                  className={`text-left rounded-xl border p-4 space-y-1.5 cursor-pointer transition-colors duration-150 ${
                    active
                      ? 'bg-[#0C1E28] border-[#0C1E28] text-white dark:bg-[#F5B700] dark:border-[#F5B700] dark:text-[#0B1820]'
                      : 'bg-white/60 dark:bg-[#08151E]/50 border-[#0C1E28]/14 dark:border-white/14 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#B47A00]/60 dark:hover:border-[#F5B700]/60'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${active ? 'text-[#F5B700] dark:text-[#0B1820]' : 'text-[#A36900] dark:text-[#F5B700]'}`}
                    aria-hidden="true"
                  />
                  <p className={`text-sm font-bold ${active ? 'text-white dark:text-[#0B1820]' : 'text-[#0C1E28] dark:text-[#F4F8FB]'}`}>{title}</p>
                  <p className={`text-xs ${active ? 'text-[#CBE4F2] dark:text-[#1E293B]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>{subtitle}</p>
                </button>
              );
            })}
          </div>

          {choice !== 'customer' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={choice === 'business_seller' ? 'Owner Name *' : 'Full Name *'}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Input
                label="Contact Number *"
                placeholder="+91 98765 43210"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
              />
              <Input
                label="Email (verified via Google)"
                value={userEmail}
                disabled
              />
              <Input
                label="City & Location *"
                placeholder="e.g. Pune, Maharashtra"
                value={cityLocation}
                onChange={(e) => setCityLocation(e.target.value)}
              />
              {choice === 'business_seller' && (
                <>
                  <Input
                    label="Business / Shop Name *"
                    placeholder="Registered store name"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                  <Input
                    label="Business Address *"
                    placeholder="Full street address & PIN"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                  />
                  <Input
                    label="Shop Details"
                    placeholder="Categories stocked, hours, warranty notes..."
                    value={shopDetails}
                    onChange={(e) => setShopDetails(e.target.value)}
                  />
                  <Input
                    label="Verification Document Reference (optional)"
                    placeholder="GST/Shop license ref [TBD] — do not paste IDs publicly"
                    value={verificationDocRef}
                    onChange={(e) => setVerificationDocRef(e.target.value)}
                  />
                </>
              )}
            </div>
          )}

          {error && <Notice tone="error" title="Check your details">{error}</Notice>}
          {success && <Notice tone="success" title="Saved">{success}</Notice>}

          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting
              ? 'Submitting...'
              : choice === 'customer'
                ? 'Continue as Customer'
                : existingProfile?.approvalStatus === 'pending'
                  ? 'Update pending application'
                  : choice === 'business_seller'
                    ? 'Submit Business Seller application'
                    : 'Submit Individual Seller application'}
          </Button>
        </form>
      )}
    </Card>
  );
}
