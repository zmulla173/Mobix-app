import {
  Building2,
  GitCompareArrows,
  Heart,
  HelpCircle,
  Home,
  MessageSquare,
  Package,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Tag,
  User,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { RouteId } from '../../config/navigation.ts';
import {
  canAccessRoute,
  canUseShoppingAssistant,
  getEffectiveRole,
  getMobileDockRouteIds,
} from '../../config/routeAccess.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import type { Order, PhoneListing } from '../../types/domain.ts';
import { useFirebase } from '../auth/FirebaseProvider.tsx';
import { MobixWordmark } from '../brand/MobixWordmark.tsx';
import { ThemeToggle } from '../ui/ThemeToggle.tsx';
import { MobileNav } from './MobileNav.tsx';
import type { NavCounts } from './Sidebar.tsx';
import { TopNavbar } from './TopNavbar.tsx';

const ChatWidget = lazy(() =>
  import('../chat/ChatWidget.tsx').then((m) => ({ default: m.ChatWidget }))
);

interface AppShellProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  navCounts?: NavCounts;
  contentKey?: string;
  phones?: PhoneListing[];
  userOrders?: Order[];
  isAuthenticated?: boolean;
  catalogSource?: 'firestore' | 'mock';
  onOpenPhone?: (phoneId: string) => void;
  children: ReactNode;
}

const DOCK_META: Readonly<Partial<Record<RouteId, { label: string; Icon: typeof Home }>>> = {
  home: { label: 'Home', Icon: Home },
  browse: { label: 'Browse', Icon: Smartphone },
  compare: { label: 'Compare', Icon: GitCompareArrows },
  orders: { label: 'Orders', Icon: Package },
  wishlist: { label: 'Wishlist', Icon: Heart },
  cart: { label: 'Cart', Icon: ShoppingCart },
  'individual-dashboard': { label: 'Listings', Icon: Smartphone },
  'business-dashboard': { label: 'Console', Icon: Building2 },
  'admin-dashboard': { label: 'Admin', Icon: ShieldCheck },
  sell: { label: 'Sell', Icon: Tag },
  support: { label: 'Support', Icon: HelpCircle },
  account: { label: 'Profile', Icon: User },
};

/**
 * Primary Mobix application frame:
 * - Single-row frosted-glass role-aware TopNavbar on desktop (>=1024px)
 * - Sticky top bar + slide-out drawer + 5-item bottom dock on mobile (<1024px)
 * - Luminous misty dual-theme canvas (Light frost / Dark ocean-teal glass)
 * - Global Cmd/Ctrl+K shortcut to jump straight to search
 */
