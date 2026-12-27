# Mobix Test Plan & Verification Report

> **Standards referenced:** ISO/IEC/IEEE 29119 (testing), ISO/IEC 25010 (quality), OWASP ASVS (security). *(Guides only; not formal certification.)*  
> **Rule:** Never mark a test as passed unless it was actually executed.

## Test Levels Across Stages
- **Unit tests** (`tests/unit/`): Pure domain rules, RBAC permissions, money formatting, TBD policy guards, knowledge path isolation, validation schemas.
- **Integration tests** (`tests/integration/`): Added from Stage 5 onward (REST routes, auth/ownership guards, payment verification, DB transactions in Stage 13).
- **Regression tests** (`tests/regression/`): Accumulated each stage; re-run before closing every stage.
- **Chatbot & RAG tests** (Stage 12): Upload approved sample doc -> confirm embedding stored -> ask in-scope question (must cite doc) **and** out-of-scope question (must abstain / not invent).

## Stage 1 Execution Log
Executed: `npm test` (`tsx --test tests/unit/*.test.ts`), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`).

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| T1-01 | `stage1.test.ts` | Role & permission matrix (9+1 roles, least privilege) | PASS | 10 roles verified; guest/buyer/seller/inspector/admin/super_admin/developer boundaries enforced |
| T1-02 | `stage1.test.ts` | Brand & zero-animation contract on phone images & battery | PASS | `#000000`, `#DC2626`, `#FFFFFF`, `dealsPageEnabled=false`, zero image/battery animation flags |
| T1-03 | `stage1.test.ts` | Multi-country INR money formatting | PASS | Default `IN`/`INR`; `4999900` paise formatted to `₹49,999` |
| T1-04 | `stage1.test.ts` | TBD policy placeholder integrity (no invented rules) | PASS | All 13 policy entries marked `TBD` with `null` values |
| T1-05 | `stage1.test.ts` | Knowledge ingestion boundary guard (`knowledge/approved/` only) | PASS | Blocks `docs/`, traversal (`..`), `.json`, `server/`, `.env.example`, empty paths |
| T1-06 | `stage1.test.ts` | Payment payload forbidden-field guard (no card/CVV/PIN) | PASS | Clean payment passes; nested `cardNumber`, `cvv`, `otp` detected |
| T1-07 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Stage 1):** 6/6 unit tests passed, 0 failed, 0 skipped (522 ms). Lint PASS. Build PASS.

## Stage 2 Execution Log
Executed: `npm test` (Stage 1 regression + Stage 2 unit tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`).

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-01 | `stage1.test.ts` | Stage 1 regression suite (`T1-01` to `T1-06`) | PASS | All 6 Stage 1 tests continue to pass |
| T2-01 | `stage2.test.ts` | Navigation map uniqueness & no Deals page | PASS | Unique IDs/paths verified; zero Deals routes/labels |
| T2-02 | `stage2.test.ts` | WCAG 2.2 AA contrast (`>=4.5:1`) for Black/Red/White | PASS | White on `#000000`, Black on `#FFFFFF`, and White on `#DC2626` pass `>=4.5:1` |
| T2-03 | `stage2.test.ts` | Minimum touch target `>=48px` | PASS | `MIN_TOUCH_TARGET_PX >= 48` |
| T2-04 | `stage2.test.ts` | Zero animation on `phone-image` and `battery-info` slots | PASS | Returns `false` regardless of reduced-motion flag |
| T2-05 | `stage2.test.ts` | Opening intro session gating & reduced-motion skip | PASS | Runs once per session; skipped when reduced motion is enabled |
| T2-06 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 2):** 11/11 unit tests passed, 0 failed, 0 skipped (956 ms). Lint PASS. Build PASS.

