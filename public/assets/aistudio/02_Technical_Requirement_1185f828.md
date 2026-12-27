# GetSetMobiles: Technical Requirement

Start at [index.md](index.md).

## 2.1 Tech stack

| Layer | Technology | Reason |
|---|---|---|
| Mobile app | Kotlin with Jetpack Compose | Native Android, supported by Google AI Studio |
| Login | Firebase Authentication | Secure sign in without storing passwords ourselves |
| Database | Cloud Firestore | Works with Google AI Studio and syncs across devices |
| Server logic | Cloud Functions for Firebase | Verifies payments and controls sensitive actions. Confirm setup, as it may need manual work |
| Media storage | Cloud Storage for Firebase | Holds photos and videos |
| Payment gateway | Razorpay | UPI and cards in India |

## 2.2 APIs and server operations

| ID | Operation | Handled by | Input | Output |
|---|---|---|---|---|
| F01 | Register, log in | Authentication | Email or phone details | Signed in user and role |
| F02, F03 | Browse and search | Firestore query | Specs, price range | Matching phones |
| F04 | Manage wishlist | Firestore | Phone ID | Saved list |
| F05 | createReservation | Cloud Function | Phone ID | Payment order |
| F06 | createOrder | Cloud Function | Phone ID, address | Payment order |
| F07 | verifyPayment | Cloud Function | Gateway response | Success or failure |
| F08 | Submit sell request | Firestore, Storage | Specs, photos | Request status |
| F09 | checkDelivery | Firestore | PIN code | Available or not |
| F10 | requestReturn | Cloud Function | Order ID, reason | Return status |
| F11 | Support ticket | Firestore | Message | Ticket status |
| F12 | Manage listings | Firestore, Storage | Specs, price, media | Updated listing |
| F13 | getSalesReport | Cloud Function | Week or month | Sales totals |
| F14 | setMaintenance | Cloud Function | Developer ID, on or off | Access status |

## 2.3 Payments

| Payment | Method | On success | On failure |
|---|---|---|---|
| Reservation, Rs 500 | UPI, card | Phone marked reserved | Phone stays available, user can retry |
| Full purchase | UPI, card | Order confirmed, phone marked sold | Order not confirmed, user can retry |
| Refund for return | To be decided | Refund status updated | Admin is informed |

## 2.4 Security and privacy

| Area | Requirement | Guide |
|---|---|---|
| Login and roles | Server checks the role for every admin and developer action | OWASP MASVS |
| Stored data | No sensitive data saved in plain form on the device | OWASP MASVS |
| Network | HTTPS only | OWASP MASVS |
| Database | Firebase security rules limit who can read and write | OWASP MASVS |
| Card details | Collected by the gateway only, never stored by us | PCI DSS |
| Consent | Clear notice and consent before collecting personal data | DPDP Act |
| User rights | User can view, correct and ask to delete their data | DPDP Act |

## 2.5 Quality and performance

| ISO/IEC 25010 quality | Target |
|---|---|
| Functional suitability | All features F01 to F15 meet acceptance criteria |
| Performance | Main screens load within 3 seconds on a normal connection |
| Compatibility | Android phones and tablets, minimum version to be decided |
| Interaction capability | A new user can find and save a phone without help |
| Reliability | One phone can never be sold or reserved twice |
| Security | Meets section 2.4 |
| Maintainability | App is split into clear modules |
| Flexibility | Layout adapts to screen size |
| Safety | No payment is confirmed without server verification |