export function AppShell({
  activeRoute,
  onNavigate,
  navCounts,
  contentKey,
  phones,
  userOrders,
  isAuthenticated,
  catalogSource,
  onOpenPhone,
  children,
}: AppShellProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { isDark } = useTheme();
  const { user, userRole, isAdmin } = useFirebase();
  const effectiveRole = getEffectiveRole(Boolean(user), userRole, isAdmin);
  const showShoppingAssistant = canUseShoppingAssistant(effectiveRole);
  const canSeeFoundation = canAccessRoute(effectiveRole, 'design-system');

  const mobileDockItems = useMemo(() => {
    return getMobileDockRouteIds(effectiveRole)
      .map((id) => {
        const meta = DOCK_META[id];
        return meta ? { id, label: meta.label, Icon: meta.Icon } : null;
      })
      .filter((item): item is { id: RouteId; label: string; Icon: typeof Home } => Boolean(item));
  }, [effectiveRole]);

  useEffect(() => {
    if (!showShoppingAssistant && chatOpen) {
      setChatOpen(false);
    }
  }, [showShoppingAssistant, chatOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (!canAccessRoute(effectiveRole, 'browse')) return;
        event.preventDefault();
        const searchEl =
          document.getElementById('browse-search') ?? document.getElementById('home-search');
        if (searchEl instanceof HTMLInputElement) {
          searchEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          searchEl.focus();
          return;
        }
        onNavigate('browse');
        window.setTimeout(() => {
          const nextSearch = document.getElementById('browse-search');
          if (nextSearch instanceof HTMLInputElement) {
            nextSearch.focus();
          }
        }, 120);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onNavigate, effectiveRole]);

  const handleCloseChat = () => {
    setChatOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const getBadge = (id: RouteId): number => {
    if (!navCounts) return 0;
    if (id === 'wishlist') return navCounts.wishlist ?? 0;
    if (id === 'cart') return navCounts.cart ?? 0;
    if (id === 'orders') return navCounts.orders ?? 0;
    return 0;
  };

  return (
    <div className="min-h-screen mobix-site-canvas text-[#0C1E28] dark:text-[#F4F8FB] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:min-h-12 focus:px-4 focus:py-3 focus:bg-[#F5B700] focus:text-[#0B1820] focus:font-semibold focus:rounded-xl"
      >
        Skip to main content
      </a>

      <TopNavbar activeRoute={activeRoute} onNavigate={onNavigate} counts={navCounts} />
      <MobileNav activeRoute={activeRoute} onNavigate={onNavigate} counts={navCounts} />

      <div className="flex-1 flex flex-col min-w-0">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-5 lg:py-8 pb-32 lg:pb-24 focus:outline-none"
        >
          <div key={contentKey ?? activeRoute} className="mobix-page-enter">
            {children}
          </div>
        </main>

        <footer className="border-t border-[#0C1E28]/10 dark:border-white/14 bg-white/42 dark:bg-[#091720]/42 backdrop-blur-xl px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-6 text-xs text-[#456272] dark:text-[#A9C0CD]">
          <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <MobixWordmark tone={isDark ? 'dark' : 'light'} size="sm" />
              <span aria-hidden="true">·</span>
              <span>Technology without the noise · India (INR)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <ThemeToggle variant="pill" className="hidden sm:inline-flex" />
              <button
                type="button"
                onClick={() => onNavigate('support')}
                className="min-h-12 inline-flex items-center text-[#0C1E28] dark:text-[#F4F8FB] hover:text-[#C97D00] dark:hover:text-[#F5B700] underline-offset-4 hover:underline cursor-pointer transition-colors"
              >
                Help &amp; Support
              </button>
              {canSeeFoundation && (
                <button
                  type="button"
                  onClick={() => onNavigate('design-system')}
                  className="min-h-12 inline-flex items-center text-[#0C1E28] dark:text-[#F4F8FB] hover:text-[#C97D00] dark:hover:text-[#F5B700] underline-offset-4 hover:underline cursor-pointer transition-colors"
                >
                  UI Foundation
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* Slim frosted-glass mobile bottom dock */}
      <nav
        aria-label="Quick mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 bg-white/72 dark:bg-[#0B1A24]/72 backdrop-blur-2xl border-t border-[#0C1E28]/10 dark:border-white/14 px-2 py-1.5"
      >
        {mobileDockItems.map(({ id, label, Icon }) => {
          const isActive = activeRoute === id;
          const badge = getBadge(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-12 px-1 rounded-2xl transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] shadow-sm'
                  : 'text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="text-[10px] font-medium tracking-wide">{label}</span>
              {badge > 0 && (
                <span className="absolute top-1 right-2.5 min-w-[16px] h-[16px] px-1 rounded-md bg-[#F5B700] text-[#0B1820] text-[10px] font-bold font-mono flex items-center justify-center tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {showShoppingAssistant && !chatOpen && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Open Mobix AI assistant"
          aria-expanded={chatOpen}
          className="fixed bottom-20 right-4 lg:bottom-5 lg:right-5 z-30 inline-flex items-center gap-2 min-h-12 min-w-12 px-4 py-3 rounded-2xl bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] border border-white/20 hover:bg-[#173444] dark:hover:bg-[#E7F0F5] active:scale-95 transition-colors duration-150 cursor-pointer shadow-2xl motion-reduce:transform-none font-bold"
        >
          <MessageSquare className="h-5 w-5 shrink-0 text-[#F5B700] dark:text-[#C97D00]" aria-hidden="true" />
          <span className="hidden sm:inline text-sm whitespace-nowrap">
            Ask Mobix AI
          </span>
        </button>
      )}

      {showShoppingAssistant && chatOpen && (
        <Suspense fallback={null}>
          <ChatWidget
            open={chatOpen}
            onClose={handleCloseChat}
            onNavigate={onNavigate}
            onOpenPhone={onOpenPhone}
            phones={phones}
            userOrders={userOrders}
            isAuthenticated={isAuthenticated}
            catalogSource={catalogSource}
          />
        </Suspense>
      )}
    </div>
  );
}
