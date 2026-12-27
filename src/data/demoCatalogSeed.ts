import type { CountryCode, ListingType, ConditionGrade, PhoneListing } from '../types/domain.ts';

/**
 * Expanded DEMO smartphone dataset covering all 9 requested brands:
 * Apple, Samsung, OnePlus, Xiaomi, Google Pixel, Vivo, Oppo, Realme, Motorola
 * across New, Used, and Refurbished categories.
 *
 * IMPORTANT: Every record here is explicitly flagged as DEMO data (isMockData: true)
 * and uses clearly identified demo seller names and local studio images.
 * Stored separately in Firestore collection `demoListings` — never mixed into real `phones`.
 */

const IMG_TITANIUM = '/src/assets/images/phone_flagship_titanium_1798011279019.jpg';
const IMG_OBSIDIAN = '/src/assets/images/phone_flagship_obsidian_1798011279318.jpg';
const IMG_CRIMSON = '/src/assets/images/phone_pro_crimson_1798011278154.jpg';
const IMG_SILVER = '/src/assets/images/phone_minimal_silver_1798011278709.jpg';
const IMG_GRAPHITE = '/src/assets/images/phone_compact_graphite_1798011280854.jpg';

export const MARKETPLACE_BRANDS = [
  'Apple',
  'Samsung',
  'OnePlus',
  'Xiaomi',
  'Google Pixel',
  'Vivo',
  'Oppo',
  'Realme',
  'Motorola',
] as const;

export interface DemoListingSeedItem {
  id: string;
  slug: string;
  brand: string;
  model: string;
  variant: string;
  title: string;
  listingType: ListingType;
  conditionGrade: ConditionGrade;
  ramGb: number;
  storageGb: number;
  color: string;
  displaySpec: string;
  processor: string;
  cameraSpec: string;
  batteryCapacityMah: number;
  batteryHealthPct: number | null;
  batterySource: PhoneListing['battery']['source'];
  os: string;
  network: string;
  priceInr: number;
  originalPriceInr: number | null;
  isNegotiable: boolean;
  sellerType: 'business' | 'individual';
  sellerName: string;
  sellerLocation: string;
  deliveryMode: 'pickup' | 'delivery' | 'both';
  stockQty: number;
  description: string;
  imageUrl: string;
  imageAlt: string;
  countryCode: CountryCode;
  isActive: boolean;
  createdAt: string;
}

