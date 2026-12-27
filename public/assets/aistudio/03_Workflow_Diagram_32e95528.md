# GetSetMobiles: Workflow Diagram

Start at [index.md](index.md).

## 3.1 Registration and login (F01)

```mermaid
flowchart TD
    A[Open app] --> B{Has account?}
    B -- No --> C[Register]
    B -- Yes --> D[Log in]
    C --> D
    D --> E{Details correct?}
    E -- No --> D
    E -- Yes --> F{Role}
    F -- User --> G[User Dashboard]
    F -- Admin --> H[Admin Dashboard]
```

| Step | Who | If it fails |
|---|---|---|
| Register | User | Show the field that needs correction |
| Log in | User, Admin | Show error and allow retry |

## 3.2 Search and wishlist (F02, F03, F04)

```mermaid
flowchart TD
    A[User Dashboard] --> B[Enter specs and price]
    B --> C{Phones found?}
    C -- No --> D[Change filters] --> B
    C -- Yes --> E[Open phone details]
    E --> F[Save to wishlist]
```

| Step | Who | If it fails |
|---|---|---|
| Search | Buyer | Show "No phones found" |
| Save | Buyer | Ask to try again |

## 3.3 Reservation and buying (F05, F06, F07, F09)

```mermaid
flowchart TD
    A[Phone details] --> B{Reserve or buy?}
    B -- Reserve --> C[Pay Rs 500]
    B -- Buy --> D[Enter address and check PIN]
    C --> E{Payment success?}
    E -- Yes --> F[Phone reserved]
    E -- No --> G[Retry or cancel]
    F --> D
    D --> H[Pay by UPI or card]
    H --> I{Payment success?}
    I -- Yes --> J[Order confirmed]
    I -- No --> G
    J --> K[Delivery in 2 to 3 days]
```

| Step | Who | If it fails |
|---|---|---|
| Pay to reserve | Buyer | Phone stays available |
| Check PIN | System | Tell user delivery guarantee is not available |
| Full payment | Buyer | Order is not confirmed |
| Delivery | Delivery team | User contacts support |

## 3.4 Selling (F08)

```mermaid
flowchart TD
    A[Sell phone] --> B[Add specs, photos and expected price]
    B --> C[Submit request]
    C --> D[Admin reviews]
    D --> E{Approved?}
    E -- No --> F[Seller is informed]
    E -- Yes --> G[Admin lists the phone]
```

| Step | Who | If it fails |
|---|---|---|
| Submit | Seller | Show missing details |
| Review | Admin | Reject with a reason |

## 3.5 Return and support (F10, F11)

```mermaid
flowchart TD
    A[Delivered order] --> B{Within 24 hours?}
    B -- No --> C[Contact support]
    B -- Yes --> D[Request return]
    D --> E[Admin checks]
    E --> F{Accepted?}
    F -- Yes --> G[Pickup and refund]
    F -- No --> C
```

| Step | Who | If it fails |
|---|---|---|
| Request return | Buyer | Button is closed after 24 hours |
| Check | Admin | Buyer is told the reason |

## 3.6 Admin work and reports (F12, F13)

```mermaid
flowchart TD
    A[Admin login] --> B[Admin Dashboard]
    B --> C[Add or edit phones and media]
    B --> D[Review sell and return requests]
    B --> E[View weekly or monthly report]
    B --> F[Answer support queries]
```

| Step | Who | If it fails |
|---|---|---|
| Upload media | Admin | Retry upload |
| View report | Admin | Show "No sales in this period" |

## 3.7 Maintenance mode (F14)

```mermaid
flowchart TD
    A[Admin turns on maintenance mode] --> B[Access given to developer]
    B --> C[Users see a maintenance screen]
    C --> D[Developer updates the app]
    D --> E[Mode turned off and access removed]
```

| Step | Who | If it fails |
|---|---|---|
| Give access | Admin | Access stays closed |
| Update | Developer | Restore the previous working version |

---

## 3.8 Failed payment (F07)

```mermaid
flowchart TD
    A[Start payment] --> B{Result}
    B -- Success --> C[Server verifies and confirms]
    B -- Failed --> D[Release the phone]
    B -- Pending --> E[Hold and check status]
    E --> B
    D --> F[Retry or cancel]
```

| Step | Who | If it fails |
|---|---|---|
| Verify | Server | Do not confirm the order |
| Money debited but no order | Server, Admin | Check with gateway and refund |
