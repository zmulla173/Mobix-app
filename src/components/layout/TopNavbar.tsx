import {
  ChevronDown,
  GitCompareArrows,
  Heart,
  ShoppingCart,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getNavItem, type RouteId } from '../../config/navigation.ts';
import {
  getEffectiveRole,
  getTopNavConfig,
  PROFILE_LABEL_BY_ROLE,
} from '../../config/routeAccess.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { useFirebase } from '../auth/FirebaseProvider.tsx';
import { MobixWordmark } from '../brand/MobixWordmark.tsx';
import { ThemeToggle } from '../ui/ThemeToggle.tsx';
import { NAV_ICONS, type NavCounts } from './Sidebar.tsx';

interface TopNavbarProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  counts?: NavCounts;
}

/**
 * Sticky single-row frosted-glass desktop top navigation bar.
 * Adapts primary links, the overflow "More" menu, and right-side utility icons
 * strictly to the active signed-in role (Guest, Buyer, Seller, or Admin).
 */
export function TopNavbar({ activeRoute, onNavigate, counts }: TopNavbarProps) {
  const { user, userRole, isAdmin } = useFirebase();
  const { isDark } = useTheme();
  const effectiveRole = getEffectiveRole(Boolean(user), userRole, isAdmin);
  const { primary, more, showShoppingUtilities } = getTopNavConfig(effectiveRole);
  const profileLabel = PROFILE_LABEL_BY_ROLE[effectiveRole];

  const [moreOpen, setMoreOpen] = useState(false);
  const moreContainerRef = useRef<HTMLDivElement>(null);

  const isMoreActive = more.includes(activeRoute);

  useEffect(() => {
    setMoreOpen(false);
  }, [activeRoute, effectiveRole]);

  useEffect(() => {
    if (!moreOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        moreContainerRef.current &&
        !moreContainerRef.current.contains(event.target as Node)
      ) {
        setMoreOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  const handleSelect = (route: RouteId) => {
    setMoreOpen(false);
    onNavigate(route);
  };

  const utilityItems: ReadonlyArray<{
    id: RouteId;
    label: string;
    count: number;
    Icon: typeof ShoppingCart;
  }> = showShoppingUtilities
    ? [
        {
          id: 'compare',
          label: 'Compare',
          count: counts?.compare ?? 0,
          Icon: GitCompareArrows,
        },
        {
          id: 'wishlist',
          label: 'Wishlist',
          count: counts?.wishlist ?? 0,
          Icon: Heart,
        },
        {
          id: 'cart',
          label: 'Cart',
          count: counts?.cart ?? 0,
          Icon: ShoppingCart,
        },
      ]
    : [];

  return (
    <header className="hidden lg:block sticky top-0 z-30 h-[66px] bg-white/70 dark:bg-[#091720]/72 backdrop-blur-2xl border-b border-[#0C1E28]/10 dark:border-white/14 shadow-[inset_0_-1px_0_rgba(255,255,255,0.5)] dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]">
      <div className="h-full w-full max-w-[1360px] mx-auto px-6 xl:px-10 flex items-center justify-between gap-6 xl:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          aria-label="Go to Mobix home"
          className="inline-flex items-center min-h-11 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-opacity duration-150 hover:opacity-85"
        >
          <MobixWordmark tone={isDark ? 'dark' : 'light'} size="md" />
        </button>

        {/* Zone 2: Primary Role Links + Conditional More Dropdown */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center justify-center gap-5 xl:gap-7 min-w-0"
        >
          {primary.map((routeId) => {
            const item = getNavItem(routeId);
            const isActive = activeRoute === routeId;
            const orderCount = routeId === 'orders' ? (counts?.orders ?? 0) : 0;

            return (
              <button
                key={routeId}
                type="button"
                onClick={() => handleSelect(routeId)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative inline-flex items-center gap-1.5 min-h-11 px-1 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                  isActive
                    ? 'font-bold text-[#0C1E28] dark:text-[#F4F8FB]'
                    : 'font-medium text-[#355160] dark:text-[#B9CDD8] hover:text-[#0C1E28] dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {orderCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#A36900] dark:text-[#F5B700]">
                    ({orderCount})
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`mobix-nav-underline absolute inset-x-0 bottom-1.5 h-[2px] rounded-full ${
                    isActive
                      ? 'mobix-nav-underline-active bg-[#C97D00] dark:bg-[#F5B700]'
                      : 'bg-[#0C1E28]/45 dark:bg-[#F5B700]/75'
                  }`}
                />
              </button>
            );
          })}

          {more.length > 0 && (
            <div ref={moreContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`group relative inline-flex items-center gap-1 min-h-11 px-1 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                  isMoreActive || moreOpen
                    ? 'font-bold text-[#0C1E28] dark:text-[#F4F8FB]'
                    : 'font-medium text-[#355160] dark:text-[#B9CDD8] hover:text-[#0C1E28] dark:hover:text-white'
                }`}
              >
                <span>More</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-150 ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
                <span
                  aria-hidden="true"
                  className={`mobix-nav-underline absolute inset-x-0 bottom-1.5 h-[2px] rounded-full ${
                    isMoreActive
                      ? 'mobix-nav-underline-active bg-[#C97D00] dark:bg-[#F5B700]'
                      : moreOpen
                        ? 'mobix-nav-underline-active bg-[#0C1E28]/45 dark:bg-[#F5B700]/75'
                        : 'bg-[#0C1E28]/45 dark:bg-[#F5B700]/75'
                  }`}
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  aria-label="More role navigation options"
                  className="absolute left-0 top-[calc(100%+6px)] min-w-[220px] rounded-2xl bg-white/95 dark:bg-[#0B1A24]/95 backdrop-blur-2xl border border-[#0C1E28]/14 dark:border-white/16 shadow-2xl p-1.5 z-40"
                >
                  {more.map((routeId) => {
                    const item = getNavItem(routeId);
                    const Icon = NAV_ICONS[routeId];
                    const isActive = activeRoute === routeId;

                    return (
                      <button
                        key={routeId}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelect(routeId)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full flex items-center gap-2.5 min-h-10 px-3 py-2 rounded-xl text-sm whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                          isActive
                            ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] font-semibold'
                            : 'text-[#2D4856] dark:text-[#C8DCE6] hover:bg-[#0C1E28]/6 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white font-medium'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Zone 3: Compact Right Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {utilityItems.map(({ id, label, count, Icon }) => {
            const isActive = activeRoute === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                aria-label={count > 0 ? `${label} (${count})` : label}
                aria-current={isActive ? 'page' : undefined}
                title={label}
                className={`mobix-tactile relative inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#0C1E28] border-[#0C1E28] text-white dark:bg-white dark:border-white dark:text-[#0B1820]'
                    : 'border-[#0C1E28]/12 dark:border-white/16 bg-white/60 dark:bg-white/10 text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/85 dark:hover:bg-white/18 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {count > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold font-mono flex items-center justify-center tabular-nums shadow-sm ${
                      isActive
                        ? 'bg-[#F5B700] text-[#0B1820]'
                        : 'bg-[#0C1E28] text-white dark:bg-[#F5B700] dark:text-[#0B1820]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}

          <ThemeToggle variant="icon" />

          <button
            type="button"
            onClick={() => handleSelect('account')}
            aria-current={activeRoute === 'account' ? 'page' : undefined}
            className={`mobix-tactile mobix-btn-sheen inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
              activeRoute === 'account'
                ? 'bg-[#0C1E28] border-[#0C1E28] text-white dark:bg-white dark:border-white dark:text-[#0B1820]'
                : effectiveRole === 'guest'
                  ? 'bg-[#0C1E28] border-transparent text-white hover:bg-[#173444] dark:bg-white dark:text-[#0B1820] dark:hover:bg-[#E7F0F5] shadow-sm'
                  : 'bg-white/65 dark:bg-white/10 border-[#0C1E28]/14 dark:border-white/18 text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/90 dark:hover:bg-white/18 hover:border-[#C97D00] dark:hover:border-[#F5B700]'
            }`}
          >
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{profileLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