export const DEMO_CATALOG_SEED: readonly DemoListingSeedItem[] = [
  {
    id: 'demo_apple_15pro_256',
    slug: 'demo-apple-iphone-15-pro-256',
    brand: 'Apple',
    model: 'iPhone 15 Pro',
    variant: '8GB / 256GB · Natural Titanium',
    title: 'Apple iPhone 15 Pro (8GB / 256GB)',
    listingType: 'refurbished',
    conditionGrade: 'mint',
    ramGb: 8,
    storageGb: 256,
    color: 'Natural Titanium',
    displaySpec: '6.1" Super Retina XDR OLED 120Hz',
    processor: 'Apple A17 Pro',
    cameraSpec: '48MP + 12MP + 12MP Triple Rear',
    batteryCapacityMah: 3274,
    batteryHealthPct: 94,
    batterySource: 'inspection_partner',
    os: 'iOS',
    network: '5G Dual SIM (Nano + eSIM)',
    priceInr: 78999,
    originalPriceInr: 134900,
    isNegotiable: false,
    sellerType: 'business',
    sellerName: 'Demo Mobile Hub Mumbai',
    sellerLocation: 'Mumbai, Maharashtra',
    deliveryMode: 'both',
    stockQty: 4,
    description: 'DEMO listing: Refurbished flagship unit inspected for display, cameras, and ports. Sample pricing only.',
    imageUrl: IMG_TITANIUM,
    imageAlt: 'Natural titanium smartphone rear triple camera studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-10T10:00:00Z',
  },
  {
    id: 'demo_samsung_s24u_256',
    slug: 'demo-samsung-galaxy-s24-ultra-256',
    brand: 'Samsung',
    model: 'Galaxy S24 Ultra',
    variant: '12GB / 256GB · Brushed Silver',
    title: 'Samsung Galaxy S24 Ultra (12GB / 256GB)',
    listingType: 'new',
    conditionGrade: 'mint',
    ramGb: 12,
    storageGb: 256,
    color: 'Brushed Silver',
    displaySpec: '6.8" Dynamic AMOLED 2X 120Hz',
    processor: 'Snapdragon 8 Gen 3',
    cameraSpec: '200MP + 50MP + 12MP + 10MP Quad',
    batteryCapacityMah: 5000,
    batteryHealthPct: 100,
    batterySource: 'manufacturer_diagnostic',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 104999,
    originalPriceInr: 129999,
    isNegotiable: false,
    sellerType: 'business',
    sellerName: 'Demo Tech Retail Bengaluru',
    sellerLocation: 'Bengaluru, Karnataka',
    deliveryMode: 'delivery',
    stockQty: 6,
    description: 'DEMO listing: Sealed-box sample record illustrating a professional retail store listing.',
    imageUrl: IMG_SILVER,
    imageAlt: 'Brushed silver flagship smartphone studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-11T09:00:00Z',
  },
  {
    id: 'demo_oneplus_12_256',
    slug: 'demo-oneplus-12-256',
    brand: 'OnePlus',
    model: 'OnePlus 12',
    variant: '12GB / 256GB · Matte Graphite',
    title: 'OnePlus 12 (12GB / 256GB)',
    listingType: 'new',
    conditionGrade: 'mint',
    ramGb: 12,
    storageGb: 256,
    color: 'Matte Graphite',
    displaySpec: '6.82" LTPO AMOLED 120Hz',
    processor: 'Snapdragon 8 Gen 3',
    cameraSpec: '50MP + 64MP + 48MP Triple Rear',
    batteryCapacityMah: 5400,
    batteryHealthPct: 100,
    batterySource: 'manufacturer_diagnostic',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 59999,
    originalPriceInr: 64999,
    isNegotiable: false,
    sellerType: 'business',
    sellerName: 'Demo Mobile Hub Mumbai',
    sellerLocation: 'Mumbai, Maharashtra',
    deliveryMode: 'both',
    stockQty: 5,
    description: 'DEMO listing: High-refresh flagship sample for testing brand and storage filters.',
    imageUrl: IMG_GRAPHITE,
    imageAlt: 'Matte graphite smartphone circular camera module view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-12T08:30:00Z',
  },
  {
    id: 'demo_xiaomi_14_512',
    slug: 'demo-xiaomi-14-512',
    brand: 'Xiaomi',
    model: 'Xiaomi 14',
    variant: '12GB / 512GB · Graphite Black',
    title: 'Xiaomi 14 (12GB / 512GB)',
    listingType: 'refurbished',
    conditionGrade: 'excellent',
    ramGb: 12,
    storageGb: 512,
    color: 'Graphite Black',
    displaySpec: '6.36" LTPO OLED 120Hz',
    processor: 'Snapdragon 8 Gen 3',
    cameraSpec: '50MP Triple Leica Rear',
    batteryCapacityMah: 4610,
    batteryHealthPct: 92,
    batterySource: 'inspection_partner',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 47999,
    originalPriceInr: 69999,
    isNegotiable: true,
    sellerType: 'business',
    sellerName: 'Demo SmartCare Delhi',
    sellerLocation: 'New Delhi, Delhi',
    deliveryMode: 'both',
    stockQty: 3,
    description: 'DEMO listing: Refurbished compact flagship with 512GB storage. Sample data only.',
    imageUrl: IMG_GRAPHITE,
    imageAlt: 'Graphite black compact smartphone studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-13T11:15:00Z',
  },
  {
    id: 'demo_pixel_8pro_128',
    slug: 'demo-google-pixel-8-pro-128',
    brand: 'Google Pixel',
    model: 'Pixel 8 Pro',
    variant: '12GB / 128GB · Obsidian',
    title: 'Google Pixel 8 Pro (12GB / 128GB)',
    listingType: 'used',
    conditionGrade: 'excellent',
    ramGb: 12,
    storageGb: 128,
    color: 'Obsidian',
    displaySpec: '6.7" LTPO OLED 120Hz',
    processor: 'Google Tensor G3',
    cameraSpec: '50MP + 48MP + 48MP Triple Rear',
    batteryCapacityMah: 5050,
    batteryHealthPct: 90,
    batterySource: 'seller_declared',
    os: 'Android',
    network: '5G Dual SIM (Nano + eSIM)',
    priceInr: 52499,
    originalPriceInr: 106999,
    isNegotiable: true,
    sellerType: 'individual',
    sellerName: 'Demo Seller — Rohan K.',
    sellerLocation: 'Pune, Maharashtra',
    deliveryMode: 'pickup',
    stockQty: 1,
    description: 'DEMO listing: Sample personal smartphone sold by an individual owner with box and cable.',
    imageUrl: IMG_OBSIDIAN,
    imageAlt: 'Obsidian black smartphone horizontal camera bar view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-14T12:00:00Z',
  },
  {
    id: 'demo_vivo_x100_256',
    slug: 'demo-vivo-x100-256',
    brand: 'Vivo',
    model: 'X100 5G',
    variant: '12GB / 256GB · Crimson Glass',
    title: 'Vivo X100 5G (12GB / 256GB)',
    listingType: 'new',
    conditionGrade: 'mint',
    ramGb: 12,
    storageGb: 256,
    color: 'Crimson Red',
    displaySpec: '6.78" AMOLED 120Hz',
    processor: 'MediaTek Dimensity 9300',
    cameraSpec: '50MP + 50MP + 64MP ZEISS Triple',
    batteryCapacityMah: 5000,
    batteryHealthPct: 100,
    batterySource: 'manufacturer_diagnostic',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 57999,
    originalPriceInr: 63999,
    isNegotiable: false,
    sellerType: 'business',
    sellerName: 'Demo Tech Retail Bengaluru',
    sellerLocation: 'Bengaluru, Karnataka',
    deliveryMode: 'delivery',
    stockQty: 3,
    description: 'DEMO listing: Sample Vivo flagship listing demonstrating multi-brand catalog support.',
    imageUrl: IMG_CRIMSON,
    imageAlt: 'Crimson red glass smartphone rear camera studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-15T14:20:00Z',
  },
  {
    id: 'demo_oppo_reno12_256',
    slug: 'demo-oppo-reno-12-pro-256',
    brand: 'Oppo',
    model: 'Reno 12 Pro 5G',
    variant: '12GB / 256GB · Brushed Silver',
    title: 'Oppo Reno 12 Pro 5G (12GB / 256GB)',
    listingType: 'refurbished',
    conditionGrade: 'good',
    ramGb: 12,
    storageGb: 256,
    color: 'Brushed Silver',
    displaySpec: '6.7" Quad-Curved AMOLED 120Hz',
    processor: 'Dimensity 7300-Energy',
    cameraSpec: '50MP + 50MP + 8MP Triple Rear',
    batteryCapacityMah: 5000,
    batteryHealthPct: 91,
    batterySource: 'inspection_partner',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 28999,
    originalPriceInr: 36999,
    isNegotiable: true,
    sellerType: 'business',
    sellerName: 'Demo SmartCare Delhi',
    sellerLocation: 'New Delhi, Delhi',
    deliveryMode: 'both',
    stockQty: 5,
    description: 'DEMO listing: Mid-range refurbished sample unit for testing price and location filters.',
    imageUrl: IMG_SILVER,
    imageAlt: 'Silver minimalist smartphone studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-16T10:45:00Z',
  },
  {
    id: 'demo_realme_gt6_256',
    slug: 'demo-realme-gt-6-256',
    brand: 'Realme',
    model: 'GT 6 5G',
    variant: '8GB / 256GB · Natural Titanium',
    title: 'Realme GT 6 5G (8GB / 256GB)',
    listingType: 'used',
    conditionGrade: 'excellent',
    ramGb: 8,
    storageGb: 256,
    color: 'Natural Titanium',
    displaySpec: '6.78" LTPO AMOLED 120Hz',
    processor: 'Snapdragon 8s Gen 3',
    cameraSpec: '50MP + 50MP + 8MP Triple Rear',
    batteryCapacityMah: 5500,
    batteryHealthPct: 95,
    batterySource: 'seller_declared',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 29999,
    originalPriceInr: 40999,
    isNegotiable: true,
    sellerType: 'individual',
    sellerName: 'Demo Seller — Meera S.',
    sellerLocation: 'Hyderabad, Telangana',
    deliveryMode: 'both',
    stockQty: 1,
    description: 'DEMO listing: Sample personal phone with high-capacity battery listed by an individual seller.',
    imageUrl: IMG_TITANIUM,
    imageAlt: 'Titanium finish smartphone rear camera studio view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-17T16:10:00Z',
  },
  {
    id: 'demo_moto_edge50_256',
    slug: 'demo-motorola-edge-50-ultra-512',
    brand: 'Motorola',
    model: 'Edge 50 Ultra',
    variant: '12GB / 512GB · Obsidian',
    title: 'Motorola Edge 50 Ultra (12GB / 512GB)',
    listingType: 'used',
    conditionGrade: 'good',
    ramGb: 12,
    storageGb: 512,
    color: 'Obsidian',
    displaySpec: '6.7" pOLED 144Hz',
    processor: 'Snapdragon 8s Gen 3',
    cameraSpec: '50MP + 64MP + 50MP Triple Rear',
    batteryCapacityMah: 4500,
    batteryHealthPct: 89,
    batterySource: 'seller_declared',
    os: 'Android',
    network: '5G Dual SIM',
    priceInr: 36499,
    originalPriceInr: 59999,
    isNegotiable: true,
    sellerType: 'individual',
    sellerName: 'Demo Seller — Arjun P.',
    sellerLocation: 'Chennai, Tamil Nadu',
    deliveryMode: 'pickup',
    stockQty: 1,
    description: 'DEMO listing: Sample Motorola listing with 144Hz pOLED display and 512GB storage.',
    imageUrl: IMG_OBSIDIAN,
    imageAlt: 'Matte obsidian smartphone studio product view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-18T13:30:00Z',
  },
  {
    id: 'demo_apple_14_128',
    slug: 'demo-apple-iphone-14-128',
    brand: 'Apple',
    model: 'iPhone 14',
    variant: '6GB / 128GB · Crimson Red',
    title: 'Apple iPhone 14 (6GB / 128GB)',
    listingType: 'refurbished',
    conditionGrade: 'good',
    ramGb: 6,
    storageGb: 128,
    color: 'Crimson Red',
    displaySpec: '6.1" Super Retina XDR OLED 60Hz',
    processor: 'Apple A15 Bionic',
    cameraSpec: '12MP + 12MP Dual Rear',
    batteryCapacityMah: 3279,
    batteryHealthPct: 87,
    batterySource: 'inspection_partner',
    os: 'iOS',
    network: '5G Dual SIM',
    priceInr: 41999,
    originalPriceInr: 69900,
    isNegotiable: false,
    sellerType: 'business',
    sellerName: 'Demo Mobile Hub Mumbai',
    sellerLocation: 'Mumbai, Maharashtra',
    deliveryMode: 'both',
    stockQty: 3,
    description: 'DEMO listing: Refurbished compact iPhone sample with verified battery test source.',
    imageUrl: IMG_CRIMSON,
    imageAlt: 'Deep crimson red smartphone dual camera view',
    countryCode: 'IN',
    isActive: true,
    createdAt: '2026-12-19T11:00:00Z',
  },
];

