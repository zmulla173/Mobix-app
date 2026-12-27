import type {
  BiDataset,
  BiFinancialConfig,
  BiListingRecord,
  BiOrderRecord,
  BiPaymentRecord,
  BiReturnRecord,
  BiSellerRecord,
  BiUserRecord,
} from '../lib/biAnalytics.ts';
import type { OrderStatus } from '../types/domain.ts';

/**
 * Isolated sample/demo dataset for previewing the AI Business Intelligence Dashboard.
 *
 * STRICT SEPARATION GUARANTEE:
 *  - Lives solely in memory on the client when the admin explicitly enables "Demo Preview".
 *  - NEVER written to Cloud Firestore collections (`orders`, `payments`, `users`, `phones`, `biConfig`, `biReports`).
 *  - Deterministic pseudo-random generator anchored to the current UTC date so every
 *    filter (`Today`, `7d`, `30d`, `Monthly`, `Yearly`, `Custom`) shows meaningful trends.
 */

export const DEMO_BI_FINANCIAL_CONFIG: BiFinancialConfig = {
  commissionRatePct: 6,
  costPerOrderMinor: 45_000, // ₹450 per confirmed order
  fixedCostMinor: 4_500_000, // ₹45,000 fixed operating cost
};

const DAY_MS = 24 * 60 * 60 * 1000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_SELLERS: Array<{ id: string; name: string; type: string; daysAgo: number; status: BiSellerRecord['approvalStatus'] }> = [
  { id: 'demo_sel_1', name: 'Metro Telecom Hub (Demo)', type: 'business_seller', daysAgo: 210, status: 'approved' },
  { id: 'demo_sel_2', name: 'Apex Certified Mobiles (Demo)', type: 'business_seller', daysAgo: 185, status: 'approved' },
  { id: 'demo_sel_3', name: 'Deccan Phone Studio (Demo)', type: 'business_seller', daysAgo: 140, status: 'approved' },
  { id: 'demo_sel_4', name: 'Urban Refurb Co. (Demo)', type: 'business_seller', daysAgo: 95, status: 'approved' },
  { id: 'demo_sel_5', name: 'Arjun Mehta (Demo)', type: 'individual_seller', daysAgo: 62, status: 'approved' },
  { id: 'demo_sel_6', name: 'Kiran Electronics (Demo)', type: 'business_seller', daysAgo: 38, status: 'approved' },
  { id: 'demo_sel_7', name: 'Priya Tech Store (Demo)', type: 'business_seller', daysAgo: 18, status: 'approved' },
  { id: 'demo_sel_8', name: 'Noida Gadget Point (Demo)', type: 'business_seller', daysAgo: 6, status: 'pending' },
  { id: 'demo_sel_9', name: 'Rohan Desai (Demo)', type: 'individual_seller', daysAgo: 3, status: 'pending' },
];

const DEMO_CATALOG: Array<{
  id: string;
  brand: string;
  title: string;
  priceInr: number;
  sellerIdx: number;
  daysAgo: number;
  status: string;
}> = [
  { id: 'demo_bi_p1', brand: 'Apple', title: 'Apple iPhone 15 Pro (256GB)', priceInr: 89900, sellerIdx: 0, daysAgo: 180, status: 'available' },
  { id: 'demo_bi_p2', brand: 'Apple', title: 'Apple iPhone 14 (128GB)', priceInr: 49900, sellerIdx: 1, daysAgo: 170, status: 'available' },
  { id: 'demo_bi_p3', brand: 'Apple', title: 'Apple iPhone 13 (128GB)', priceInr: 36500, sellerIdx: 3, daysAgo: 155, status: 'available' },
  { id: 'demo_bi_p4', brand: 'Samsung', title: 'Samsung Galaxy S24 Ultra (256GB)', priceInr: 92500, sellerIdx: 0, daysAgo: 165, status: 'available' },
  { id: 'demo_bi_p5', brand: 'Samsung', title: 'Samsung Galaxy S23 FE (128GB)', priceInr: 31900, sellerIdx: 2, daysAgo: 130, status: 'available' },
  { id: 'demo_bi_p6', brand: 'OnePlus', title: 'OnePlus 12R (256GB)', priceInr: 34500, sellerIdx: 1, daysAgo: 120, status: 'available' },
  { id: 'demo_bi_p7', brand: 'OnePlus', title: 'OnePlus 11 5G (128GB)', priceInr: 38900, sellerIdx: 2, daysAgo: 110, status: 'available' },
  { id: 'demo_bi_p8', brand: 'Google', title: 'Google Pixel 8 (128GB)', priceInr: 44900, sellerIdx: 3, daysAgo: 90, status: 'available' },
  { id: 'demo_bi_p9', brand: 'Xiaomi', title: 'Xiaomi 14 (512GB)', priceInr: 54900, sellerIdx: 5, daysAgo: 75, status: 'available' },
  { id: 'demo_bi_p10', brand: 'Vivo', title: 'Vivo X100 (256GB)', priceInr: 48500, sellerIdx: 5, daysAgo: 55, status: 'available' },
  { id: 'demo_bi_p11', brand: 'Nothing', title: 'Nothing Phone (2) (256GB)', priceInr: 29900, sellerIdx: 4, daysAgo: 42, status: 'available' },
  { id: 'demo_bi_p12', brand: 'Motorola', title: 'Motorola Edge 50 Pro (256GB)', priceInr: 27900, sellerIdx: 6, daysAgo: 28, status: 'available' },
  { id: 'demo_bi_p13', brand: 'Samsung', title: 'Samsung Galaxy A55 (128GB)', priceInr: 28500, sellerIdx: 6, daysAgo: 15, status: 'available' },
  { id: 'demo_bi_p14', brand: 'Apple', title: 'Apple iPhone 15 (128GB)', priceInr: 58900, sellerIdx: 0, daysAgo: 10, status: 'pending_review' },
];