## Stage 3 Execution Log
Executed: `npm test` (Stage 1 & 2 regression + Stage 3 unit tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`).

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-02 | `stage1.test.ts`, `stage2.test.ts` | Stage 1 & 2 regression (`T1-01`–`T2-05`) | PASS | All 11 prior tests continue to pass |
| T3-01 | `stage3.test.ts` | Mock listings labelled `isMockData` & safe local assets | PASS | 8 listings in INR minor units; zero external placeholder URLs |
| T3-02 | `stage3.test.ts` | Brand, listing type, condition, storage, price cap & search filters | PASS | Exact matches confirmed across all filter axes |
| T3-03 | `stage3.test.ts` | Price ascending / descending sorting | PASS | Strict monotonic ordering verified |
| T3-04 | `stage3.test.ts` | Search autocomplete suggestions | PASS | Deduplicated, limit respected, blank query returns empty |
| T3-05 | `stage3.test.ts` | Wishlist toggle, compare cap (4), recently viewed dedupe | PASS | Cap enforced at 4 items; recency ordering verified |
| T3-06 | `stage3.test.ts` | `MockPhoneRepository` contract compliance | PASS | `list`, `getById`, `getBySlug`, `getSuggestions` verified |
| T3-07 | `stage3.test.ts` | Zero animation/transition classes in `PhoneImage` & `BatteryReadout` | PASS | Static source scan passed |
| T3-08 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 3):** 18/18 unit tests passed, 0 failed, 0 skipped (1618 ms). Lint PASS. Build PASS.

## Stage 4 Execution Log
Executed: `npm test` (Stage 1–3 regression + Stage 4 unit tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`).

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-03 | `stage1–3.test.ts` | Stage 1–3 regression (`T1-01`–`T3-07`) | PASS | All 18 prior tests continue to pass |
| T4-01 | `stage4.test.ts` | Indian PIN code & checkout address validation | PASS | Valid/invalid PINs, mobile, address rules verified |
| T4-02 | `stage4.test.ts` | Checkout stepper guard rules | PASS | Blocks empty cart, invalid address, missing payment mode |
| T4-03 | `stage4.test.ts` | Sell & exchange request validators | PASS | Enforces required specs & minimum expected price |
| T4-04 | `stage4.test.ts` | Registration DPDP explicit consent & password length | PASS | Rejects missing consent; accepts valid registration |
| T4-05 | `stage4.test.ts` | PCI safety scan on `CartCheckoutPage.tsx` | PASS | Zero card number, CVV, expiry, or OTP fields present |
| T4-06 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 4):** 23/23 unit tests passed, 0 failed, 0 skipped (1918 ms). Lint PASS. Build PASS.

## Stage 5 Execution Log
Executed: `npm test` (Stage 1–4 regression + Stage 5 real HTTP tests against `server/app.ts`), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted on port 3000 via `tsx server.ts`.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-04 | `stage1–4.test.ts` | Stage 1–4 regression (`T1-01`–`T4-05`) | PASS | All 23 prior tests continue to pass |
| T5-01 | `stage5.test.ts` | `GET /api/v1/health` + security headers + no secret leak | PASS | `200 OK`, `nosniff`, `Referrer-Policy`, request ID, no `X-Frame-Options` |
| T5-02 | `stage5.test.ts` | `GET /api/v1/openapi.yaml` & `GET /api/v1/docs` | PASS | OpenAPI 3.1 YAML and JSON route directory served |
| T5-03 | `stage5.test.ts` | Unknown `/api/v1/*` route returns JSON `404` | PASS | Includes `code: NOT_FOUND` & `requestId` |
| T5-04 | `stage5.test.ts` | Registered stub route returns structured `501` | PASS | Returns `NOT_IMPLEMENTED` + target stage |
| T5-05 | `stage5.test.ts` | `/api/v1/payments/*` rejects card/CVV/OTP fields | PASS | Returns `400 FORBIDDEN_PAYMENT_FIELDS` |
| T5-06 | `stage5.test.ts` | `/api/v1/knowledge/documents` blocks `/docs/` path | PASS | Returns `400 FORBIDDEN_KNOWLEDGE_PATH` |
| T5-07 | `stage5.test.ts` | Oversized JSON body rejected `413` | PASS | `1mb` cap enforced cleanly |
| T5-08 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 5):** 30/30 tests passed, 0 failed, 0 skipped (2873 ms). Lint PASS. Build PASS.

## Stage 6 Execution Log
Executed: `npm test` (Stage 1–5 regression + Stage 6 security/HTTP tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-05 | `stage1–5.test.ts` | Stage 1–5 regression (`T1-01`–`T5-07`) | PASS | All 30 prior tests continue to pass |
| T6-01 | `stage6.test.ts` | `scrypt` salted password hashing & timing-safe verification | PASS | Distinct salts/hashes; wrong password rejected |
| T6-02 | `stage6.test.ts` | Session token tamper & expiry rejection | PASS | Modified signature and expired token return `null` |
| T6-03 | `stage6.test.ts` | DPDP consent, privilege escalation block, logout revocation | PASS | Client `role: super_admin` ignored; buyer gets `403` on admin routes; logout revokes token (`401`) |
| T6-04 | `stage6.test.ts` | One-time admin bootstrap lock, KYC role upgrade, maintenance & audit log | PASS | Second bootstrap locked (`403`); verified KYC upgrades to `business_seller`; audit log leaks zero secrets |
| T6-05 | `stage6.test.ts` | Sliding-window rate limiter | PASS | Returns `429 TOO_MANY_REQUESTS` when threshold exceeded |
| T6-06 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 6):** 35/35 tests passed, 0 failed, 0 skipped (4301 ms). Lint PASS. Build PASS.

