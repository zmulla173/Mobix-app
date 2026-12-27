/**
 * Mobix RBAC role definitions and pure permission helpers.
 * Includes all 9 Master Prompt roles plus optional DEVELOPER role from attached docs (F14).
 * Server-side middleware MUST enforce these checks on every protected endpoint (OWASP ASVS).
 */

export enum UserRole {
  GUEST = 'guest',
  BUYER = 'buyer',
  INDIVIDUAL_SELLER = 'individual_seller',
  BUSINESS_SELLER = 'business_seller',
  SUPPORT_AGENT = 'support_agent',
  MODERATOR = 'moderator',
  INSPECTION_PARTNER = 'inspection_partner',
  ADMIN = 'admin',
  SUPER_ADMIN = 'super_admin',
  DEVELOPER = 'developer',
}

export type Permission =
  | 'catalog:read'
  | 'catalog:write_own'
  | 'catalog:write_any'
  | 'catalog:moderate'
  | 'wishlist:manage_own'
  | 'cart:manage_own'
  | 'order:create_own'
  | 'order:read_own'
  | 'order:read_any'
  | 'order:manage_any'
  | 'sell_request:create_own'
  | 'sell_request:read_own'
  | 'sell_request:moderate'
  | 'exchange:create_own'
  | 'exchange:read_own'
  | 'exchange:inspect_assigned'
  | 'exchange:manage_any'
  | 'return:create_own'
  | 'return:review_any'
  | 'review:create_own'
  | 'support:create_own'
  | 'support:respond_any'
  | 'report:read_sales'
  | 'knowledge:manage'
  | 'audit:read'
  | 'roles:manage'
  | 'maintenance:grant'
  | 'maintenance:access_own';

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Permission[]>> = {
  [UserRole.GUEST]: ['catalog:read'],
  [UserRole.BUYER]: [
    'catalog:read',
    'wishlist:manage_own',
    'cart:manage_own',
    'order:create_own',
    'order:read_own',
    'sell_request:create_own',
    'sell_request:read_own',
    'exchange:create_own',
    'exchange:read_own',
    'return:create_own',
    'review:create_own',
    'support:create_own',
  ],
  [UserRole.INDIVIDUAL_SELLER]: [
    'catalog:read',
    'catalog:write_own',
    'wishlist:manage_own',
    'cart:manage_own',
    'order:create_own',
    'order:read_own',
    'sell_request:create_own',
    'sell_request:read_own',
    'exchange:create_own',
    'exchange:read_own',
    'return:create_own',
    'review:create_own',
    'support:create_own',
  ],
  [UserRole.BUSINESS_SELLER]: [
    'catalog:read',
    'catalog:write_own',
    'wishlist:manage_own',
    'cart:manage_own',
    'order:create_own',
    'order:read_own',
    'sell_request:create_own',
    'sell_request:read_own',
    'exchange:create_own',
    'exchange:read_own',
    'return:create_own',
    'review:create_own',
    'support:create_own',
  ],
  [UserRole.SUPPORT_AGENT]: [
    'catalog:read',
    'order:read_any',
    'support:respond_any',
    'return:review_any',
  ],
  [UserRole.MODERATOR]: [
    'catalog:read',
    'catalog:moderate',
    'sell_request:moderate',
    'order:read_any',
  ],
  [UserRole.INSPECTION_PARTNER]: [
    'catalog:read',
    'exchange:inspect_assigned',
  ],
  [UserRole.ADMIN]: [
    'catalog:read',
    'catalog:write_any',
    'catalog:moderate',
    'order:read_any',
    'order:manage_any',
    'sell_request:moderate',
    'exchange:manage_any',
    'return:review_any',
    'support:respond_any',
    'report:read_sales',
    'knowledge:manage',
    'audit:read',
    'maintenance:grant',
  ],
  [UserRole.SUPER_ADMIN]: [
    'catalog:read',
    'catalog:write_own',
    'catalog:write_any',
    'catalog:moderate',
    'wishlist:manage_own',
    'cart:manage_own',
    'order:create_own',
    'order:read_own',
    'order:read_any',
    'order:manage_any',
    'sell_request:create_own',
    'sell_request:read_own',
    'sell_request:moderate',
    'exchange:create_own',
    'exchange:read_own',
    'exchange:inspect_assigned',
    'exchange:manage_any',
    'return:create_own',
    'return:review_any',
    'review:create_own',
    'support:create_own',
    'support:respond_any',
    'report:read_sales',
    'knowledge:manage',
    'audit:read',
    'roles:manage',
    'maintenance:grant',
    'maintenance:access_own',
  ],
  [UserRole.DEVELOPER]: ['maintenance:access_own'],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isSellerRole(role: UserRole): boolean {
  return role === UserRole.INDIVIDUAL_SELLER || role === UserRole.BUSINESS_SELLER;
}

export function isStaffRole(role: UserRole): boolean {
  return (
    role === UserRole.SUPPORT_AGENT ||
    role === UserRole.MODERATOR ||
    role === UserRole.INSPECTION_PARTNER ||
    role === UserRole.ADMIN ||
    role === UserRole.SUPER_ADMIN
  );
}
