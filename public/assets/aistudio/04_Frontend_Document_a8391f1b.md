# GetSetMobiles: Frontend Document

Start at [index.md](index.md).

## 4.1 User screens

| ID | Screen | Features | What it shows | Buttons lead to |
|---|---|---|---|---|
| U01 | Register and Login | F01 | Account forms | U02 |
| U02 | Home | F02, F03 | Search bar, filters, phone cards | U03, U04, U07, U09 |
| U03 | Phone Details | F02, F04, F05 | Photos, videos, specs, price, Save, Reserve, Buy | U04, U05 |
| U04 | Wishlist | F04 | Saved phones | U03 |
| U05 | Checkout | F05, F06, F07, F09 | Address, PIN check, amount, UPI and card | U06 |
| U06 | Payment Result | F07 | Success or failure | U07 or U05 |
| U07 | My Orders | F09, F10 | Reservations, orders, delivery status, Return | U08, U09 |
| U08 | Return Request | F10 | Reason and time left | U07 |
| U09 | Support | F11 | New query and past queries | U02 |
| U10 | Sell Phone | F08 | Form, photo upload, status | U02 |

U10 opens from a Sell button on the Home screen.

## 4.2 Admin screens

| ID | Screen | Features | What it shows | Buttons lead to |
|---|---|---|---|---|
| A01 | Admin Home | F12, F13 | Summary and menu | A02 to A05 |
| A02 | Manage Phones | F12 | Add, edit, delete, upload media | A01 |
| A03 | Requests and Support | F08, F10, F11 | Sell requests, returns, queries | A01 |
| A04 | Sales Reports | F13 | Weekly and monthly sales | A01 |
| A05 | Maintenance Control | F14 | On and off switch, developer access | A01 |

Admin logs in from the same login screen (U01).

## Maintenance screens

| ID | Screen | Feature | Who sees it | What it shows |
|---|---|---|---|---|
| M01 | Maintenance notice | F14 | Users | App is under maintenance |
| M02 | Developer panel | F14 | Developer with access | Maintenance status and update tools |

## 4.3 Design

| Element | User Dashboard | Admin Dashboard |
|---|---|---|
| Main colour | Blue #2563EB | Deep purple #5B21B6 |
| Accent colour | Dark orange #C2410C | Teal #0F766E |
| Background | Light #F8FAFC | Light lavender #F5F3FF |
| Font | Poppins headings, Inter text | Poppins headings, Inter text |
| Icons | Rounded outline icons | Rounded outline icons |
| Style | Large photos and cards | Tables, charts and clear controls |

## 4.4 Animations (F15)

| Action | Animation |
|---|---|
| Opening a phone | Card photo expands smoothly |
| Saving to wishlist | Heart icon fills with a small bounce |
| Payment success | Tick mark appears |
| Loading | Soft placeholder cards |

## 4.5 Responsiveness (F15)

| Device | Layout | Text |
|---|---|---|
| Small phone | One card per row | Follows device text size |
| Large phone | Two cards per row | Follows device text size |
| Tablet | Three or four cards, side filters | Slightly larger headings |

---

## 4.6 Accessibility (WCAG 2.2 level AA)

| Area | Requirement |
|---|---|
| Contrast | At least 4.5 to 1 for normal text |
| Touch targets | At least 48 by 48 dp, as advised for Android |
| Screen readers | Labels for all icons and photos |
| Text size | Layout works with enlarged text |
| Colour | Status is never shown by colour alone |
| Motion | Animations reduce when the device setting asks |
| Forms | Errors are explained in words |
