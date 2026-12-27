import type { PhoneListing } from '../types/domain.ts';

export const SEO_DEFAULTS = {
  siteName: 'Mobix',
  title: 'Mobix – Smartphone Marketplace for India (New & Used)',
  description:
    'Buy, sell, and exchange new, used, and refurbished phones in India with clear condition grades, battery source, seller checks, and warranty details.',
  themeColor: '#000000',
  defaultBaseUrl: 'https://mobix.example.in',
} as const;

export const ROBOTS_DISALLOWED_PATHS = [
  '/admin/',
  '/api/',
  '/cart',
  '/checkout',
  '/account/',
] as const;

export const PUBLIC_SITEMAP_ROUTES = [
  '/',
  '/phones',
  '/compare',
  '/sell',
  '/exchange',
  '/help',
] as const;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mapSchemaCondition(listingType: PhoneListing['listingType']): string {
  switch (listingType) {
    case 'new':
      return 'https://schema.org/NewCondition';
    case 'refurbished':
      return 'https://schema.org/RefurbishedCondition';
    case 'used':
    default:
      return 'https://schema.org/UsedCondition';
  }
}

export function buildWebApplicationJsonLd(baseUrl: string = SEO_DEFAULTS.defaultBaseUrl) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SEO_DEFAULTS.siteName,
    url: baseUrl,
    applicationCategory: 'ShoppingApplication',
    operatingSystem: 'All',
    description: SEO_DEFAULTS.description,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
  };
}

/**
 * Product + Offer JSON-LD built strictly from real listing fields.
 * Never injects fabricated aggregateRating or fake review arrays.
 */
export function buildProductJsonLd(
  phone: PhoneListing,
  baseUrl: string = SEO_DEFAULTS.defaultBaseUrl
) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const primaryMedia = phone.media.find((item) => item.isPrimary) ?? phone.media[0];
  const priceMajor = (phone.price.amountMinor / 100).toFixed(
    phone.price.amountMinor % 100 === 0 ? 0 : 2
  );

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: phone.title,
    brand: {
      '@type': 'Brand',
      name: phone.brand,
    },
    model: phone.model,
    color: phone.color,
    sku: phone.id,
    url: `${cleanBase}/phones/${encodeURIComponent(phone.slug)}`,
    description: `${phone.title} (${phone.listingType}, ${phone.conditionGrade}). ${phone.warranty.summary}`,
    offers: {
      '@type': 'Offer',
      price: priceMajor,
      priceCurrency: phone.price.currency,
      itemCondition: mapSchemaCondition(phone.listingType),
      availability:
        phone.status === 'available' && phone.stockQty > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: phone.seller.displayName,
      },
    },
  };

  if (primaryMedia?.url) {
    schema.image = primaryMedia.url.startsWith('http')
      ? primaryMedia.url
      : `${cleanBase}${primaryMedia.url.startsWith('/') ? '' : '/'}${primaryMedia.url}`;
  }

  return schema;
}

export function generateRobotsTxt(baseUrl: string = SEO_DEFAULTS.defaultBaseUrl): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const lines = [
    'User-agent: *',
    'Allow: /',
    ...ROBOTS_DISALLOWED_PATHS.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${cleanBase}/sitemap.xml`,
    '',
  ];
  return lines.join('\n');
}

export function generateSitemapXml(
  baseUrl: string = SEO_DEFAULTS.defaultBaseUrl,
  phones: readonly PhoneListing[] = []
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const urls = [
    ...PUBLIC_SITEMAP_ROUTES.map((route) => `${cleanBase}${route}`),
    ...phones
      .filter((phone) => phone.status === 'available')
      .map((phone) => `${cleanBase}/phones/${encodeURIComponent(phone.slug)}`),
  ];

  const entries = urls
    .map((loc) => `  <url>\n    <loc>${escapeXml(loc)}</loc>\n  </url>`)
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    '</urlset>',
    '',
  ].join('\n');
}
