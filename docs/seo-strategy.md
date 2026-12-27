# Mobix SEO, Accessibility & Performance Strategy

> **Status:** Implemented baseline (Stage 14). The external marketplace SEO document referenced in the Master Prompt was not attached; update canonical production domain once confirmed (`[TBD]`).

## 1. Metadata & Social Cards
- `index.html` carries a branded `<title>` (53 chars), actionable `<meta name="description">` (147 chars), `theme-color`, `robots`, OpenGraph (`og:type`, `og:site_name`, `og:title`, `og:description`), and Twitter Card tags (`summary_large_image`).
- Canonical URL (`<link rel="canonical">`) and `og:url` resolve dynamically at runtime from `window.location.origin + window.location.pathname`.
- No Deals page is indexed or linked anywhere.

## 2. Structured Data (JSON-LD)
- Root `index.html`: `Schema.org/WebApplication` (`ShoppingApplication`, `priceCurrency: "INR"`).
- `ProductDetailPage.tsx`: injects real `Schema.org/Product` + `Offer` JSON-LD using `buildProductJsonLd()` from `src/config/seo.ts`.
- **Integrity rule:** Zero fabricated `aggregateRating` or fake `review` entries.

## 3. Crawl Controls
- `public/robots.txt` allows `/` and disallows `/admin/`, `/api/`, `/cart`, `/checkout`, and `/account/`.
- `public/sitemap.xml` lists public marketplace routes (`/`, `/phones`, `/compare`, `/sell`, `/exchange`, `/help`). Replace `https://mobix.example.in` with your final production domain prior to launch.

## 4. Accessibility (WCAG 2.2 AA) & Performance Hygiene
- High-contrast Black (`#000000`), Red (`#DC2626`), White (`#FFFFFF`) palette verified `>= 4.5:1`.
- Minimum touch target `>= 48px`, visible `:focus-visible` outlines, semantic landmarks, single `<h1>` per page.
- `prefers-reduced-motion: reduce` disables all CSS animations globally; opening intro is skippable.
- **Hard constraint:** Zero animation or transitions on `PhoneImage` and `BatteryReadout`.
- `PhoneImage` uses `loading="lazy"` and `decoding="async"` for fast initial render and clean layout stability (`aspect-[4/3]`).
