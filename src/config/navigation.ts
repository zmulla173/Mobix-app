/**
 * Mobix navigation map.
 * Single source of truth for desktop black sidebar and mobile drawer.
 * Explicitly excludes any separate "Deals" route per Master Prompt.
 */

export type RouteId =
  | 'home'
  | 'browse'
  | 'compare'
  | 'wishlist'
  | 'cart'
  | 'orders'
  | 'sell'
  | 'demo-seller'
  | 'exchange'
  | 'support'
  | 'account'
  | 'auth'
  | 'business-dashboard'
  | 'individual-dashboard'
  | 'admin-dashboard'
  | 'design-system';

export type NavGroup = 'shop' | 'trade' | 'workspace' | 'account' | 'system';

export interface NavItem {
  id: RouteId;
  label: string;
  path: string;
  group: NavGroup;
  description: string;
  targetStage: number;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'home',
    label: 'Home',
    path: '/',
    group: 'shop',
    description: 'Greeting, search, hero, brands, popular phones, and arrivals banner.',
    targetStage: 3,
  },
  {
    id: 'browse',
    label: 'Buy Phones',
    path: '/phones',
    group: 'shop',
    description: 'Search, filter chips, sort, and 3–4 column phone grid.',
    targetStage: 3,
  },
  {
    id: 'compare',
    label: 'Compare',
    path: '/compare',
    group: 'shop',
    description: 'Side-by-side comparison of specs, battery health source, warranty, and price.',
    targetStage: 3,
  },
  {
    id: 'wishlist',
    label: 'Wishlist',
    path: '/wishlist',
    group: 'shop',
    description: 'Saved smartphones and quick jump to product details.',
    targetStage: 3,
  },
  {
    id: 'cart',
    label: 'Cart',
    path: '/cart',
    group: 'shop',
    description: 'Cart management and multi-step checkout flow.',
    targetStage: 4,
  },
  {
    id: 'orders',
    label: 'My Orders',
    path: '/orders',
    group: 'shop',
    description: 'Order tracking timeline, reservations [TBD], and return requests.',
    targetStage: 4,
  },
  {
    id: 'demo-seller',
    label: 'Start Selling',
    path: '/demo-seller',
    group: 'trade',
    description: 'Become a demo seller instantly with no login required while DEMO_MODE is active.',
    targetStage: 4,
  },
  {
    id: 'sell',
    label: 'Sell a Phone',
    path: '/sell',
    group: 'trade',
    description: 'Device submission with estimate [TBD] and moderation status.',
    targetStage: 4,
  },
  {
    id: 'exchange',
    label: 'Exchange',
    path: '/exchange',
    group: 'trade',
    description: 'Estimate, inspection scheduling, and final offer approval.',
    targetStage: 4,
  },
  {
    id: 'business-dashboard',
    label: 'Seller Console',
    path: '/seller/business',
    group: 'workspace',
    description: 'Professional Seller inventory, listings, orders, enquiries, analytics, and profile.',
    targetStage: 4,
  },
  {
    id: 'individual-dashboard',
    label: 'My Listings',
    path: '/seller/individual',
    group: 'workspace',
    description: 'Simple personal dashboard to list your smartphone, chat with buyers, and track sales.',
    targetStage: 4,
  },
  {
    id: 'admin-dashboard',
    label: 'Admin Center',
    path: '/admin',
    group: 'workspace',
    description: 'Users, seller approvals, real vs DEMO listings, reports, settings, and audit logs.',
    targetStage: 4,
  },
  {
    id: 'support',
    label: 'Help & Support',
    path: '/support',
    group: 'account',
    description: 'Customer service tickets and approved help guides.',
    targetStage: 3,
  },
  {
    id: 'account',
    label: 'Profile & Roles',
    path: '/account',
    group: 'account',
    description: 'Google sign-in, seller upgrade registration, messages, and role dashboards.',
    targetStage: 4,
  },
  {
    id: 'auth',
    label: 'Sign In',
    path: '/signin',
    group: 'account',
    description: 'Standalone role-based Sign-In and Sign-Up page for Buyers, Sellers, and Admins.',
    targetStage: 4,
  },
  {
    id: 'design-system',
    label: 'UI Foundation',
    path: '/foundation',
    group: 'system',
    description: 'Stage 2 design tokens, controls, states, and opening intro replay.',
    targetStage: 2,
  },
] as const;

export const NAV_GROUP_LABELS: Readonly<Record<NavGroup, string>> = {
  shop: 'Marketplace',
  trade: 'Trade & Sell',
  workspace: 'Role Workspaces',
  account: 'Account',
  system: 'Preview',
};

export function getNavItem(id: RouteId): NavItem {
  const found = NAV_ITEMS.find((item) => item.id === id);
  return found ?? NAV_ITEMS[0];
}
