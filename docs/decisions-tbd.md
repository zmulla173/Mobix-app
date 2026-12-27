# Mobix Decisions, Conflicts & TBD Register

> **Last updated:** Stage 1  
> **Rule:** Nothing listed as `TBD` below may be invented in code, copy, or pricing logic until explicitly decided by the project owner.

## 1. Missing Attached Documents
The Master Prompt references documents that were **not attached** in this workspace:
- Marketplace `README` (attached file is `index_e8bf0642.md`)
- Marketplace **`SEO`** document -> placeholder created at `docs/seo-strategy.md`
- **AI Chatbot pack (`00` to `08`)** -> Stages 10–12 remain gated on final confirmation or revised specs

## 2. Conflicts Found (Master Prompt vs. Attached GetSetMobiles Docs)

| ID | Topic | Master Prompt | Attached Docs (`GetSetMobiles`) | Current Stage 1 Decision |
|---|---|---|---|---|
| C01 | App Name | Mobix (red `x`) | GetSetMobiles | **Mobix** supersedes old name |
| C02 | Platform | Web app (Next.js/React/TS/Tailwind) | Android (Kotlin/Jetpack Compose) | Web app |
| C03 | Frontend Runtime | Next.js | Jetpack Compose | **Environment adaptation:** Vite 8 + React 19 + TS + Tailwind v4 (Next.js unavailable in this single-port runtime) |
| C04 | Backend Runtime | NestJS (REST + OpenAPI) | Firebase Cloud Functions | **Environment adaptation:** Express 4 (`server.ts`) structured in NestJS-style modules + OpenAPI 3.1 (separate NestJS process unavailable on port 3000) |
| C05 | Database & ORM | PostgreSQL + Prisma (+ PG search) | Cloud Firestore | Schema designed for **PostgreSQL** (+ PG full-text search). **Drizzle ORM** recommended for native Cloud SQL setup here; Prisma remains a documented alternative. **Not connected until Stage 13.** |
| C06 | AI & RAG | OpenAI Responses API + Pinecone | None (F11 tickets only) | Provider-agnostic adapter planned for Stages 11–12. OpenAI/Pinecone need user secrets; Gemini + `pgvector` is built-in alternative. |
| C07 | Visual Identity | Black / Red `#DC2626` / White, black sidebar | Blue `#2563EB` / Orange `#C2410C` / Purple `#5B21B6` / Teal `#0F766E` | **Master Prompt overrides docs on appearance** |
| C08 | Photo Motion | **No animation on phone images or battery info** | Card photo expands on open | **Master Prompt wins** — zero image/battery animation |
| C09 | User Roles | 9 roles | 3 roles (`user`, `admin`, `developer`) | Support all 9 roles + optional `developer` role for F14 |
| C10 | Security Standard | OWASP ASVS | OWASP MASVS | **OWASP ASVS** (web app) |
| C11 | Geography | India (INR) first, multi-country later | India only | `country_code`, `currency_code`, `locale` included in schema from Stage 1 |

## 3. Open Business Rules (`TBD` — Never Invented)

| ID | Feature | Open Question | Code Status (`src/config/policies.ts`) |
|---|---|---|---|
| TBD-01 | Reservation (F05) | Keep Rs 500 reservation? Is Rs 500 refundable on cancel? Adjusted into final price? Hold duration? | `TBD` feature flag & `null` values |
| TBD-02 | Selling (F08) | IMEI/ownership verification steps? Who sets final price? How & when is seller paid? | `TBD` |
| TBD-03 | Price Estimate | Pricing formula / depreciation model for sell & exchange estimates? | `TBD` (no fake formula; Stage 9 will expose configurable rule slot) |
| TBD-04 | Exchange | Inspection checklist, doorstep vs pickup, re-quote rejection flow, payout timing? | `TBD` |
| TBD-05 | Delivery (F09) | Keep 2–3 day PIN check? Eligible PIN codes, courier partner, shipping fee? | `TBD` |
| TBD-06 | Returns (F10) | Keep 24-hr return window? When does timer start (delivery confirmation)? Return conditions & refund timeline? | `TBD` |
| TBD-07 | Warranty | Warranty duration, coverage exclusions, and provider (Mobix vs manufacturer vs seller)? | `TBD` |
| TBD-08 | Battery Source | Allowed source labels & verification proof requirements? | `TBD` (typed as extensible enum with `UNVERIFIED` default) |
| TBD-09 | Fees & Commission | Listing fee, marketplace commission, payment gateway fee split? | `TBD` |
| TBD-10 | Seller KYC | Required verification documents for individual vs business sellers? | `TBD` |
| TBD-11 | Support (F11) | Support channels (chat/call/email), operating hours, SLA? | `TBD` |
| TBD-12 | Sales Reports (F13) | Keep weekly & monthly admin sales reports? Export formats? | `TBD` flag enabled in schema/API spec |
| TBD-13 | Maintenance (F14) | Keep developer maintenance mode (M01/M02)? Are in-flight orders/payments blocked? | `TBD` flag enabled in schema/API spec |
| TBD-14 | Payments | Live Razorpay account credentials & refund webhook contract? | Test mode only until credentials supplied |
| TBD-15 | AI & Vector Vendor | Confirm OpenAI Responses API + Pinecone (user secrets) vs Gemini + `pgvector`? | Adapter interface only until Stage 11 |
| TBD-16 | Database Provider | Confirm Cloud SQL PostgreSQL + Drizzle vs Cloud Firestore vs external Postgres + Prisma? | Mock repositories until Stage 13 |
