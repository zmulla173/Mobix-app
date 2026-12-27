# Mobix System Architecture

> **Status:** Stage 1 Blueprint (no runtime database or live AI wired yet)  
> **Reference standard:** ISO/IEC/IEEE 42010, OWASP ASVS, DPDP Act 2023 (India), PCI DSS.

## 1. Architectural Style
Mobix uses a **single-port modular monolith** compatible with this workspace runtime (port `3000`):

```text
Browser (React 19 + Vite 8 + Tailwind CSS v4)
   │  HTTPS REST (/api/v1/*) + JSON
   ▼
Express 4 Server (server.ts — NestJS-style domain modules)
   ├── Middleware: Security Headers, Auth, RBAC (9+1 roles), Ownership, Rate Limit, Audit Log, Zod Validation
   ├── Modules:
   │     ├── auth            (register, login, sessions, seller KYC, DPDP consent)
   │     ├── catalog         (phones, brands, media, PG full-text search, suggestions)
   │     ├── moderation      (sell submissions, listing approval queue)
   │     ├── cart-orders     (cart, reservations [TBD], checkout, orders, tracking)
   │     ├── payments        (test-mode adapter, server verification, webhooks, refunds)
   │     ├── trade-in        (sell estimate [TBD], exchange estimate -> inspect -> offer)
   │     ├── post-sale       (returns [TBD], reviews, support tickets, sales reports)
   │     ├── maintenance     (maintenance flag, developer access grant [TBD])
   │     ├── ai              (server-side LLM + safe read/confirmation-gated tools)
   │     └── knowledge       (approved help docs ONLY -> chunk -> embed -> vector search)
   └── Data Layer (Repository Interfaces — Stage 13 swaps adapter)
         ├── Stages 3–12: Labelled in-memory mock repositories
         └── Stage 13:    PostgreSQL (Cloud SQL + Drizzle recommended; Prisma alt.)
```

## 2. Environment Adaptation Notes
- **Next.js -> Vite + React SPA:** This environment serves a Vite + Express app on port 3000. SEO metadata/OpenGraph/JSON-LD are managed in `index.html` + server-side meta injection where needed in Stage 14.
- **NestJS -> NestJS-style Express modules:** Each domain module is isolated into `controller`, `service`, `validator`, and `routes` files so migration to standalone NestJS later is straightforward if desired.
- **Repository Pattern:** UI and domain services depend only on `src/types/repositories.ts` interfaces so swapping mock stores -> PostgreSQL in Stage 13 does not alter business logic or UI screens.

## 3. Multi-Country Expansion Design
Launching first in India (`IN` / `INR` / `en-IN`), while keeping core tables region-aware:
- Money is always stored in **minor currency units (integer paise/cents)** + ISO 4217 `currency_code` (never floating point).
- Listings, delivery areas, tax fields, and policies carry `country_code` (ISO 3166-1 alpha-2).
- Locale formatting is centralized in `src/config/regions.ts`.

## 4. Security & Privacy Boundaries
1. **Secrets:** All API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `PINECONE_API_KEY`, `RAZORPAY_KEY_SECRET`, `DATABASE_URL`, `SESSION_SECRET`) exist **only** in server environment variables; never exposed via `VITE_*` or Git.
2. **Auth & RBAC:** Server checks role AND resource ownership on every protected endpoint (never trusts client-sent roles, prices, or statuses).
3. **Payments (PCI DSS):** Mobix never accepts, logs, or stores raw card numbers, CVVs, or UPI PINs. Order confirmation happens strictly after server-side gateway verification.
4. **Concurrency & Reliability (ISO 25010):** Phone reservation/purchase transitions use atomic locks/transactions so one unique device can never be reserved or sold twice.
5. **DPDP Act 2023 (India):** Account creation captures explicit `consent_at` timestamp; users can view, update, and request deletion of personal data.
6. **AI Safety & RAG Isolation:**
   - The AI assistant runs **strictly server-side**.
   - Live facts (prices, stock, orders) come exclusively from authenticated internal service calls, never vector search or model memory.
   - Knowledge ingestion uses an explicit allowlist: **`knowledge/approved/` ONLY**. Internal files (`docs/`, `server/`, `src/`, `.env*`) are hard-blocked at the code level.
   - Every mutating AI tool requires explicit user confirmation before execution.

## 5. Key Data Flows

### Purchase & Payment Verification
1. Client sends `phoneId`, `addressId` / PIN code (never price).
2. Server checks availability & atomically holds phone.
3. Server computes authoritative total from DB + policy config and creates payment order (test mode in Stage 8).
4. Client completes payment with gateway (no card/CVV touches Mobix servers).
5. Server verifies payment signature/status -> marks order `CONFIRMED` and phone `SOLD` (or releases phone on failure/expiry).

### Selling & Exchange
1. Seller submits device specs, photos, IMEI (hashed/masked in logs), and expected price.
2. Moderator / Admin reviews (and Inspection Partner updates inspection findings for exchange).
3. Approved device moves to final offer / public listing; rejected submission records reason.

### AI Assistant Tool & RAG Flow
1. User sends chat message -> server classifies intent.
2. Help/policy questions -> query approved vector index (cite source doc; abstain if outside content).
3. Product/order questions -> invoke live backend read tools (enforcing user's auth scope).
4. Action requests -> return a `confirmation_required` payload; execute only after user clicks **Confirm**.
