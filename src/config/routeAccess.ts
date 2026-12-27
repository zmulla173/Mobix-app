import type { RouteId } from './navigation.ts';
import { UserRole } from '../types/roles.ts';

/**
 * Single source of truth for strict role-based navigation and route access.
 *
 * Separation model:
 * - Guest: public discovery + shopping preview + Google Sign-In
 * - Buyer: shopping, trade-in, orders, seller upgrade application, Buyer Profile
 * - Individual Seller: strictly Home, My Listings, Sell a Phone, Support, Seller Profile
 * - Business Seller: strictly Home, Seller Console, Sell a Phone, Support, Seller Profile
 * - Admin: oversight workspace (Home, Admin Center, Seller Console, My Listings,
 *          Sell a Phone, Start Selling Demo, Support, Admin Profile, UI Foundation)
 */

export type EffectiveRole =
  | 'guest'
  | 'buyer'
  | 'individual_seller'
  | 'business_seller'
  | 'admin';

export const ALLOWED_ROUTES_BY_ROLE: Readonly<Record<EffectiveRole, ReadonlySet<RouteId>>> = {
  guest: new Set<RouteId>([
    'home',
    'browse',
    'compare',
    'wishlist',
    'cart',
    'demo-seller',
    'exchange',
    'support',
    'account',
    'auth',
  ]),
  buyer: new Set<RouteId>([
    'home',
    'browse',
    'compare',
    'wishlist',
    'cart',
    'orders',
    'demo-seller',
    'sell',
    'exchange',
    'support',
    'account',
    'auth',
  ]),
  individual_seller: new Set<RouteId>([
    'home',
    'individual-dashboard',
    'sell',
    'support',
    'account',
    'auth',
  ]),
  business_seller: new Set<RouteId>([
    'home',
    'business-dashboard',
    'sell',
    'support',
    'account',
    'auth',
  ]),
  admin: new Set<RouteId>([
    'home',
    'admin-dashboard',
    'business-dashboard',
    'individual-dashboard',
    'sell',
    'demo-seller',
    'support',
    'account',
    'auth',
    'design-system',
  ]),
};

export const PROFILE_LABEL_BY_ROLE: Readonly<Record<EffectiveRole, string>> = {
  guest: 'Sign In',
  buyer: 'Buyer Profile',
  individual_seller: 'Seller Profile',
  business_seller: 'Seller Profile',
  admin: 'Admin Profile',
};

export function getEffectiveRole(
  hasUser: boolean,
  userRole: UserRole,
  isAdmin: boolean
): EffectiveRole {
  if (!hasUser) return 'guest';
  if (isAdmin || userRole === UserRole.ADMIN || userRole === UserRole.SUPER_ADMIN) {
    return 'admin';
  }
  if (userRole === UserRole.BUSINESS_SELLER) return 'business_seller';
  if (userRole === UserRole.INDIVIDUAL_SELLER) return 'individual_seller';
  return 'buyer';
}

export function canAccessRoute(role: EffectiveRole, routeId: RouteId): boolean {
  return ALLOWED_ROUTES_BY_ROLE[role].has(routeId);
}

export function getDefaultRouteForRole(role: EffectiveRole): RouteId {
  switch (role) {
    case 'admin':
      return 'admin-dashboard';
    case 'business_seller':
      return 'business-dashboard';
    case 'individual_seller':
      return 'individual-dashboard';
    default:
      return 'home';
  }
}

export function getMobileDockRouteIds(role: EffectiveRole): readonly RouteId[] {
  switch (role) {
    case 'individual_seller':
      return ['home', 'individual-dashboard', 'sell', 'support', 'account'];
    case 'business_seller':
      return ['home', 'business-dashboard', 'sell', 'support', 'account'];
    case 'admin':
      return ['home', 'admin-dashboard', 'business-dashboard', 'support', 'account'];
    case 'guest':
      return ['home', 'browse', 'compare', 'wishlist', 'cart'];
    case 'buyer':
    default:
      return ['home', 'browse', 'orders', 'wishlist', 'cart'];
  }
}

export interface TopNavRoleConfig {
  readonly primary: readonly RouteId[];
  readonly more: readonly RouteId[];
  readonly showShoppingUtilities: boolean;
}

export const TOP_NAV_CONFIG_BY_ROLE: Readonly<Record<EffectiveRole, TopNavRoleConfig>> = {
  guest: {
    primary: ['home', 'browse', 'exchange', 'demo-seller'],
    more: ['support'],
    showShoppingUtilities: true,
  },
  buyer: {
    primary: ['home', 'browse', 'orders', 'sell', 'exchange'],
    more: ['demo-seller', 'support'],
    showShoppingUtilities: true,
  },
  individual_seller: {
    primary: ['home', 'individual-dashboard', 'sell', 'support'],
    more: [],
    showShoppingUtilities: false,
  },
  business_seller: {
    primary: ['home', 'business-dashboard', 'sell', 'support'],
    more: [],
    showShoppingUtilities: false,
  },
  admin: {
    primary: ['home', 'admin-dashboard', 'business-dashboard', 'support'],
    more: ['individual-dashboard', 'sell', 'demo-seller', 'design-system'],
    showShoppingUtilities: false,
  },
};

export function getTopNavConfig(role: EffectiveRole): TopNavRoleConfig {
  return TOP_NAV_CONFIG_BY_ROLE[role];
}

export function canUseShoppingAssistant(role: EffectiveRole): boolean {
  return role === 'guest' || role === 'buyer';
}

export function isSellerRole(role: EffectiveRole): boolean {
  return role === 'individual_seller' || role === 'business_seller';
}
