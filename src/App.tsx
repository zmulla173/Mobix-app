/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrowRight, GitCompareArrows, X } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { OpeningIntro } from './components/brand/OpeningIntro.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { QuickViewDrawer } from './components/phones/QuickViewDrawer.tsx';
import { Notice } from './components/ui/index.ts';
import { OPENING_INTRO_SESSION_KEY, shouldShowOpeningIntro } from './config/a11y.ts';
import type { RouteId } from './config/navigation.ts';
import {
  canAccessRoute,
  getDefaultRouteForRole,
  getEffectiveRole,
} from './config/routeAccess.ts';
import { SEO_DEFAULTS } from './config/seo.ts';
import { DEMO_CATALOG_SEED, demoItemToPhoneListing } from './data/demoCatalogSeed.ts';
import { useMarketplaceState } from './hooks/useMarketplaceState.ts';
import type { AuthRoleTab } from './pages/auth/AuthPage.tsx';
import { HomePage } from './pages/public/HomePage.tsx';
import { useFirebase } from './components/auth/FirebaseProvider.tsx';

const DesignSystemPreview = lazy(() =>
  import('./components/foundation/DesignSystemPreview.tsx').then((m) => ({
    default: m.DesignSystemPreview,
  }))
);
const AccountDashboardPage = lazy(() =>
  import('./pages/account/AccountDashboardPage.tsx').then((m) => ({
    default: m.AccountDashboardPage,
  }))
);
const AuthPage = lazy(() =>
  import('./pages/auth/AuthPage.tsx').then((m) => ({ default: m.AuthPage }))
);
const CartCheckoutPage = lazy(() =>
  import('./pages/buyer/CartCheckoutPage.tsx').then((m) => ({ default: m.CartCheckoutPage }))
);
const OrdersPage = lazy(() =>
  import('./pages/buyer/OrdersPage.tsx').then((m) => ({ default: m.OrdersPage }))
);
const AdminDashboard = lazy(() =>
  import('./pages/dashboards/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard }))
);
const BusinessSellerDashboard = lazy(() =>
  import('./pages/dashboards/BusinessSellerDashboard.tsx').then((m) => ({
    default: m.BusinessSellerDashboard,
  }))
);
const DemoSellerDashboard = lazy(() =>
  import('./pages/dashboards/DemoSellerDashboard.tsx').then((m) => ({
    default: m.DemoSellerDashboard,
  }))
);
const IndividualSellerDashboard = lazy(() =>
  import('./pages/dashboards/IndividualSellerDashboard.tsx').then((m) => ({
    default: m.IndividualSellerDashboard,
  }))
);
const BrowsePage = lazy(() =>
  import('./pages/public/BrowsePage.tsx').then((m) => ({ default: m.BrowsePage }))
);
const ComparePage = lazy(() =>
  import('./pages/public/ComparePage.tsx').then((m) => ({ default: m.ComparePage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/public/ProductDetailPage.tsx').then((m) => ({ default: m.ProductDetailPage }))
);
const SupportOverviewPage = lazy(() =>
  import('./pages/public/SupportOverviewPage.tsx').then((m) => ({
    default: m.SupportOverviewPage,
  }))
);
const WishlistPage = lazy(() =>
  import('./pages/public/WishlistPage.tsx').then((m) => ({ default: m.WishlistPage }))
);
const ExchangePage = lazy(() =>
  import('./pages/seller/ExchangePage.tsx').then((m) => ({ default: m.ExchangePage }))
);
const SellPhonePage = lazy(() =>
  import('./pages/seller/SellPhonePage.tsx').then((m) => ({ default: m.SellPhonePage }))
);
import {
  firestorePhoneRepository,
  syncCartItemToFirestore,
  syncWishlistItemToFirestore,
} from './services/firestorePhoneRepository.ts';
import {
  fetchDemoListings,
  fetchDemoStatus,
} from './services/demoSellerService.ts';
import {
  importDemoListingsBatch,
  listDemoListings,
  loadPlatformSettings,
} from './services/marketplaceService.ts';
import type {
  ExchangeRequest,
  Order,
  PhoneListing,
  PlatformSettings,
  ReturnRequest,
  SellRequest,
} from './types/domain.ts';
import { UserRole } from './types/roles.ts';

function readInitialIntroState(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    return shouldShowOpeningIntro(null, prefersReduced);
  } catch {
    return true;
  }
}

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[420px] w-full rounded-3xl mobix-panel-specular p-8 flex flex-col items-center justify-center gap-3 text-sm text-[#456272] dark:text-[#A9C0CD]"
    >
      <span
        aria-hidden="true"
        className="h-6 w-6 rounded-full border-2 border-[#0C1E28]/15 dark:border-white/20 border-t-[#F5B700] animate-spin motion-reduce:animate-none"
      />
      <span>Loading view...</span>
    </div>
  );
}

export default function App() {
  const [introVisible, setIntroVisible] = useState<boolean>(readInitialIntroState);
  const [heroMediaReady, setHeroMediaReady] = useState(false);
  const [activeRoute, setActiveRoute] = useState<RouteId>('home');
  const [authTab, setAuthTab] = useState<AuthRoleTab>('buyer');
  const [authReturnRoute, setAuthReturnRoute] = useState<RouteId | null>(null);
  const [realCatalogPhones, setRealCatalogPhones] = useState<PhoneListing[]>([]);
  const [demoCatalogPhones, setDemoCatalogPhones] = useState<PhoneListing[]>(() =>
    DEMO_CATALOG_SEED.map(demoItemToPhoneListing)
  );
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    demoModeEnabled: true,
    maintenanceEnabled: false,
    updatedBy: null,
    updatedAt: '',
  });
  const [selectedPhone, setSelectedPhone] = useState<PhoneListing | null>(null);
  const [quickViewPhone, setQuickViewPhone] = useState<PhoneListing | null>(null);
  const [browseQuery, setBrowseQuery] = useState('');
  const [browseBrand, setBrowseBrand] = useState('');
  const [browseListingType, setBrowseListingType] = useState<PhoneListing['listingType'] | undefined>(undefined);
  const [browseMaxPriceInr, setBrowseMaxPriceInr] = useState<number | undefined>(undefined);

  // Workflow preview state for cart/orders/returns/exchanges until live payment gateway connects
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.BUYER);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [sellRequests, setSellRequests] = useState<SellRequest[]>([]);
  const [exchanges, setExchanges] = useState<ExchangeRequest[]>([]);
  const { user, authReady, isAdmin, userRole, sellerProfile, refreshProfile } = useFirebase();
  const effectiveRole = useMemo(
    () => getEffectiveRole(Boolean(user), userRole, isAdmin),
    [user, userRole, isAdmin]
  );
  const canShop = effectiveRole === 'guest' || effectiveRole === 'buyer';
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [catalogSource, setCatalogSource] = useState<'mock' | 'firestore'>('mock');
  const [firestoreBusy, setFirestoreBusy] = useState(false);

  const {
    wishlistIds,
    compareIds,
    recentlyViewedIds,
    cartPreviewIds,
    feedback,
    showFeedback,
    clearFeedback,
    toggleWishlist,
    toggleCompare,
    recordView,
    addToCartPreview,
  } = useMarketplaceState();

  const [removedCartIds, setRemovedCartIds] = useState<string[]>([]);

  const mergeDemoListings = useCallback(
    (
      serverItems: PhoneListing[],
      firestoreItems: PhoneListing[]
    ): PhoneListing[] => {
      const byId = new Map<string, PhoneListing>();
      for (const item of firestoreItems) byId.set(item.id, item);
      for (const item of serverItems) byId.set(item.id, item);
      if (byId.size === 0) {
        return DEMO_CATALOG_SEED.map(demoItemToPhoneListing);
      }
      return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    []
  );

  const reloadDemoCatalog = useCallback(async () => {
    const [statusRes, serverRes, firestoreRes] = await Promise.allSettled([
      fetchDemoStatus(),
      fetchDemoListings(),
      listDemoListings(false),
    ]);
    if (statusRes.status === 'fulfilled') {
      setPlatformSettings((prev) => ({
        ...prev,
        demoModeEnabled: statusRes.value.demoModeEnabled,
      }));
    }
    const serverPhones =
      serverRes.status === 'fulfilled'
        ? serverRes.value.items.map(demoItemToPhoneListing)
        : [];
    const firestorePhones =
      firestoreRes.status === 'fulfilled'
        ? firestoreRes.value.map(demoItemToPhoneListing)
        : [];
    setDemoCatalogPhones(mergeDemoListings(serverPhones, firestorePhones));
  }, [mergeDemoListings]);

  const phones = useMemo<PhoneListing[]>(() => {
    if (!platformSettings.demoModeEnabled) return realCatalogPhones;
    return [...realCatalogPhones, ...demoCatalogPhones];
  }, [platformSettings.demoModeEnabled, realCatalogPhones, demoCatalogPhones]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [statusRes, settingsRes, realRes, serverDemoRes, demoRes] = await Promise.allSettled([
        fetchDemoStatus(),
        loadPlatformSettings(),
        firestorePhoneRepository.list({ page: 1, pageSize: 24 }),
        fetchDemoListings(),
        listDemoListings(false),
      ]);

      if (!active) return;

      const serverDemoMode =
        statusRes.status === 'fulfilled' ? statusRes.value.demoModeEnabled : undefined;
      if (settingsRes.status === 'fulfilled') {
        setPlatformSettings({
          ...settingsRes.value,
          demoModeEnabled: serverDemoMode ?? settingsRes.value.demoModeEnabled,
        });
        setMaintenanceEnabled(settingsRes.value.maintenanceEnabled);
      } else if (serverDemoMode !== undefined) {
        setPlatformSettings((prev) => ({ ...prev, demoModeEnabled: serverDemoMode }));
      }

      if (realRes.status === 'fulfilled' && realRes.value.items.length > 0) {
        setRealCatalogPhones(realRes.value.items);
        setCatalogSource('firestore');
      } else {
        setRealCatalogPhones([]);
        setCatalogSource('mock');
      }

      const serverPhones =
        serverDemoRes.status === 'fulfilled'
          ? serverDemoRes.value.items.map(demoItemToPhoneListing)
          : [];
      const firestorePhones =
        demoRes.status === 'fulfilled'
          ? demoRes.value.map(demoItemToPhoneListing)
          : [];
      setDemoCatalogPhones(mergeDemoListings(serverPhones, firestorePhones));
    };
    if (authReady) {
      void load();
    }
    return () => {
      active = false;
    };
  }, [authReady, mergeDemoListings]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(clearFeedback, 3500);
    return () => window.clearTimeout(timer);
  }, [feedback, clearFeedback]);

  useEffect(() => {
    if (typeof window === 'undefined' || selectedPhone) return;
    const routeTitles: Readonly<Record<RouteId, string>> = {
      home: SEO_DEFAULTS.title,
      browse: 'Browse Phones – New, Used & Refurbished | Mobix',
      compare: 'Compare Smartphones Side by Side | Mobix',
      wishlist: 'Saved Wishlist | Mobix',
      cart: 'Cart & Checkout | Mobix',
      orders: 'Orders & Tracking | Mobix',
      sell: 'Sell a Phone | Mobix',
      'demo-seller': 'Start Selling (Demo Mode) | Mobix',
      exchange: 'Exchange Your Phone | Mobix',
      account: 'Profile & Role Dashboards | Mobix',
      auth: 'Sign In & Create Account | Mobix',
      'business-dashboard': 'Business Seller Dashboard | Mobix',
      'individual-dashboard': 'Individual Seller Dashboard | Mobix',
      'admin-dashboard': 'Admin Control Center | Mobix',
      support: 'Help & Policies | Mobix',
      'design-system': 'Design System | Mobix',
    };
    document.title = routeTitles[activeRoute] ?? SEO_DEFAULTS.title;

    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;
  }, [activeRoute, selectedPhone]);

  const handleIntroComplete = useCallback(() => {
    setIntroVisible(false);
  }, []);

  const handleReplayIntro = useCallback(() => {
    try {
      window.sessionStorage.removeItem(OPENING_INTRO_SESSION_KEY);
    } catch {
      // Ignore storage errors in restricted environments.
    }
    setIntroVisible(true);
  }, []);

  const openAuthPage = useCallback(
    (tab: AuthRoleTab = 'buyer', returnTo: RouteId | null = null) => {
      setAuthTab(tab);
      setAuthReturnRoute(returnTo && returnTo !== 'auth' ? returnTo : null);
      setSelectedPhone(null);
      setActiveRoute('auth');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const handleNavigate = useCallback(
    (route: RouteId) => {
      if (route === 'auth' || (route === 'account' && !user)) {
        openAuthPage('buyer', activeRoute === 'auth' ? null : activeRoute);
        return;
      }
      if (!canAccessRoute(effectiveRole, route)) {
        const fallback = getDefaultRouteForRole(effectiveRole);
        setSelectedPhone(null);
        setActiveRoute(fallback);
        showFeedback('That section is not available for your current account role.');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      setSelectedPhone(null);
      setActiveRoute(route);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [activeRoute, effectiveRole, openAuthPage, showFeedback, user]
  );

  useEffect(() => {
    if (!authReady) return;
    if (!canAccessRoute(effectiveRole, activeRoute)) {
      setSelectedPhone(null);
      setActiveRoute(getDefaultRouteForRole(effectiveRole));
    }
  }, [authReady, effectiveRole, activeRoute]);

  const handleOpenDetails = useCallback(
    (phone: PhoneListing) => {
      recordView(phone.id);
      setSelectedPhone(phone);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [recordView]
  );

  const handleSearchSubmit = useCallback(
    (query: string) => {
      if (!canShop) {
        showFeedback('Phone browsing is available to Buyer accounts.');
        return;
      }
      setBrowseQuery(query);
      setBrowseBrand('');
      setSelectedPhone(null);
      setActiveRoute('browse');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [canShop, showFeedback]
  );

  const handleSelectBrand = useCallback(
    (brand: string) => {
      if (!canShop) {
        showFeedback('Phone browsing is available to Buyer accounts.');
        return;
      }
      setBrowseBrand(brand);
      setBrowseQuery('');
      setBrowseListingType(undefined);
      setBrowseMaxPriceInr(undefined);
      setSelectedPhone(null);
      setActiveRoute('browse');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [canShop, showFeedback]
  );

  const handleQuickFilter = useCallback(
    (opts: { listingType?: PhoneListing['listingType']; maxPriceInr?: number; brand?: string }) => {
      if (!canShop) {
        showFeedback('Phone browsing is available to Buyer accounts.');
        return;
      }
      setBrowseQuery('');
      setBrowseBrand(opts.brand ?? '');
      setBrowseListingType(opts.listingType);
      setBrowseMaxPriceInr(opts.maxPriceInr);
      setSelectedPhone(null);
      setActiveRoute('browse');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [canShop, showFeedback]
  );

  const handleAddToCart = useCallback(
    (phone: PhoneListing) => {
      setRemovedCartIds((prev) => prev.filter((id) => id !== phone.id));
      addToCartPreview(phone.id, phone.model);
      if (user?.emailVerified && catalogSource === 'firestore') {
        void syncCartItemToFirestore(user.uid, phone.id, 1).catch(() => {});
      }
    },
    [addToCartPreview, user, catalogSource]
  );

  const handleRemoveFromCart = useCallback(
    (phoneId: string) => {
      setRemovedCartIds((prev) => (prev.includes(phoneId) ? prev : [...prev, phoneId]));
      showFeedback('Removed item from cart preview.');
      if (user?.emailVerified && catalogSource === 'firestore') {
        void syncCartItemToFirestore(user.uid, phoneId, 0).catch(() => {});
      }
    },
    [showFeedback, user, catalogSource]
  );

  const handleToggleWishlistSynced = useCallback(
    (phone: PhoneListing) => {
      const willSave = !wishlistIds.includes(phone.id);
      toggleWishlist(phone.id, phone.model);
      if (user?.emailVerified && catalogSource === 'firestore') {
        void syncWishlistItemToFirestore(user.uid, phone.id, willSave).catch(() => {});
      }
    },
    [wishlistIds, toggleWishlist, user, catalogSource]
  );

  const handleSyncCatalogFromFirestore = useCallback(async () => {
    setFirestoreBusy(true);
    try {
      const [settingsRes, remote, demos] = await Promise.all([
        loadPlatformSettings(),
        firestorePhoneRepository.list({ page: 1, pageSize: 24 }),
        listDemoListings(false),
      ]);
      setPlatformSettings(settingsRes);
      setMaintenanceEnabled(settingsRes.maintenanceEnabled);
      setRealCatalogPhones(remote.items);
      setCatalogSource(remote.items.length > 0 ? 'firestore' : 'mock');
      setDemoCatalogPhones(
        demos.length > 0
          ? demos.map(demoItemToPhoneListing)
          : DEMO_CATALOG_SEED.map(demoItemToPhoneListing)
      );
      showFeedback(
        `Synced ${remote.items.length} real listing(s) and ${demos.length} Firestore DEMO listing(s).`
      );
    } catch (error) {
      showFeedback(
        error instanceof Error ? error.message : 'Unable to sync catalog from Firestore.'
      );
    } finally {
      setFirestoreBusy(false);
    }
  }, [showFeedback]);

  const handleSeedSampleCatalog = useCallback(async () => {
    setFirestoreBusy(true);
    try {
      if (!isAdmin) {
        showFeedback('Admin access is required to import DEMO listings into Firestore.');
        return;
      }
      await importDemoListingsBatch(DEMO_CATALOG_SEED);
      await reloadDemoCatalog();
      showFeedback(
        `Imported ${DEMO_CATALOG_SEED.length} separated DEMO smartphone listings into Firestore.`
      );
    } catch (error) {
      showFeedback(
        error instanceof Error ? error.message : 'Unable to import DEMO catalog.'
      );
    } finally {
      setFirestoreBusy(false);
    }
  }, [isAdmin, reloadDemoCatalog, showFeedback]);

  const handlePlaceMockOrder = useCallback(
    (order: Order) => {
      setOrders((prev) => [order, ...prev]);
      setRemovedCartIds((prev) => [
        ...new Set([...prev, ...order.items.map((item) => item.phoneId)]),
      ]);
      showFeedback(`Created preview order ${order.orderNumber}.`);
    },
    [showFeedback]
  );

  const handleSubmitReturn = useCallback(
    (orderId: string, reason: string) => {
      const req: ReturnRequest = {
        id: `ret_${Date.now()}`,
        orderId,
        userId: 'demo_buyer',
        reason,
        status: 'requested',
        requestedAt: new Date().toISOString(),
        resolvedAt: null,
        resolutionNote: null,
      };
      setReturns((prev) => [req, ...prev]);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'return_requested' } : o))
      );
      showFeedback('Return request recorded in preview state.');
    },
    [showFeedback]
  );

  const handleSubmitSellRequest = useCallback(
    (req: SellRequest) => {
      setSellRequests((prev) => [req, ...prev]);
      showFeedback(`Sell request submitted for ${req.brand} ${req.model}.`);
    },
    [showFeedback]
  );

  const handleModerateSellRequest = useCallback(
    (id: string, status: 'approved' | 'rejected', note: string) => {
      setSellRequests((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status, moderatorNote: note } : item
        )
      );
      showFeedback(`Sell request marked ${status}.`);
    },
    [showFeedback]
  );

  const handleSubmitExchange = useCallback(
    (req: ExchangeRequest) => {
      setExchanges((prev) => [req, ...prev]);
      showFeedback('Exchange request created (estimate [TBD]).');
    },
    [showFeedback]
  );

  const handleInspectExchange = useCallback(
    (id: string) => {
      setExchanges((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: 'inspected' } : item))
      );
      showFeedback('Exchange marked inspected in preview state.');
    },
    [showFeedback]
  );

  const wishlistedPhones = useMemo(
    () => phones.filter((phone) => wishlistIds.includes(phone.id)),
    [phones, wishlistIds]
  );

  const comparedPhones = useMemo(
    () => phones.filter((phone) => compareIds.includes(phone.id)),
    [phones, compareIds]
  );

  const cartPhones = useMemo(
    () =>
      phones.filter(
        (phone) => cartPreviewIds.includes(phone.id) && !removedCartIds.includes(phone.id)
      ),
    [phones, cartPreviewIds, removedCartIds]
  );

  const recentlyViewedPhones = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => phones.find((phone) => phone.id === id))
        .filter((phone): phone is PhoneListing => Boolean(phone)),
    [phones, recentlyViewedIds]
  );

  const renderMainContent = () => {
    if (selectedPhone) {
      return (
        <ProductDetailPage
          phone={selectedPhone}
          isWishlisted={wishlistIds.includes(selectedPhone.id)}
          isCompared={compareIds.includes(selectedPhone.id)}
          onBack={() => setSelectedPhone(null)}
          onToggleWishlist={handleToggleWishlistSynced}
          onToggleCompare={(p) => toggleCompare(p.id, p.model)}
          onAddToCart={handleAddToCart}
          onNotify={showFeedback}
        />
      );
    }

    switch (activeRoute) {
      case 'home':
        return (
          <HomePage
            phones={phones}
            recentlyViewed={recentlyViewedPhones}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            cartCount={cartPhones.length}
            catalogSource={catalogSource}
            onSearchSubmit={handleSearchSubmit}
            onSelectBrand={handleSelectBrand}
            onQuickFilter={handleQuickFilter}
            onOpenBrowse={() => {
              setBrowseBrand('');
              setBrowseQuery('');
              setBrowseListingType(undefined);
              setBrowseMaxPriceInr(undefined);
              handleNavigate('browse');
            }}
            onOpenSell={() => handleNavigate('sell')}
            onOpenDemoSeller={() => handleNavigate('demo-seller')}
            onOpenExchange={() => handleNavigate('exchange')}
            onOpenCompare={() => handleNavigate('compare')}
            onOpenDetails={handleOpenDetails}
            onQuickView={setQuickViewPhone}
            onToggleWishlist={handleToggleWishlistSynced}
            onToggleCompare={(p) => toggleCompare(p.id, p.model)}
            onAddToCart={handleAddToCart}
            onHeroMediaReady={() => setHeroMediaReady(true)}
            effectiveRole={effectiveRole}
            onOpenRoleWorkspace={() => handleNavigate(getDefaultRouteForRole(effectiveRole))}
          />
        );
      case 'browse':
        return (
          <BrowsePage
            phones={phones}
            initialQuery={browseQuery}
            initialBrand={browseBrand}
            initialListingType={browseListingType}
            initialMaxPriceInr={browseMaxPriceInr}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            onOpenDetails={handleOpenDetails}
            onQuickView={setQuickViewPhone}
            onToggleWishlist={handleToggleWishlistSynced}
            onToggleCompare={(p) => toggleCompare(p.id, p.model)}
            onAddToCart={handleAddToCart}
          />
        );
      case 'compare':
        return (
          <ComparePage
            phones={comparedPhones}
            onRemove={(p) => toggleCompare(p.id, p.model)}
            onOpenDetails={handleOpenDetails}
            onOpenBrowse={() => handleNavigate('browse')}
          />
        );
      case 'wishlist':
        return (
          <WishlistPage
            phones={wishlistedPhones}
            compareIds={compareIds}
            onOpenDetails={handleOpenDetails}
            onQuickView={setQuickViewPhone}
            onToggleWishlist={handleToggleWishlistSynced}
            onToggleCompare={(p) => toggleCompare(p.id, p.model)}
            onOpenBrowse={() => handleNavigate('browse')}
            onAddToCart={handleAddToCart}
          />
        );
      case 'cart':
        return (
          <CartCheckoutPage
            cartPhones={cartPhones}
            onRemoveFromCart={handleRemoveFromCart}
            onOpenBrowse={() => handleNavigate('browse')}
            onPlaceMockOrder={handlePlaceMockOrder}
            onOpenOrders={() => handleNavigate('orders')}
          />
        );
      case 'orders':
        return (
          <OrdersPage
            orders={orders}
            returns={returns}
            onSubmitReturn={handleSubmitReturn}
            onOpenBrowse={() => handleNavigate('browse')}
          />
        );
      case 'demo-seller':
        return (
          <DemoSellerDashboard
            demoModeEnabled={platformSettings.demoModeEnabled}
            onCatalogChanged={reloadDemoCatalog}
            onOpenListingDetails={handleOpenDetails}
            onGoToAccount={() => handleNavigate('account')}
            onNotify={showFeedback}
          />
        );
      case 'sell':
        return (
          <SellPhonePage
            sellRequests={sellRequests}
            onSubmitSellRequest={handleSubmitSellRequest}
          />
        );
      case 'exchange':
        return (
          <ExchangePage
            phones={phones}
            exchanges={exchanges}
            onSubmitExchange={handleSubmitExchange}
          />
        );
      case 'account':
        return (
          <AccountDashboardPage
            activeRole={activeRole}
            onChangeRole={setActiveRole}
            wishlistCount={wishlistIds.length}
            cartCount={cartPhones.length}
            orders={orders}
            returns={returns}
            sellRequests={sellRequests}
            exchanges={exchanges}
            maintenanceEnabled={maintenanceEnabled}
            onToggleMaintenance={() => setMaintenanceEnabled((prev) => !prev)}
            onModerateSellRequest={handleModerateSellRequest}
            onInspectExchange={handleInspectExchange}
            onNavigateBrowse={() => handleNavigate('browse')}
            onNavigateOrders={() => handleNavigate('orders')}
            onNavigateSell={() => handleNavigate('sell')}
            onNavigateExchange={() => handleNavigate('exchange')}
            onOpenBusinessDashboard={() => handleNavigate('business-dashboard')}
            onOpenIndividualDashboard={() => handleNavigate('individual-dashboard')}
            onOpenAdminDashboard={() => handleNavigate('admin-dashboard')}
            onOpenAuth={(tab) => openAuthPage(tab ?? 'buyer', 'account')}
            catalogSource={catalogSource}
            firestoreBusy={firestoreBusy}
            onSyncFirestoreCatalog={handleSyncCatalogFromFirestore}
            onSeedFirestoreCatalog={handleSeedSampleCatalog}
          />
        );
      case 'auth':
        return null;
      case 'business-dashboard':
        if (!user || (!isAdmin && userRole !== UserRole.BUSINESS_SELLER)) {
          return (
            <div className="space-y-4">
              <Notice tone="warning" title="Business Seller access required">
                This dashboard is restricted to approved Professional / Business Seller accounts
                and admins. Sign in with Google and submit a Business Seller upgrade request in
                Profile &amp; Role Dashboards.
              </Notice>
              <button
                type="button"
                onClick={() => handleNavigate('account')}
                className="min-h-12 px-5 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] text-sm font-bold cursor-pointer hover:opacity-90 transition-opacity"
              >
                Go to Profile &amp; Role Dashboards
              </button>
            </div>
          );
        }
        return (
          <BusinessSellerDashboard
            userId={user.uid}
            userDisplayName={user.displayName ?? user.email ?? 'Business Seller'}
            userEmail={user.email ?? ''}
            sellerProfile={sellerProfile}
            orders={orders}
            isAdmin={isAdmin}
            onNotify={showFeedback}
            onProfileUpdated={refreshProfile}
          />
        );
      case 'individual-dashboard':
        if (!user || (!isAdmin && userRole !== UserRole.INDIVIDUAL_SELLER)) {
          return (
            <div className="space-y-4">
              <Notice tone="warning" title="Individual Seller access required">
                This dashboard is restricted to approved Individual Seller accounts and admins.
                Sign in with Google and submit an Individual Seller upgrade request in Profile &amp;
                Role Dashboards.
              </Notice>
              <button
                type="button"
                onClick={() => handleNavigate('account')}
                className="min-h-12 px-5 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] text-sm font-bold cursor-pointer hover:opacity-90 transition-opacity"
              >
                Go to Profile &amp; Role Dashboards
              </button>
            </div>
          );
        }
        return (
          <IndividualSellerDashboard
            userId={user.uid}
            userDisplayName={user.displayName ?? user.email ?? 'Individual Seller'}
            userEmail={user.email ?? ''}
            sellerProfile={sellerProfile}
            isAdmin={isAdmin}
            onNotify={showFeedback}
          />
        );
      case 'admin-dashboard':
        if (!user || !isAdmin) {
          return (
            <div className="space-y-4">
              <Notice tone="warning" title="Admin access required">
                The Admin Control Center is restricted to verified marketplace administrators.
              </Notice>
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="min-h-12 px-5 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] text-sm font-bold cursor-pointer hover:opacity-90 transition-opacity"
              >
                Return to Home
              </button>
            </div>
          );
        }
        return (
          <AdminDashboard
            orders={orders}
            platformSettings={platformSettings}
            onPlatformSettingsChange={(next) => {
              setPlatformSettings(next);
              setMaintenanceEnabled(next.maintenanceEnabled);
            }}
            onDemoCatalogChanged={reloadDemoCatalog}
            onNotify={showFeedback}
          />
        );
      case 'support':
        return <SupportOverviewPage />;
      case 'design-system':
        if (!canAccessRoute(effectiveRole, 'design-system')) {
          return (
            <div className="space-y-4">
              <Notice tone="warning" title="Admin access required">
                The UI Foundation preview is restricted to verified administrators.
              </Notice>
              <button
                type="button"
                onClick={() => handleNavigate(getDefaultRouteForRole(effectiveRole))}
                className="min-h-12 px-5 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] text-sm font-bold cursor-pointer hover:opacity-90 transition-opacity"
              >
                Return to workspace
              </button>
            </div>
          );
        }
        return <DesignSystemPreview onReplayIntro={handleReplayIntro} />;
    }
  };

  if (activeRoute === 'auth') {
    return (
      <>
        <Suspense fallback={<RouteFallback />}>
          <AuthPage
            initialTab={authTab}
            returnRoute={authReturnRoute}
            onBackToMarketplace={() => {
              setAuthReturnRoute(null);
              setSelectedPhone(null);
              setActiveRoute('home');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenAccountProfile={() => {
              setAuthReturnRoute(null);
              setSelectedPhone(null);
              setActiveRoute('account');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onAuthenticated={(role, preferredRoute) => {
              const target =
                preferredRoute && preferredRoute !== 'auth' && canAccessRoute(role, preferredRoute)
                  ? preferredRoute
                  : getDefaultRouteForRole(role);
              setAuthReturnRoute(null);
              setSelectedPhone(null);
              setActiveRoute(target);
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onNotify={showFeedback}
          />
        </Suspense>
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-4 lg:right-6 z-40 max-w-sm rounded-2xl bg-white/85 dark:bg-[#0B1A24]/82 backdrop-blur-2xl text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/14 dark:border-white/20 px-4 py-3 text-sm flex items-center justify-between gap-3 shadow-2xl"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={clearFeedback}
              aria-label="Dismiss notification"
              className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {introVisible && (
        <OpeningIntro
          visible={introVisible}
          mediaReady={activeRoute !== 'home' || heroMediaReady}
          onComplete={handleIntroComplete}
        />
      )}
      <div className={introVisible ? '' : 'mobix-site-reveal'}>
        <AppShell
          activeRoute={activeRoute}
          onNavigate={handleNavigate}
          contentKey={selectedPhone ? `pdp-${selectedPhone.id}` : activeRoute}
          phones={phones}
          userOrders={user ? orders : []}
          isAuthenticated={Boolean(user)}
          catalogSource={catalogSource}
          onOpenPhone={(phoneId) => {
            const match = phones.find((p) => p.id === phoneId);
            if (match) handleOpenDetails(match);
          }}
          navCounts={{
            wishlist: wishlistIds.length,
            compare: compareIds.length,
            cart: cartPhones.length,
            orders: orders.length,
          }}
        >
          <div className="space-y-6">
            {maintenanceEnabled && activeRole !== UserRole.DEVELOPER && !isAdmin && (
              <Notice tone="warning" title="Maintenance mode preview">
                An administrator toggled maintenance mode on. Checkout and payment flows remain
                disabled pending live payment integration.
              </Notice>
            )}
            <Suspense fallback={<RouteFallback />}>{renderMainContent()}</Suspense>
          </div>
        </AppShell>
      </div>

      {canShop && comparedPhones.length > 0 && activeRoute !== 'compare' && (
        <div
          role="region"
          aria-label="Compare tray"
          className="mobix-tray-up fixed bottom-20 left-4 lg:bottom-5 sm:left-1/2 sm:-translate-x-1/2 z-30 max-w-[calc(100vw-6rem)] sm:max-w-xl bg-white/80 dark:bg-[#0B1A24]/78 backdrop-blur-2xl text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/14 dark:border-white/20 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3"
        >
          <GitCompareArrows className="h-4 w-4 text-[#C97D00] dark:text-[#F5B700] shrink-0" aria-hidden="true" />
          <div className="hidden sm:flex items-center gap-1.5 min-w-0 overflow-hidden">
            {comparedPhones.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleCompare(p.id, p.model)}
                className="inline-flex items-center gap-1 text-xs bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/18 border border-[#0C1E28]/12 dark:border-white/16 rounded-lg px-2.5 py-1.5 whitespace-nowrap cursor-pointer transition-colors"
                title={`Remove ${p.model}`}
              >
                <span className="truncate max-w-[90px]">{p.model}</span>
                <X className="h-3 w-3 text-[#456272] dark:text-[#A9C0CD]" aria-hidden="true" />
              </button>
            ))}
          </div>
          <span className="sm:hidden text-xs font-medium whitespace-nowrap">
            {comparedPhones.length}/4 to compare
          </span>
          <button
            type="button"
            onClick={() => handleNavigate('compare')}
            className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] hover:opacity-90 text-xs font-bold whitespace-nowrap cursor-pointer transition-opacity"
          >
            <span>Compare</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <QuickViewDrawer
        phone={quickViewPhone}
        isWishlisted={quickViewPhone ? wishlistIds.includes(quickViewPhone.id) : false}
        isCompared={quickViewPhone ? compareIds.includes(quickViewPhone.id) : false}
        onClose={() => setQuickViewPhone(null)}
        onOpenDetails={handleOpenDetails}
        onToggleWishlist={handleToggleWishlistSynced}
        onToggleCompare={(p) => toggleCompare(p.id, p.model)}
        onAddToCart={handleAddToCart}
      />

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-36 right-4 lg:bottom-20 lg:right-5 z-40 max-w-sm rounded-2xl bg-white/85 dark:bg-[#0B1A24]/82 backdrop-blur-2xl text-[#0C1E28] dark:text-[#F4F8FB] border border-[#0C1E28]/14 dark:border-white/20 px-4 py-3 text-sm flex items-center justify-between gap-3 shadow-2xl"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={clearFeedback}
            aria-label="Dismiss notification"
            className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
