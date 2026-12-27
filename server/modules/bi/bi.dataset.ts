import type { BiDataset } from '../../../src/lib/biAnalytics.ts';
import { authStore } from '../auth/auth.store.ts';
import { ordersStore } from '../cart-orders/orders.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';
import { postSaleStore } from '../post-sale/postSale.store.ts';

/**
 * Shared read-only server dataset builder reused by both the BI Dashboard API
 * (`/api/v1/admin/bi/*`) and the AI Admin Copilot (`/api/v1/admin/copilot/*`).
 *
 * Strictly read-only and never mixes demo/mock listings into live analytics.
 */
export function buildServerBiDataset(): BiDataset {
  const orders = ordersStore.listAllOrders();
  const payments = orders.flatMap((o) => ordersStore.findPaymentsByOrder(o.id));
  const returns = postSaleStore.listAllReturns();
  const allUsers = authStore.listUsers();
  const verifications = authStore.listVerifications();
  const listings = catalogStore.listAll();

  return {
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      totalMinor: o.total.amountMinor,
      currency: o.total.currency,
      userId: o.userId,
      items: o.items.map((item) => ({
        phoneId: item.phoneId,
        titleSnapshot: item.titleSnapshot,
        unitPriceMinor: item.unitPrice.amountMinor,
        quantity: item.quantity,
      })),
      createdAt: o.createdAt,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      orderId: p.orderId,
      amountMinor: p.amount.amountMinor,
      currency: p.amount.currency,
      status: p.status,
      createdAt: p.createdAt,
    })),
    returns: returns.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      status: r.status,
      createdAt: r.requestedAt,
    })),
    users: allUsers.map((u) => ({
      id: u.id,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt,
    })),
    sellers: verifications.map((v) => ({
      id: v.userId,
      displayName: v.businessName || v.sellerType,
      sellerType: v.sellerType,
      approvalStatus: v.kycStatus,
      createdAt: v.verifiedAt ?? new Date().toISOString(),
    })),
    listings: listings.map((l) => ({
      id: l.id,
      brand: l.brand,
      title: l.title,
      priceMinor: l.price.amountMinor,
      currency: l.price.currency,
      status: l.status,
      stockQty: l.stockQty,
      sellerId: l.seller.id,
      sellerName: l.seller.displayName,
      isDemo: Boolean(l.isDemo || l.isMockData),
      createdAt: l.createdAt,
    })),
  };
}