## Stage 7 Execution Log
Executed: `npm test` (Stage 1–6 regression + Stage 7 HTTP/stock-lock tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted. Note: `T5-04` stub assertion updated to `/api/v1/ai/chat` (Stage 11) because Stage 7 implemented `/api/v1/phones`.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-06 | `stage1–6.test.ts` | Stage 1–6 regression (`T1-01`–`T6-05`) | PASS | All 35 prior tests continue to pass |
| T7-01 | `stage7.test.ts` | Public catalog filtering, sorting, pagination, suggestions, banners | PASS | `GET /api/v1/phones`, `/suggestions`, `/banners` verified |
| T7-02 | `stage7.test.ts` | Moderation workflow & cross-seller ownership blocks | PASS | Seller `publishImmediately` ignored; pending hidden (`404`); cross-edit (`403`); self-approve (`403`); reject needs reason (`400`); approve publishes |
| T7-03 | `stage7.test.ts` | Atomic stock lock preventing double-reserve / double-sell | PASS | `tryReserve`, `tryMarkSold`, `releaseHold` verified |
| T7-04 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 7):** 38/38 tests passed, 0 failed, 0 skipped (5076 ms). Lint PASS. Build PASS.

## Stage 8 Execution Log
Executed: `npm test` (Stage 1–7 regression + Stage 8 cart/orders/payments HTTP tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-07 | `stage1–7.test.ts` | Stage 1–7 regression (`T1-01`–`T7-03`) | PASS | All 38 prior tests continue to pass |
| T8-01 | `stage8.test.ts` | Delivery PIN check keeps serviceability & fees `TBD` | PASS | Valid 6-digit PIN returns `isFormatValid: true`, `serviceable: null`, `status: TBD`; invalid returns `false` |
| T8-02 | `stage8.test.ts` | Wishlist & cart isolation and server-computed subtotal | PASS | Unauth `401`, cross-user wishlist isolated, client fake price ignored, `DELETE` removes items |
| T8-03 | `stage8.test.ts` | Reservation hold gated behind `FEATURE_TBD` | PASS | Returns `409 FEATURE_TBD` referencing `TBD-01` |
| T8-04 | `stage8.test.ts` | Server-authoritative order pricing, ownership & card-field block | PASS | Tampered prices/totals ignored; card field `400`; Buyer B `403`; Support `200` |
| T8-05 | `stage8.test.ts` | Double-purchase block & multi-item partial hold rollback | PASS | Second buyer `409`; failed multi-item order leaves first phone `available` |
| T8-06 | `stage8.test.ts` | Payment HMAC verification, pending hold, confirmation & replay block | PASS | Forged sig `400`; `pending` preserves hold; valid HMAC marks `confirmed`/`sold` & clears cart; replay `409` |
| T8-07 | `stage8.test.ts` | Failed payment cancels order & releases stock once | PASS | Restores stock to `available`, blocks repeat release `409`, enables re-order |
| T8-08 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 8):** 45/45 tests passed, 0 failed, 0 skipped (5924 ms). Lint PASS. Build PASS.

## Stage 9 Execution Log
Executed: `npm test` (Stage 1–8 regression + Stage 9 trade-in/post-sale/reports HTTP tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-08 | `stage1–8.test.ts` | Stage 1–8 regression (`T1-01`–`T8-07`) | PASS | All 45 prior tests continue to pass |
| T9-01 | `stage9.test.ts` | Sell estimate `TBD-03`, safe photo URLs & moderation decisions | PASS | Blocks `javascript:` URLs, keeps estimate `null`/`TBD-03`, enforces moderator-only decisions |
| T9-02 | `stage9.test.ts` | Inspector-only exchange inspection & cross-inspector protection | PASS | Buyer/moderator `403`, assigned inspector lock enforced, `final_offer_sent` recorded |
| T9-03 | `stage9.test.ts` | Return ownership, unpaid block, duplicate block & `TBD-06` | PASS | Unpaid `409`, cross-user `403`, duplicate `409`, policy note marked `TBD` |
| T9-04 | `stage9.test.ts` | Verified-purchase reviews & email privacy | PASS | Unpurchased phone `403`, duplicate `409`, email excluded from `authorLabel` |
| T9-05 | `stage9.test.ts` | Support ticket isolation & sensitive-field block | PASS | OTP field `400`, cross-user `403`, support agent `200` |
| T9-06 | `stage9.test.ts` | Admin sales reports (`F13`) computed from live orders | PASS | Buyer `403`, empty state honest (`isEmpty: true`, `0`), excludes unpaid orders, commission `TBD` |
| T9-07 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 9):** 51/51 tests passed, 0 failed, 0 skipped (8472 ms). Lint PASS. Build PASS.