export function demoItemToPhoneListing(
  item: DemoListingSeedItem & { mediaUrls?: string[]; demoSellerId?: string }
): PhoneListing {
  const allUrls =
    Array.isArray(item.mediaUrls) && item.mediaUrls.length > 0
      ? item.mediaUrls
      : item.imageUrl
        ? [item.imageUrl]
        : [];
  const sellerId =
    item.demoSellerId && item.demoSellerId !== 'demo_seed'
      ? item.demoSellerId
      : `demo_${item.sellerType}_${item.brand.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  return {
    id: item.id,
    slug: item.slug,
    brand: item.brand,
    model: item.model,
    title: item.title,
    variant: item.variant,
    description: item.description,
    listingType: item.listingType,
    conditionGrade: item.conditionGrade,
    ramGb: item.ramGb,
    storageGb: item.storageGb,
    color: item.color,
    specs: {
      Display: item.displaySpec,
      Processor: item.processor,
      Camera: item.cameraSpec,
      Battery: `${item.batteryCapacityMah} mAh`,
      Network: item.network,
      OS: item.os,
    },
    battery: {
      healthPct: item.batteryHealthPct,
      source: item.batterySource,
      verifiedAt: item.batterySource === 'inspection_partner' ? item.createdAt : null,
    },
    warranty: {
      durationMonths: item.listingType === 'new' ? 12 : null,
      provider: item.listingType === 'new' ? 'manufacturer' : 'tbd',
      summary:
        item.listingType === 'new'
          ? 'Manufacturer warranty (DEMO sample)'
          : 'Warranty terms [TBD] (DEMO sample)',
    },
    price: {
      amountMinor: Math.round(item.priceInr * 100),
      currency: 'INR',
    },
    originalPriceMinor: item.originalPriceInr ? Math.round(item.originalPriceInr * 100) : null,
    isNegotiable: item.isNegotiable,
    batteryCapacityMah: item.batteryCapacityMah,
    location: item.sellerLocation,
    deliveryMode: item.deliveryMode,
    countryCode: item.countryCode,
    stockQty: item.stockQty,
    status: item.isActive ? 'available' : 'archived',
    seller: {
      id: sellerId,
      displayName: item.sellerName.includes('DEMO')
        ? item.sellerName
        : `${item.sellerName} (DEMO)`,
      sellerType: item.sellerType,
      isVerified: item.sellerType === 'business',
    },
    media:
      allUrls.length > 0
        ? allUrls.map((url, index) => ({
            id: `${item.id}_img_${index + 1}`,
            phoneId: item.id,
            mediaType: 'photo' as const,
            url,
            altText: item.imageAlt,
            sortOrder: index,
            isPrimary: index === 0,
          }))
        : [
            {
              id: `${item.id}_img_1`,
              phoneId: item.id,
              mediaType: 'photo' as const,
              url: item.imageUrl,
              altText: item.imageAlt,
              sortOrder: 0,
              isPrimary: true,
            },
          ],
    isMockData: true,
    isDemo: true,
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
  };
}
