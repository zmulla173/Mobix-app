# GetSetMobiles: Index

GetSetMobiles is an Android app for buying and selling second-hand phones in India, built in Google AI Studio.

## How to use these documents

1. Read this file first.
2. Find the task or feature ID below.
3. Open only the files needed for it.
4. Do not guess anything listed under Open Questions. Ask the team.
5. Treat tech choices, colours and targets as suggestions until the team confirms them.

## Files

| No. | File | What it covers | Read it when |
|---|---|---|---|
| 1 | [01_PRD.md](01_PRD.md) | Problem, users, features, priority, acceptance criteria | Deciding what to build |
| 2 | [02_Technical_Requirement.md](02_Technical_Requirement.md) | Tech stack, operations, payments, security, performance | Building logic |
| 3 | [03_Workflow_Diagram.md](03_Workflow_Diagram.md) | Step by step flows | Building a process |
| 4 | [04_Frontend_Document.md](04_Frontend_Document.md) | Screens, design, animations, accessibility | Building screens |
| 5 | [05_Database_Document.md](05_Database_Document.md) | Collections, fields, access rules, ER diagram | Working with data |
| 6 | [06_Architecture_Diagram.md](06_Architecture_Diagram.md) | System parts and data flow | Setting up the project |

## Feature map

| ID | Feature | Screens (file 4) | Workflow (file 3) | Collections (file 5) |
|---|---|---|---|---|
| F01 | Registration and login | U01 | 3.1 | users |
| F02 | Browse phones | U02, U03 | 3.2 | phones, phone_media |
| F03 | Search | U02 | 3.2 | phones |
| F04 | Wishlist | U03, U04 | 3.2 | wishlist |
| F05 | Reservation | U03, U05 | 3.3 | reservations, payments |
| F06 | Full purchase | U05 | 3.3 | orders, payments |
| F07 | Payment gateway | U05, U06 | 3.3, 3.8 | payments |
| F08 | Sell phone | U10, A03 | 3.4 | sell_requests |
| F09 | Delivery | U05, U07 | 3.3 | orders, delivery_areas |
| F10 | Return | U07, U08, A03 | 3.5 | returns |
| F11 | Customer support | U09, A03 | 3.5 | support_tickets |
| F12 | Listing management | A02 | 3.6 | phones, phone_media |
| F13 | Sales reports | A04 | 3.6 | orders, payments, returns |
| F14 | Maintenance mode | A05, M01, M02 | 3.7 | maintenance_access |
| F15 | Design and responsiveness | All | None | None |

All features also appear in files 1, 2 and 6.

## Standards followed

This document is prepared with these as guides. It is not a certification of compliance.

| Standard | Used for | File number |
|---|---|---|
| ISO/IEC/IEEE 29148 | Requirements | 1 |
| ISO/IEC 25010 | Software quality | 2 |
| ISO/IEC/IEEE 42010 | Architecture description | 6 |
| UML | Activity style flows, sequence and state diagrams | 3, 5, 6 |
| WCAG 2.2 (level AA) | Accessibility | 4 |
| OWASP MASVS | Mobile security | 2 |
| PCI DSS | Card payments | 2 |
| DPDP Act, 2023 (India) | Personal data | 2, 5 |

## Open Questions

| ID | Question | Why it matters |
|---|---|---|
| F05 | Is Rs 500 refunded on cancellation? Is it adjusted in the price? | Affects payments and user trust |
| F05 | How long does a reservation last? | Other buyers are blocked during this time |
| F08 | How is a sold phone checked for condition and ownership, such as IMEI? | Avoids fake or stolen phones |
| F08 | Who decides the price, and how and when is the seller paid? | Selling flow is incomplete without it |
| F09 | Which areas get 2 to 3 day delivery, and who delivers? | Needed for the PIN check |
| F10 | Do the 24 hours start at delivery? What conditions apply? | Needed for return rules |
| F11 | Is support by chat, call or email, and who handles it at night? | Affects support design and cost |
| F14 | Are users fully blocked during maintenance? | Affects running orders and payments |