## Stage 10 Execution Log
Executed: `npm test` (Stage 1–9 regression + Stage 10 chatbot UI/safety tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-09 | `stage1–9.test.ts` | Stage 1–9 regression (`T1-01`–`T9-06`) | PASS | All 51 prior tests continue to pass |
| T10-01 | `stage10.test.ts` | Explicit AI disclosure & starter prompts | PASS | Header/notice clearly identify AI and warn against OTP/password/PIN/card; includes human support escalation |
| T10-02 | `stage10.test.ts` | Sensitive-input detector (OTP, password, card, CVV, PIN) | PASS | Blocks secrets without false positives on INR prices or postal PIN codes |
| T10-03 | `stage10.test.ts` | Zero animation on `ChatPhoneCard` & safe rendering in `ChatWidget` | PASS | No animation/transition classes on phone/battery card; zero raw HTML sinks; Confirm/Cancel & support actions present |
| T10-04 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 10):** 54/54 tests passed, 0 failed, 0 skipped (9667 ms). Lint PASS. Build PASS.

## Stage 11 Execution Log
Executed: `npm test` (Stage 1–10 regression + Stage 11 OpenAI adapter/tool-safety tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted. Note: `T5-04` stub check updated to `GET /api/v1/knowledge/documents` (Stage 12).

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-10 | `stage1–10.test.ts` | Stage 1–10 regression (`T1-01`–`T10-03`) | PASS | All 54 prior tests continue to pass |
| T11-01 | `stage11.test.ts` | Server-side sensitive-input block on `/api/v1/ai/chat` | PASS | Rejects OTP, password, card number, and forbidden fields (`400 SENSITIVE_INPUT_BLOCKED`) |
| T11-02 | `stage11.test.ts` | Live-tools fallback when `OPENAI_API_KEY` is unset | PASS | Grounds refurbished budget query accurately; keeps PIN/return `TBD`; blocks guest order leak |
| T11-03 | `stage11.test.ts` | OpenAI Responses API tool loop (`store: false`) | PASS | Mocked OpenAI Responses endpoint confirms Bearer auth, `store: false`, tool round-trip, and pending confirmation without mutating cart |
| T11-04 | `stage11.test.ts` | `/api/v1/ai/confirm` ownership, cancellation & replay protection | PASS | Unauth `401`, cross-user `403`, owner confirm updates cart, replay `409`, cancel leaves wishlist empty |
| T11-05 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative Stage 11):** 58/58 tests passed, 0 failed, 0 skipped (9867 ms). Lint PASS. Build PASS.

