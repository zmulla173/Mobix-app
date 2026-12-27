# Mobix Firestore Security Specification (Phase 0 TDD)

> Companion to `firebase-blueprint.json` and `firestore.rules`. Follows the Eight Pillars of Hardened Rules.

## 1. Data Invariants
1. **Default-deny root:** Any path not explicitly matched is denied for both reads and writes.
2. **Path & ID integrity:** Single-document reads, creates, updates, and deletes require `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). `list` rules never apply `isValidId()` to collection IDs.
3. **Verified identity:** Every client write requires `request.auth != null && request.auth.token.email_verified == true`. Bootstrapped admin email checks (`zmulla173@gmail.com`) MUST also require `email_verified == true`.
4. **No privilege escalation:** Users creating `/users/{userId}` can ONLY set `role == 'buyer'`. Users cannot self-assign `admin`, `super_admin`, `moderator`, or write `/admins/{uid}`.
5. **PII isolation:** `/users/{userId}`, `/orders/{orderId}`, `/payments/{paymentId}`, `/sellRequests/{requestId}`, `/exchanges/{exchangeId}`, `/returns/{returnId}`, `/supportTickets/{ticketId}`, and `/enquiries/{enquiryId}` restrict both `get` and `list` to owner/participant or `isAdmin()`.
6. **Public catalog safety & approved sellers:** `/phones/{phoneId}` exposes only `status == 'available'` documents publicly. Seller submissions require an approved seller account (`users/{uid}.role` in `['individual_seller', 'business_seller']` or `sellerProfiles/{uid}.approvalStatus == 'approved'`), must set `seller.id == sellerId`, and start as `'draft'` or `'pending_review'`.
7. **Master Gate relational sync & atomic enquiries:** `/users/{userId}/wishlist/{phoneId}` and `/users/{userId}/cart/{phoneId}` verify `exists(/databases/$(database)/documents/users/$(userId))` and `exists(/databases/$(database)/documents/phones/$(phoneId))`. `/enquiries/{enquiryId}/messages/{messageId}` enforces Master Gate participant checks and atomic batch sync (`getAfter` on parent `/enquiries/{enquiryId}`) with append-only immutability (`allow update, delete: if false;`).
8. **Server-authoritative orders/payments & verified-purchase checks:** Client `create` on `/orders/{orderId}` and `/payments/{paymentId}` is denied (`allow create: if false;`). `/returns/{returnId}` and `/reviews/{reviewId}` verify referenced order ownership AND paid/fulfilled order status (`['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered']`).
9. **Immutability & strict timestamps:** `createdAt == request.time` on create; `updatedAt == request.time` on update; owner/user/seller/createdAt fields are immutable after create.
10. **Terminal state locking:** Completed/cancelled/rejected/closed records cannot be updated by non-admins.
11. **PCI DSS hygiene:** `/payments/{paymentId}` and `/orders/{orderId}` use strict `hasOnly()` allowlists excluding `cardNumber`, `cvv`, `expiry`, `pin`, `otp`, `upiPin`, and `password`.
12. **Bounded collections & append-only audit trail:** Every string field enforces `.size()`, bounded arrays enforce `.size() <= MAX` plus first-element checks, and `/auditLogs/{logId}` allows admin create only (`allow update, delete: if false;`).

## 2. The "Dirty Dozen" Adversarial Payloads
Each payload below MUST return `PERMISSION_DENIED`:

1. **ID Poisoning:** `PUT /phones/` with 1,500-char ID or `../../etc/passwd` → denied by `isValidId(phoneId)`.
2. **Self-Assigned Admin on Signup:** `POST /users/{uid}` with `{ "role": "super_admin", ... }` → denied because `incoming().role == 'buyer'` required for non-admins.
3. **Role Escalation Update:** `PATCH /users/{uid}` with `{ "role": "admin" }` → denied by `affectedKeys().hasOnly(['fullName', 'phoneNumber', 'countryCode', 'locale', 'consentAt', 'photoUrl', 'alternatePhone', 'preferredLanguage', 'preferredBrands', 'budgetRangeInr', 'notificationPrefs', 'lastSignInAt', 'deletionRequestedAt', 'updatedAt'])`.
4. **Shadow Ghost Field Injection:** `POST /phones/p1` adding `{ "isFeaturedOverride": true }` → denied by `keys().hasOnly(...)`.
5. **Email Spoofing Without Verification:** Token `{ "email": "zmulla173@gmail.com", "email_verified": false }` → denied by `request.auth.token.email_verified == true`.
6. **Cross-User PII Blanket Read:** Signed-in Buyer B running `GET /users/{buyerA}` or `LIST /orders` → denied by `resource.data.userId == request.auth.uid || isAdmin()`.
7. **Orphaned Wishlist Write:** `POST /users/{uid}/wishlist/nonexistent_phone` → denied by `exists(/databases/$(database)/documents/phones/$(phoneId))`.
8. **Forged Client Order / Payment or Unpaid Review:** `POST /orders/o1` or `POST /payments/pay1` from client → denied by `allow create: if false;`; `POST /reviews/r1` referencing a `pending_payment` order → denied by paid-status check.
9. **Unapproved Seller or Status Shortcut:** Unapproved buyer creates `/phones/p2` or seller updates `status` from `pending_review` to `available` → denied by approved-seller gate and status transition lock.
10. **Value Poisoning & Unbounded Chat Array:** Update `/supportTickets/t1` setting `message` to a `100KB` string or `PATCH /enquiries/e1` modifying `messages` → denied by `isValidSupportTicket(incoming())` and `affectedKeys().hasOnly(['lastMessage', 'status', 'updatedAt'])`.
11. **Terminal State Reopen & Closed Enquiry Message:** Buyer updates `/orders/o1` when `existing().status == 'delivered'` or writes `/enquiries/e1/messages/m2` when parent status is `'closed'` → denied by terminal state lock.
12. **Audit Log & Enquiry Message Tampering:** Admin or user tries `DELETE /auditLogs/a1`, `UPDATE /auditLogs/a1`, or `UPDATE /enquiries/e1/messages/m1` → denied by `allow update, delete: if false;`.

## 3. Red Team Audit Checklist (Phase 5)
| Collection | Identity Spoofing | Shadow Update | Email Spoof | PII Leak | Query Trust | Value Poisoning |
|---|---|---|---|---|---|---|
| `/phones/{phoneId}` | Approved seller / Admin | Blocked | Blocked | Public catalog only | `status == 'available'` enforced | Blocked |
| `/banners/{bannerId}` | Admin only | Blocked | Blocked | None | `isActive == true` enforced | Blocked |
| `/users/{userId}` | Blocked | Blocked | Blocked | Owner/Admin only | `id == auth.uid` enforced | Blocked |
| `/users/{userId}/wishlist/{phoneId}` | Blocked | Blocked | Blocked | Owner/Admin only | Path `userId == auth.uid` | Blocked |
| `/users/{userId}/cart/{phoneId}` | Blocked | Blocked | Blocked | Owner/Admin only | Path `userId == auth.uid` | Blocked |
| `/orders/{orderId}` | Client create blocked | Blocked | Blocked | Owner/Admin only | `resource.data.userId == auth.uid` | Blocked |
| `/payments/{paymentId}` | Client create blocked | Blocked | Blocked | Owner/Admin only | `resource.data.userId == auth.uid` | Blocked |
| `/sellRequests/{requestId}` | Blocked | Blocked | Blocked | Owner/Admin only | `resource.data.sellerId == auth.uid` | Blocked |
| `/exchanges/{exchangeId}` | Blocked | Blocked | Blocked | Owner/Inspector/Admin | `userId` or `inspectionPartnerId` | Blocked |
| `/returns/{returnId}` | Paid order owner check | Blocked | Blocked | Owner/Admin only | `resource.data.userId == auth.uid` | Blocked |
| `/reviews/{reviewId}` | Paid order owner check | Blocked | Blocked | No email stored | `status == 'published'` or owner | Blocked |
| `/supportTickets/{ticketId}` | Blocked | Blocked | Blocked | Owner/Admin only | `resource.data.userId == auth.uid` | Blocked |
| `/enquiries/{enquiryId}` | Listing/seller verified | `messages` update blocked | Blocked | Buyer/Seller/Admin | Participant or Admin only | Blocked |
| `/enquiries/{enquiryId}/messages/{messageId}` | Master Gate + `senderRole` | Append-only | Blocked | Buyer/Seller/Admin | Parent participant or Admin | Blocked |
| `/admins/{uid}` | Admin only | Blocked | Blocked | Admin only | Admin only | Blocked |
| `/settings/{settingId}` | Admin only | Blocked | Blocked | Non-PII flag | `maintenance` or `platform` | Blocked |
| `/auditLogs/{logId}` | Admin create only | Blocked | Blocked | Admin only | Admin only | Blocked |
