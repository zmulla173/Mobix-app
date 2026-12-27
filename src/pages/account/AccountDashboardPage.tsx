import { ShieldCheck } from 'lucide-react';
import { useFirebase } from '../../components/auth/FirebaseProvider.tsx';
import { Button, Card, Notice, SectionHeader } from '../../components/ui/index.ts';
import { getEffectiveRole } from '../../config/routeAccess.ts';
import type { ExchangeRequest, Order, ReturnRequest, SellRequest } from '../../types/domain.ts';
import type { UserRole } from '../../types/roles.ts';
import { AdminProfilePage } from './AdminProfilePage.tsx';
import { BuyerProfilePage } from './BuyerProfilePage.tsx';
import { SellerProfilePage } from './SellerProfilePage.tsx';

interface AccountDashboardPageProps {
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  wishlistCount: number;
  cartCount: number;
  orders: readonly Order[];
  returns: readonly ReturnRequest[];
  sellRequests: readonly SellRequest[];
  exchanges: readonly ExchangeRequest[];
  maintenanceEnabled: boolean;
  onToggleMaintenance: () => void;
  onModerateSellRequest: (id: string, status: 'approved' | 'rejected', note: string) => void;
  onInspectExchange: (id: string) => void;
  onNavigateBrowse?: () => void;
  onNavigateOrders: () => void;
  onNavigateSell: () => void;
  onNavigateExchange: () => void;
  onOpenBusinessDashboard?: () => void;
  onOpenIndividualDashboard?: () => void;
  onOpenAdminDashboard?: () => void;
  onOpenAuth?: (tab?: 'buyer' | 'seller' | 'admin') => void;
  catalogSource?: 'mock' | 'firestore';
  firestoreBusy?: boolean;
  onSyncFirestoreCatalog?: () => void;
  onSeedFirestoreCatalog?: () => void;
}

/**
 * Role-router for /account:
 * - Guest: directs to the standalone Sign-In / Sign-Up page
 * - Buyer: BuyerProfilePage
 * - Individual / Business Seller: SellerProfilePage
 * - Admin: AdminProfilePage
 */
export function AccountDashboardPage({
  wishlistCount,
  cartCount,
  orders,
  onNavigateBrowse,
  onNavigateOrders,
  onNavigateSell,
  onNavigateExchange,
  onOpenBusinessDashboard,
  onOpenIndividualDashboard,
  onOpenAdminDashboard,
  onOpenAuth,
  catalogSource = 'mock',
  firestoreBusy = false,
  onSyncFirestoreCatalog,
  onSeedFirestoreCatalog,
}: AccountDashboardPageProps) {
  const {
    user,
    authReady,
    isAdmin,
    userRole,
    sellerProfile,
    authError,
    signInWithGoogle,
    signOutUser,
    refreshProfile,
  } = useFirebase();

  const effectiveRole = getEffectiveRole(Boolean(user), userRole, isAdmin);

  if (!user) {
    return (
      <div className="space-y-8">
        <SectionHeader
          as="h1"
          title="Sign In"
          description="Open the dedicated sign-in page for Buyer, Seller, or Admin access."
        />

        <Card className="space-y-5 max-w-2xl">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-[#0C1E28] text-[#F5B700] dark:bg-[#F5B700] dark:text-[#0B1820] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                Access your Mobix profile
              </h2>
              <p className="text-sm text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                Sign in with Google or Email &amp; Password to keep your Buyer, Seller, or Admin
                profile strictly separated and securely synced.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              disabled={!authReady}
              onClick={() => (onOpenAuth ? onOpenAuth('buyer') : void signInWithGoogle())}
            >
              {authReady ? 'Open Sign-In page' : 'Loading…'}
            </Button>
            {onOpenAuth && (
              <Button variant="secondary" disabled={!authReady} onClick={() => onOpenAuth('seller')}>
                Apply as Seller
              </Button>
            )}
          </div>

          {authError && (
            <Notice tone="error" title="Sign-In notice">
              {authError}
            </Notice>
          )}
        </Card>
      </div>
    );
  }

  if (effectiveRole === 'admin') {
    return (
      <AdminProfilePage
        user={user}
        catalogSource={catalogSource}
        firestoreBusy={firestoreBusy}
        onSyncFirestoreCatalog={onSyncFirestoreCatalog}
        onSeedFirestoreCatalog={onSeedFirestoreCatalog}
        onSignOut={signOutUser}
        onOpenAdminDashboard={onOpenAdminDashboard}
        onOpenBusinessDashboard={onOpenBusinessDashboard}
        onOpenIndividualDashboard={onOpenIndividualDashboard}
        onOpenSell={onNavigateSell}
      />
    );
  }

  if (effectiveRole === 'business_seller' || effectiveRole === 'individual_seller') {
    return (
      <SellerProfilePage
        user={user}
        sellerProfile={sellerProfile}
        onSignOut={signOutUser}
        onProfileRefreshed={refreshProfile}
        onOpenSellerWorkspace={() => {
          if (effectiveRole === 'business_seller') {
            onOpenBusinessDashboard?.();
          } else {
            onOpenIndividualDashboard?.();
          }
        }}
        onNavigateSell={onNavigateSell}
      />
    );
  }

  return (
    <BuyerProfilePage
      user={user}
      sellerProfile={sellerProfile}
      wishlistCount={wishlistCount}
      cartCount={cartCount}
      orders={orders}
      catalogSource={catalogSource}
      firestoreBusy={firestoreBusy}
      onSyncFirestoreCatalog={onSyncFirestoreCatalog}
      onSignIn={async () => {
        await signInWithGoogle();
      }}
      onSignOut={signOutUser}
      onProfileRefreshed={refreshProfile}
      onNavigateBrowse={onNavigateBrowse}
      onNavigateOrders={onNavigateOrders}
      onNavigateExchange={onNavigateExchange}
    />
  );
}