## Stage 12 Execution Log
Executed: `npm test` (Stage 1–11 regression + Stage 12 RAG/vector/security tests), `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted. Note: `T5-04` updated to test `notImplementedHandler` directly now that all Stage 5–12 API routes are implemented.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-11 | `stage1–11.test.ts` | Stage 1–11 regression (`T1-01`–`T11-04`) | PASS | All 58 prior tests continue to pass |
| T12-01 | `stage12.test.ts` | Pinecone host SSRF guard & text chunker | PASS | Blocks HTTP, loopback, metadata IP, and non-`pinecone.io` hosts; splits chunks cleanly |
| T12-02 | `stage12.test.ts` | Admin-only RBAC, `/docs/` path block & secret rejection | PASS | Blocked paths `400`, guest `401`, buyer `403`, secret-bearing doc `400 SECRET_DETECTED` |
| T12-03 | `stage12.test.ts` | Mandatory RAG test: upload sample doc -> confirm embedding -> in-scope cited answer -> out-of-scope abstention -> delete | PASS | `sample-buyer-guide.md` chunked & embedded (`128`-dim local fallback); unboxing question cites source; Paris flight question abstains with zero citations; delete removes vectors |
| T12-04 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative):** 61/61 tests passed, 0 failed, 0 skipped (11383 ms). Lint PASS. Build PASS.

## Stage 13 Execution Log
Executed: `ProvisionFirebase` RPC (`steady-minutia-s4flp`, DB `ai-studio-mobix-9a9de392-3288-4619-8fa9-7a4b617b1238`), `npx eslint firestore.rules`, `DeployRules` RPC, `npm test` (Stage 1–12 regression + Stage 13 unit/security tests), `npx tsx --test firestore.rules.test.ts`, `npm run lint` (`tsc --noEmit`), and Vite build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-12 | `stage1–12.test.ts` | Stage 1–12 regression (`T1-01`–`T12-03`) | PASS | All 61 prior tests continue to pass |
| T13-01 | `stage13.test.ts` | `firebase-blueprint.json` 15-collection schema & PCI exclusion | PASS | All 15 paths mapped to entities; zero card/CVV/expiry/PIN/OTP/password fields |
| T13-02 | `stage13.test.ts` | `firestore.rules` Eight Pillars & Phase 5 Red Team audit | PASS | Catch-all deny first, `isValidId`, `email_verified == true` on bootstrapped admin, zero blanket reads, `affectedKeys().hasOnly`, `request.time`, terminal locks, immutable `auditLogs` |
| T13-03 | `stage13.test.ts` | Validation synchronicity & payload sanitizer | PASS | Clamps lengths verbatim to blueprint, strips `data:` base64 blobs, normalizes IDs/slugs & timestamps |
| T13-04 | `stage13.test.ts` | Client SDK `firestoreDatabaseId`, `handleFirestoreError`, Google `signInWithPopup` | PASS | Explicit DB ID passed; zero `firebase-admin` imports; bounded `limit(50)` queries |
| T13-05 | `firestore.rules.test.ts` | Dirty Dozen structural rule checks (`security_spec.md`) | PASS | 3/3 passed (604 ms) |
| T13-06 | `eslint` | `@firebase/eslint-plugin-security-rules` on `firestore.rules` | PASS | Exit 0, 0 errors, 0 warnings |
| T13-07 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative):** 65/65 tests passed (`npm test`, 13211 ms) + 3/3 Dirty Dozen rule checks (604 ms). ESLint PASS. Rules deployed via `DeployRules`. Lint PASS. Build PASS.

## Stage 14 Execution Log
Executed: full regression `npm test` (`stage1–14.test.ts`), `npx tsx --test firestore.rules.test.ts`, `npx eslint firestore.rules`, `npm run lint` (`tsc --noEmit`), and Vite production build (`npm run build`). Dev server restarted.

| ID | Suite | Scope | Result | Notes |
|---|---|---|---|---|
| R1-13 | `stage1–13.test.ts` | Stage 1–13 regression (`T1-01`–`T13-04`) | PASS | All 65 prior tests continue to pass |
| T14-01 | `stage14.test.ts` | `index.html` SEO title (53 chars), description (147 chars), OG/Twitter & `WebApplication` JSON-LD | PASS | Zero fake ratings; valid Schema.org markup |
| T14-02 | `stage14.test.ts` | `buildProductJsonLd` real offer/condition/stock mapping | PASS | Zero fabricated `aggregateRating` or `review` |
| T14-03 | `stage14.test.ts` | `robots.txt` & `sitemap.xml` crawl controls | PASS | Blocks `/admin/`, `/api/`, `/cart`, `/checkout`, `/account/`; excludes `/deals` |
| T14-04 | `stage14.test.ts` | WCAG 2.2 AA, `prefers-reduced-motion`, lazy image perf & zero phone/battery animation | PASS | `:focus-visible`, `loading="lazy"`, `decoding="async"`, zero animations on `PhoneImage` & `BatteryReadout`, stale stage labels removed |
| T14-05 | `firestore.rules.test.ts` & `eslint` | Firestore Dirty Dozen & security-rules lint | PASS | 3/3 rule checks (283 ms); ESLint exit 0 |
| T14-06 | Build & Lint | TypeScript check (`tsc --noEmit`) & Vite production build | PASS | Zero TypeScript errors; build succeeded |

**Totals (Cumulative):** 69/69 tests passed (`npm test`, 9598 ms) + 3/3 Dirty Dozen checks (283 ms). ESLint PASS. Lint PASS. Build PASS.

## Known Issues (Stage 14)
- `public/sitemap.xml` and `public/robots.txt` use placeholder domain `https://mobix.example.in` until your final production domain is confirmed (`[TBD]`).
- Dynamic Firestore Emulator testing (`@firebase/rules-unit-testing`) requires Java/Firebase CLI outside this container.
- The external marketplace `SEO` document referenced in the original prompt was not attached; `docs/seo-strategy.md` documents the implemented baseline.
- Next step: **Stage 15 — Deployment & maintenance**.
