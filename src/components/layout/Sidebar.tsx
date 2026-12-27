import {
  ArrowLeftRight,
  Building2,
  GitCompareArrows,
  Heart,
  HelpCircle,
  Home,
  Layers,
  LogIn,
  Package,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Store,
  Tag,
  User,
} from 'lucide-react';
import { useFirebase } from '../auth/FirebaseProvider.tsx';
import { useTheme } from '../../hooks/useTheme.tsx';
import { NAV_GROUP_LABELS, NAV_ITEMS } from '../../config/navigation.ts';
import type { NavGroup, RouteId } from '../../config/navigation.ts';
import {
  canAccessRoute,
  getEffectiveRole,
  PROFILE_LABEL_BY_ROLE,
} from '../../config/routeAccess.ts';
import { MobixWordmark } from '../brand/MobixWordmark.tsx';
import { ThemeToggle } from '../ui/ThemeToggle.tsx';

export const NAV_ICONS: Record<RouteId, typeof Home> = {
  home: Home,
  browse: Smartphone,
  compare: GitCompareArrows,
  wishlist: Heart,
  cart: ShoppingCart,
  orders: Package,
  'demo-seller': Store,
  sell: Tag,
  exchange: ArrowLeftRight,
  'business-dashboard': Building2,
  'individual-dashboard': Smartphone,
  'admin-dashboard': ShieldCheck,
  support: HelpCircle,
  account: User,
  auth: LogIn,
  'design-system': Layers,
};

export interface NavCounts {
  wishlist?: number;
  compare?: number;
  cart?: number;
  orders?: number;
}

interface SidebarProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  variant?: 'desktop' | 'drawer';
  counts?: NavCounts;
}

const GROUPS: readonly NavGroup[] = ['shop', 'trade', 'workspace', 'account', 'system'];

/**
 * Translucent frosted-glass Mobix desktop sidebar & mobile drawer navigation.
 * Includes the Light / Dark theme toggle directly in the chrome.
 */
export function SidebarNav({
  activeRoute,
  onNavigate,
  variant = 'desktop',
  counts,
}: SidebarProps) {
  const { user, userRole, isAdmin } = useFirebase();
  const { isDark } = useTheme();
  const effectiveRole = getEffectiveRole(Boolean(user), userRole, isAdmin);

  const canSeeRoute = (id: RouteId): boolean => {
    if (id === 'auth') return false;
    return canAccessRoute(effectiveRole, id);
  };

  const getLabel = (id: RouteId, fallback: string): string => {
    if (id === 'account') return PROFILE_LABEL_BY_ROLE[effectiveRole];
    return fallback;
  };

  const getCount = (id: RouteId): number => {
    if (!counts) return 0;
    if (id === 'wishlist') return counts.wishlist ?? 0;
    if (id === 'compare') return counts.compare ?? 0;
    if (id === 'cart') return counts.cart ?? 0;
    if (id === 'orders') return counts.orders ?? 0;
    return 0;
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-[#0C1E28] dark:text-[#F4F8FB]">
      {variant === 'desktop' && (
        <div className="flex items-center justify-between px-6 h-20 border-b border-[#0C1E28]/10 dark:border-white/14 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="min-h-12 flex items-center cursor-pointer rounded-xl transition-opacity duration-150 hover:opacity-85"
            aria-label="Go to Mobix home"
          >
            <MobixWordmark tone={isDark ? 'dark' : 'light'} size="md" />
          </button>
          <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#456272] dark:text-[#8FB0C2]">
            IN
          </span>
        </div>
      )}

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group && canSeeRoute(item.id));
          if (items.length === 0) return null;

          return (
            <div key={group} className="space-y-1">
              <p className="px-3 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#4A6878] dark:text-[#8BA6B6]">
                {NAV_GROUP_LABELS[group]}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.id];
                  const isActive = activeRoute === item.id;
                  const count = getCount(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group relative w-full flex items-center gap-3 min-h-11 px-3 py-2 rounded-xl text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] font-bold shadow-sm'
                            : 'text-[#2D4856] dark:text-[#B9CDD8] hover:bg-white/55 dark:hover:bg-white/10 hover:text-[#0C1E28] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate flex-1 text-left">
                          {getLabel(item.id, item.label)}
                        </span>
                        {count > 0 && (
                          <span
                            className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                              isActive
                                ? 'bg-[#F5B700] text-[#0B1820]'
                                : 'bg-[#0C1E28]/10 text-[#0C1E28] dark:bg-white/16 dark:text-white'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-[#0C1E28]/10 dark:border-white/14 space-y-3 shrink-0">
        <ThemeToggle variant="segmented" />
        <div className="flex items-center justify-between px-1 text-xs text-[#456272] dark:text-[#A9C0CD]">
          <span>
            {effectiveRole === 'guest' || effectiveRole === 'buyer'
              ? 'India (INR) · ⌘K'
              : 'India (INR)'}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#C97D00] dark:text-[#F5B700] font-semibold">
            {effectiveRole === 'admin'
              ? 'Admin'
              : effectiveRole === 'business_seller' || effectiveRole === 'individual_seller'
                ? 'Seller'
                : 'Verified'}
          </span>
        </div>
      </div>
    </div>
  );
}
