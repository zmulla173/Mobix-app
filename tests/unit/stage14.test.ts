import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  buildProductJsonLd,
  buildWebApplicationJsonLd,
  generateRobotsTxt,
  generateSitemapXml,
  SEO_DEFAULTS,
} from '../../src/config/seo.ts';
import { MOCK_PHONES } from '../../src/data/mockCatalog.ts';

test('T14-01: index.html has valid SEO title, description, OG/Twitter tags, and WebApplication JSON-LD', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');

  assert.ok(SEO_DEFAULTS.title.length >= 30 && SEO_DEFAULTS.title.length <= 60);
  assert.ok(SEO_DEFAULTS.description.length >= 120 && SEO_DEFAULTS.description.length <= 160);

  assert.match(html, /<title>Mobix – Smartphone Marketplace for India \(New &amp; Used\)<\/title>/);
  assert.match(html, /<meta\s+name="description"/);
  assert.match(html, /property="og:type"\s+content="website"/);
  assert.match(html, /property="og:site_name"\s+content="Mobix"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /name="twitter:card"\s+content="summary_large_image"/);
  assert.match(html, /name="twitter:title"/);
  assert.match(html, /name="twitter:description"/);
  assert.match(html, /name="theme-color"\s+content="#000000"/);

  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch, 'Missing JSON-LD script in index.html');
  const parsed = JSON.parse(jsonLdMatch[1]) as Record<string, unknown>;
  assert.equal(parsed['@type'], 'WebApplication');
  assert.equal(parsed.name, 'Mobix');
  assert.equal('aggregateRating' in parsed, false);

  const webApp = buildWebApplicationJsonLd('https://mobix.test');
  assert.equal(webApp.url, 'https://mobix.test');
});

test('T14-02: Product JSON-LD uses real phone data and never fabricates ratings or reviews', () => {
  const sample = MOCK_PHONES[0];
  const jsonLd = buildProductJsonLd(sample, 'https://mobix.test');

  assert.equal(jsonLd['@type'], 'Product');
  assert.equal(jsonLd.name, sample.title);
  assert.equal(jsonLd.sku, sample.id);
  assert.equal('aggregateRating' in jsonLd, false);
  assert.equal('review' in jsonLd, false);

  const offer = jsonLd.offers as Record<string, unknown>;
  assert.equal(offer.price, '78999');
  assert.equal(offer.priceCurrency, 'INR');
  assert.equal(offer.itemCondition, 'https://schema.org/RefurbishedCondition');
  assert.equal(offer.availability, 'https://schema.org/InStock');

  const outOfStock = buildProductJsonLd({ ...sample, stockQty: 0 }, 'https://mobix.test');
  assert.equal(
    (outOfStock.offers as Record<string, unknown>).availability,
    'https://schema.org/OutOfStock'
  );
});

test('T14-03: robots.txt and sitemap.xml block private routes and exclude /deals', () => {
  const robots = fs.readFileSync(path.resolve('public/robots.txt'), 'utf8');
  for (const blocked of ['/admin/', '/api/', '/cart', '/checkout', '/account/']) {
    assert.match(robots, new RegExp(`Disallow:\\s*${blocked}`));
  }
  assert.match(robots, /Sitemap:\s*https:\/\//);

  const sitemap = fs.readFileSync(path.resolve('public/sitemap.xml'), 'utf8');
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.doesNotMatch(sitemap, /\/deals|\/admin|\/cart|\/checkout|\/account/);

  const dynamicSitemap = generateSitemapXml('https://mobix.test', [
    MOCK_PHONES[0],
    { ...MOCK_PHONES[1], status: 'pending_review' },
  ]);
  assert.ok(dynamicSitemap.includes(`/phones/${MOCK_PHONES[0].slug}`));
  assert.equal(dynamicSitemap.includes(`/phones/${MOCK_PHONES[1].slug}`), false);

  assert.equal(generateRobotsTxt('https://mobix.test').includes('https://mobix.test/sitemap.xml'), true);
});

test('T14-04: Accessibility, reduced motion, lazy image perf, and zero phone/battery animation', () => {
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

  const phoneImg = fs.readFileSync(path.resolve('src/components/phones/PhoneImage.tsx'), 'utf8');
  assert.match(phoneImg, /loading="lazy"/);
  assert.match(phoneImg, /decoding="async"/);
  assert.doesNotMatch(phoneImg, /\banimate-|transition-|hover:scale/);

  const battery = fs.readFileSync(path.resolve('src/components/phones/BatteryReadout.tsx'), 'utf8');
  assert.doesNotMatch(battery, /\banimate-|transition-|hover:scale/);

  const pdp = fs.readFileSync(path.resolve('src/pages/public/ProductDetailPage.tsx'), 'utf8');
  assert.match(pdp, /mobix-product-jsonld/);
  assert.doesNotMatch(pdp, /arrives in Stage 4|arrives in Stage 9/);
});
