# Mobix Database Schema Blueprint (PostgreSQL)

> **Status:** Stage 1 Design (connected in **Stage 13**; Stages 3–12 use repository mock adapters)  
> **Primary target:** PostgreSQL (+ `tsvector` full-text search for v1; optional `pgvector` for Stage 12 if chosen over Pinecone)  
> **ORM note:** Drizzle ORM recommended for native Cloud SQL integration; Prisma schema equivalent can be generated later if migrating.

## 1. Legacy Firestore -> PostgreSQL Mapping
Preserves every entity from attached `05_Database_Document_f082f479.md` while expanding for Mobix requirements:

| Legacy Collection (`GetSetMobiles`) | Mobix PostgreSQL Table | Notes |
|---|---|---|
| `users` | `users` | Expanded to 9 roles + `developer`; `country_code`, `locale`, `consent_at` |
| `phones` | `phone_listings` | Adds `condition_grade`, `listing_type` (new/used/refurb), battery + source, warranty, `search_vector`, `country_code`, `price_minor` |
| `phone_media` | `phone_media` | Ordered gallery, `alt_text`, photo/video |
| `delivery_areas` | `delivery_areas` | `country_code`, `postal_code` (PIN code in India), `is_serviceable` |
| `wishlist` | `wishlist_items` | Composite unique `(user_id, phone_id)` |
| `reservations` | `reservations` | Kept for F05 (`TBD` rules); `expires_at` added |
| `orders` | `orders`, `order_items`, `order_timeline_events` | Supports cart multi-item orders + tracking timeline |
| `payments` | `payments` | Minor units, gateway ref only — **no card number/CVV** |
| `sell_requests` | `sell_requests` | Adds `estimated_price_minor`, moderation notes, IMEI hash |
| `returns` | `return_requests` | Adds inspection notes & refund reference |
| `support_tickets` | `support_tickets`, `ticket_messages` | Threaded buyer/seller/support conversations |
| `maintenance_access` | `maintenance_access` | Kept for F14 (`TBD` policy) |
| *(New in Mobix)* | `seller_verifications`, `cart_items`, `exchange_requests`, `reviews`, `brands`, `banners`, `audit_logs`, `knowledge_documents`, `knowledge_chunks`, `chat_sessions`, `chat_messages` | Covers seller KYC, cart, exchange, reviews, ad banner, auditability, chatbot & RAG |

## 2. Core Table Summary

All IDs are `uuid` PKs. All timestamps are `timestamptz` (UTC). All monetary amounts are `bigint`/`integer` **minor units** (paise for INR) paired with `currency_code char(3)`.