export function buildDemoBiDataset(nowMs = Date.now()): BiDataset {
  const rng = mulberry32(20261224);
  const now = new Date(nowMs);
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0, 0);

  const sellers: BiSellerRecord[] = DEMO_SELLERS.map((s) => ({
    id: s.id,
    displayName: s.name,
    sellerType: s.type,
    approvalStatus: s.status,
    createdAt: new Date(todayStartMs - s.daysAgo * DAY_MS).toISOString(),
  }));

  // Mark isDemo: false inside this isolated preview dataset so computeBiReport renders sample analytics.
  const listings: BiListingRecord[] = DEMO_CATALOG.map((p) => {
    const seller = DEMO_SELLERS[p.sellerIdx];
    return {
      id: p.id,
      brand: p.brand,
      title: p.title,
      priceMinor: p.priceInr * 100,
      currency: 'INR',
      status: p.status,
      stockQty: p.status === 'available' ? Math.floor(rng() * 6) + 2 : 1,
      sellerId: seller.id,
      sellerName: seller.name,
      isDemo: false,
      createdAt: new Date(todayStartMs - p.daysAgo * DAY_MS).toISOString(),
    };
  });

  // Generate 140 sample customer accounts growing over the past 210 days
  const users: BiUserRecord[] = [];
  for (let i = 0; i < 140; i += 1) {
    // Weighted slightly toward more recent signups to show growth curve
    const u = Math.pow(rng(), 1.35);
    const daysAgo = Math.floor(u * 210);
    users.push({
      id: `demo_usr_${i + 1}`,
      role: 'buyer',
      isActive: true,
      createdAt: new Date(todayStartMs - daysAgo * DAY_MS - Math.floor(rng() * 8) * 3600_000).toISOString(),
    });
  }

  // Generate realistic orders over the past 180 days (weighted toward recent weeks)
  const orders: BiOrderRecord[] = [];
  const payments: BiPaymentRecord[] = [];
  const returns: BiReturnRecord[] = [];
  let orderCounter = 1;
  let payCounter = 1;
  let retCounter = 1;

  for (let daysAgo = 180; daysAgo >= 0; daysAgo -= 1) {
    // Base daily volume grows from ~0.4/day 6 months ago to ~2.4/day recently
    const growthFactor = 1 + (180 - daysAgo) / 110;
    const isToday = daysAgo === 0;
    const count = isToday
      ? Math.max(2, Math.floor(rng() * 3) + 1)
      : Math.floor(rng() * 2.1 * growthFactor);

    for (let j = 0; j < count; j += 1) {
      const productIdx = Math.min(
        DEMO_CATALOG.length - 2, // skip pending_review item
        Math.floor(Math.pow(rng(), 1.45) * (DEMO_CATALOG.length - 1))
      );
      const product = DEMO_CATALOG[productIdx];
      const seller = DEMO_SELLERS[product.sellerIdx];
      const buyer = users[Math.floor(rng() * users.length)];
      const qty = rng() > 0.88 ? 2 : 1;
      const totalMinor = product.priceInr * 100 * qty;
      const orderTimeMs = todayStartMs - daysAgo * DAY_MS - Math.floor(rng() * 10) * 3600_000;
      const orderIso = new Date(Math.min(orderTimeMs, nowMs - 60_000)).toISOString();

      const roll = rng();
      let status: OrderStatus;
      if (roll < 0.06) status = 'cancelled';
      else if (roll < 0.13) status = 'pending_payment';
      else if (daysAgo <= 1) status = roll < 0.65 ? 'confirmed' : 'packed';
      else if (daysAgo <= 4) status = roll < 0.55 ? 'shipped' : 'out_for_delivery';
      else if (roll < 0.19) status = 'returned';
      else status = 'delivered';

      const orderId = `demo_bi_ord_${orderCounter++}`;
      orders.push({
        id: orderId,
        status,
        totalMinor,
        currency: 'INR',
        userId: buyer.id,
        items: [
          {
            phoneId: product.id,
            titleSnapshot: product.title,
            unitPriceMinor: product.priceInr * 100,
            quantity: qty,
            brand: product.brand,
            sellerId: seller.id,
            sellerName: seller.name,
          },
        ],
        createdAt: orderIso,
      });

      if (status === 'returned') {
        const payTimeIso = new Date(Math.min(orderTimeMs + 2 * DAY_MS, nowMs - 30_000)).toISOString();
        payments.push({
          id: `demo_bi_pay_${payCounter++}`,
          orderId,
          amountMinor: totalMinor,
          currency: 'INR',
          status: 'refunded',
          createdAt: payTimeIso,
        });
        returns.push({
          id: `demo_bi_ret_${retCounter++}`,
          orderId,
          status: 'refunded',
          createdAt: payTimeIso,
        });
      } else if (status !== 'cancelled' && status !== 'pending_payment') {
        payments.push({
          id: `demo_bi_pay_${payCounter++}`,
          orderId,
          amountMinor: totalMinor,
          currency: 'INR',
          status: 'succeeded',
          createdAt: orderIso,
        });
      }
    }
  }

  return { orders, payments, returns, users, sellers, listings };
}
