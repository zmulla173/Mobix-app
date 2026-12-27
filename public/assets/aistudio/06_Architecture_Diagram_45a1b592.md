# GetSetMobiles: Architecture Diagram

Start at [index.md](index.md).

## 6.1 Stakeholders and concerns

| Stakeholder | Concern | Addressed by |
|---|---|---|
| Buyer and seller | Safe payment and privacy | Server verification, access rules |
| Admin | Control and reports | Admin role, Cloud Functions |
| Developer | Safe updates | Maintenance access |

## 6.2 System view

```mermaid
flowchart LR
    App[Android app: User, Admin and maintenance screens] --> Auth[Firebase Authentication]
    App --> DB[(Cloud Firestore)]
    App --> ST[(Cloud Storage)]
    App --> FN[Cloud Functions]
    App --> PG[Razorpay]
    FN --> DB
    FN <--> PG
```

## 6.3 Components

| Part | Job | Connects to | Features |
|---|---|---|---|
| Android app | Screens for all roles | All services below | F01 to F15 |
| Authentication | Sign in | App | F01 |
| Cloud Firestore | Records | App, Cloud Functions | F01 to F14 |
| Cloud Storage | Photos and videos | App | F02, F08, F12 |
| Cloud Functions | Payments, returns, reports, maintenance | Firestore, Razorpay | F05, F06, F07, F10, F13, F14 |
| Razorpay | Takes payments and refunds | App, Cloud Functions | F05, F06, F07, F10 |

## 6.4 Data flow when buying (UML sequence diagram)

```mermaid
sequenceDiagram
    actor Buyer
    participant App
    participant Server as Cloud Functions
    participant DB as Firestore
    participant PG as Razorpay
    Buyer->>App: Choose Buy
    App->>Server: Phone ID and address
    Server->>DB: Check and hold phone
    Server->>PG: Create payment order
    Server-->>App: Payment order ID
    App->>PG: Buyer pays by UPI or card
    PG-->>Server: Payment result
    alt Success
        Server->>DB: Confirm order and mark sold
    else Failure
        Server->>DB: Release phone
    end
    Server-->>App: Order status
```

## 6.5 Data flow when selling

| Step | From | To | Data |
|---|---|---|---|
| 1 | App | Storage and Firestore | Photos and phone details |
| 2 | Admin | Firestore | Approve or reject |
| 3 | Admin | Firestore | Create listing if approved |
| 4 | Firestore | App | Request status |