- **`users`**: `id`, `full_name`, `email` (unique), `phone_number` (unique, nullable), `password_hash` (nullable if external auth), `role` (enum), `country_code`, `locale`, `consent_at`, `is_active`, `created_at`, `updated_at`, `deleted_at`
- **`seller_verifications`**: `id`, `user_id` FK, `seller_type` (`individual`/`business`), `business_name`, `kyc_status` (`pending`/`verified`/`rejected`/`needs_info`), `document_refs` (jsonb — private storage keys only), `reviewed_by` FK, `rejection_reason`, `verified_at`
- **`brands`**: `id`, `slug` (unique), `name`, `logo_url`, `is_featured`
- **`phone_listings`**: `id`, `slug` (unique), `seller_id` FK, `brand_id` FK, `model`, `title`, `listing_type` (`new`/`used`/`refurbished`), `condition_grade` (`mint`/`excellent`/`good`/`fair`/`ungraded`), `ram_gb`, `storage_gb`, `color`, `specs_json` (jsonb), `battery_health_pct` (smallint nullable), `battery_source` (`manufacturer_diagnostic`/`inspection_partner`/`seller_declared`/`unverified`), `warranty_summary`, `warranty_months` (nullable — TBD), `price_minor`, `currency_code`, `country_code`, `stock_qty` (integer >= 0), `status` (`draft`/`pending_review`/`available`/`reserved`/`sold`/`rejected`/`archived`), `imei_hash` (nullable), `search_vector` (`tsvector` GIN index), `created_at`, `updated_at`
- **`phone_media`**: `id`, `phone_id` FK, `media_type` (`photo`/`video`), `url`, `alt_text`, `sort_order`, `is_primary`
- **`cart_items`**: `id`, `user_id` FK, `phone_id` FK, `quantity`, `added_at` — unique `(user_id, phone_id)`
- **`wishlist_items`**: `id`, `user_id` FK, `phone_id` FK, `saved_at` — unique `(user_id, phone_id)`
- **`reservations`** *(F05 — TBD)*: `id`, `user_id` FK, `phone_id` FK, `amount_minor`, `currency_code`, `status` (`pending`/`active`/`completed`/`cancelled`/`expired`), `expires_at`, `created_at`
- **`orders`**: `id`, `order_number` (unique), `user_id` FK, `reservation_id` FK nullable, `shipping_address_json` (encrypted/scoped), `postal_code`, `country_code`, `subtotal_minor`, `shipping_minor` (nullable/TBD), `discount_minor`, `total_minor`, `currency_code`, `status` (`pending_payment`/`confirmed`/`packed`/`shipped`/`out_for_delivery`/`delivered`/`cancelled`/`return_requested`/`returned`), `delivered_at`, `created_at`
- **`order_items`**: `id`, `order_id` FK, `phone_id` FK, `unit_price_minor`, `quantity`, `title_snapshot`
- **`order_timeline_events`**: `id`, `order_id` FK, `status`, `note`, `actor_id` FK nullable, `created_at`
- **`payments`**: `id`, `order_id` FK nullable, `reservation_id` FK nullable, `method` (`upi`/`card`/`netbanking`/`test`), `amount_minor`, `currency_code`, `gateway` (`razorpay`/`test_sandbox`), `gateway_order_ref`, `gateway_payment_ref`, `status` (`pending`/`succeeded`/`failed`/`refunded`), `verified_at`, `created_at` *(Strictly NO card number, CVV, expiry, or PIN columns.)*
- **`sell_requests`**: `id`, `seller_id` FK, `brand`, `model`, `ram_gb`, `storage_gb`, `condition_notes`, `battery_health_pct` nullable, `battery_source`, `expected_price_minor`, `estimated_price_minor` nullable, `currency_code`, `photo_urls` (jsonb), `imei_hash` nullable, `status` (`submitted`/`under_review`/`inspection_required`/`approved`/`rejected`), `moderator_note`, `created_phone_id` FK nullable, `created_at`
- **`exchange_requests`**: `id`, `user_id` FK, `target_phone_id` FK nullable, `old_device_json` (jsonb), `estimated_value_minor` nullable, `inspection_partner_id` FK nullable, `inspection_report_json` (jsonb), `final_offer_minor` nullable, `currency_code`, `status` (`estimated`/`scheduled`/`inspected`/`final_offer_sent`/`accepted`/`declined`/`completed`/`cancelled`), `created_at`
- **`return_requests`**: `id`, `order_id` FK, `user_id` FK, `reason`, `status` (`requested`/`under_review`/`accepted`/`rejected`/`pickup_scheduled`/`refunded`), `requested_at`, `resolved_at`, `resolution_note`
- **`reviews`**: `id`, `phone_id` FK, `order_id` FK, `user_id` FK, `rating` (1..5), `comment`, `is_verified_purchase`, `status` (`pending`/`published`/`hidden`), `created_at`
- **`support_tickets`**: `id`, `user_id` FK, `order_id` FK nullable, `subject`, `status` (`open`/`in_progress`/`waiting_user`/`resolved`/`closed`), `assigned_to` FK nullable, `created_at`
- **`ticket_messages`**: `id`, `ticket_id` FK, `sender_id` FK, `body`, `created_at`
- **`banners`**: `id`, `title`, `subtitle`, `image_url`, `target_url`, `banner_type` (`new_arrival`/`new_launch`), `is_active`, `starts_at`, `ends_at`
- **`delivery_areas`**: `country_code`, `postal_code` (PK composite), `is_serviceable`, `eta_label`
- **`maintenance_access`**: `id`, `admin_id` FK, `developer_id` FK, `is_active`, `started_at`, `ended_at`
- **`audit_logs`**: `id`, `actor_id` FK nullable, `actor_role`, `action`, `resource_type`, `resource_id`, `metadata_json`, `ip_hash`, `created_at`
- **`knowledge_documents`**: `id`, `title`, `source_path` (must start with `knowledge/approved/`), `status` (`draft`/`indexed`/`failed`/`deleted`), `vector_provider`, `chunk_count`, `uploaded_by` FK, `created_at`
- **`knowledge_chunks`**: `id`, `document_id` FK, `chunk_index`, `content`, `external_vector_id` nullable, `token_count`
- **`chat_sessions`** & **`chat_messages`**: `session_id`, `user_id` FK nullable, `role` (`user`/`assistant`/`tool`), `content`, `citations_json`, `pending_confirmation_json`, `created_at`

## 3. State Machines

### Phone Listing Status
`draft` -> `pending_review` -> `available` | `rejected`  
`available` -> `reserved` (F05, if enabled) -> `sold`  
`available` -> `sold` (direct purchase)  
`reserved` -> `available` (cancelled / expired)  
`sold` -> `available` (return accepted & re-inspected)

### Exchange Status
`estimated` -> `scheduled` -> `inspected` -> `final_offer_sent` -> `accepted` -> `completed`  
(or `declined` / `cancelled` at any user-controlled gate)

## 4. Access Matrix Summary (Enforced Server-Side)
| Table / Resource | Guest | Buyer | Ind./Bus. Seller | Support | Moderator | Inspector | Admin | Super Admin | Developer |
|---|---|---|---|---|---|---|---|---|---|
| `phone_listings` (available) | Read | Read | Read | Read | Read/Moderate | Read | CRUD | CRUD | No |
| Seller own drafts / `sell_requests` | No | No* | Own CRUD | Read | Moderate | Read | Read/Manage | Full | No |
| `exchange_requests` | No | Own | Own | Read | Read | Assigned Inspect | Manage | Full | No |
| `orders`, `payments`, `return_requests` | No | Own Read/Create | Own Buyer Read | Read | Read | No | Read/Manage | Full | No |
| `support_tickets` | No | Own | Own | Assigned/All Reply | No | No | Full | Full | No |
| `knowledge_documents` | No | No | No | Read | No | No | Upload/Index | Full | No |
| `audit_logs`, role admin | No | No | No | No | No | No | Read logs | Full | No |
| `maintenance_access` | No | No | No | No | No | No | Grant/Revoke | Full | Read own |

*\*Buyers may submit a `sell_request` when allowed by the shared account rule in `01_PRD.md`, or upgrade to Individual Seller role (TBD confirmation).*
