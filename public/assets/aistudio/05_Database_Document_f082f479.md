# GetSetMobiles: Database Document

Start at [index.md](index.md).

Cloud Firestore stores data as collections of documents. Each table below is one collection.

## 5.1 Collection list

| Collection | What it stores | Features |
|---|---|---|
| users | Accounts and roles | F01 |
| delivery_areas | PIN codes with 2 to 3 day delivery | F09 |
| phones | Phone listings | F02, F03, F12 |
| phone_media | Photos and videos | F02, F12 |
| wishlist | Saved phones | F04 |
| reservations | Rs 500 bookings | F05 |
| orders | Purchases and delivery | F06, F09, F13 |
| payments | All payments and refunds | F05, F06, F07 |
| sell_requests | Phones offered by sellers | F08 |
| returns | Return requests | F10 |
| support_tickets | User queries | F11 |
| maintenance_access | Developer access records | F14 |

F13 reports are calculated from orders, payments and returns. F15 needs no collection.

## 5.2 Fields

PK means document ID, FK means a reference to another document. Every field is required unless marked optional.

| Collection | Field (type) |
|---|---|
| users | id (string, PK), name (text), email (text, unique), phone_no (text, unique), consent_at (timestamp), role (user, admin, developer), created_at (timestamp) |
| phones | id (string, PK), brand (text), model (text), ram_gb (integer), storage_gb (integer), other_specs (map, optional), condition (text), price (number), status (available, reserved, sold), added_by (FK users) |
| delivery_areas | pin_code (string, PK), is_available (boolean) |
| phone_media | id (string, PK), phone_id (FK phones), type (photo, video), url (text) |
| wishlist | id (string, PK), user_id (FK users), phone_id (FK phones), saved_at (timestamp) |
| reservations | id (string, PK), user_id (FK users), phone_id (FK phones), amount (number), status (pending, active, completed, cancelled), created_at (timestamp) |
| orders | id (string, PK), user_id (FK users), phone_id (FK phones), reservation_id (FK reservations, optional), address (text), pin_code (text), total (number), status (pending, confirmed, delivered, returned), delivered_at (timestamp, optional), created_at (timestamp) |
| payments | id (string, PK), order_id (FK orders, optional), reservation_id (FK reservations, optional), method (UPI, card), amount (number), gateway_ref (text), status (pending, success, failed, refunded) |
| sell_requests | id (string, PK), seller_id (FK users), phone_details (map or array), photo_urls (map or array), expected_price (number), status (submitted, approved, rejected), phone_id (FK phones, optional) |
| returns | id (string, PK), order_id (FK orders), reason (text), status (requested, accepted, rejected, refunded), requested_at (timestamp) |
| support_tickets | id (string, PK), user_id (FK users), message (text), reply (text, optional), status (open, closed), created_at (timestamp) |
| maintenance_access | id (string, PK), admin_id (FK users), developer_id (FK users), is_active (boolean), started_at (timestamp), ended_at (timestamp, optional) |

## 5.3 ER diagram

```mermaid
erDiagram
    users ||--o{ phones : adds
    users ||--o{ wishlist : saves
    users ||--o{ reservations : makes
    users ||--o{ orders : places
    users ||--o{ sell_requests : submits
    users ||--o{ support_tickets : raises
    users ||--o{ maintenance_access : "grants or receives"
    phones ||--o{ phone_media : has
    phones ||--o{ wishlist : "saved in"
    phones ||--o{ reservations : "reserved in"
    phones ||--o{ orders : "ordered in"
    phones |o--o| sell_requests : "created from"
    reservations |o--o| orders : "becomes"
    reservations |o--o{ payments : "paid by"
    orders |o--o{ payments : "paid by"
    orders ||--o| returns : "may have"
```

---

## 5.4 Access rules

| Data | User | Admin | Developer |
|---|---|---|---|
| phones, phone_media | Read | Read and write | No access |
| wishlist, support_tickets | Own records | Read, reply to tickets | No access |
| reservations, orders, payments, returns | Read own | Read, review returns | No access |
| sell_requests | Create and read own | Review | No access |
| delivery_areas | Read | Read and write | No access |
| Sales reports | No access | Read | No access |
| maintenance_access | No access | Grant and remove | Read own |

Payment and status fields are written only by the server.

## 5.5 Phone status (UML state diagram)

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Reserved: Rs 500 paid
    Available --> Sold: Full payment
    Reserved --> Sold: Full payment
    Reserved --> Available: Cancelled or expired
    Sold --> Available: Return accepted and rechecked
```
