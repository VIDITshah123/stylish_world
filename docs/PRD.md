# Stylish World: Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | Stylish World E-commerce Platform (customer storefront + back-office) |
| **Owner** | Vidit, Founder, Stylish World |
| **Version** | 1.0 (Draft for review) |
| **Date** | 7 December 2026 |
| **Status** | Draft, pending owner sign-off on the questions in §12 |
| **Companion docs** | `TRD.md` (how it is built) · `App_Flow.md` (how it behaves) · `UI_UX.md` (how it looks and feels) |

**Priority legend:** **P0** = must ship in MVP · **P1** = Phase 2 (soon after launch) · **P2** = Phase 3 / future

---

## 0. Key Points to Remember (read first)

1. **One platform, two faces.** A premium customer storefront *and* a back-office that runs the whole business: catalogue, stock, orders, returns, expenses, and profit & loss.
2. **Fixed technology choices:** React + Next.js (frontend), Node.js (API), **SQLite** (database), **Google OAuth only** for sign-in and sign-up. **Deployment is on hold**, so nothing in the design may *depend* on a specific host, but nothing should block a later deploy either (see TRD §17).
3. **Money is integer paise in INR, GST-inclusive** for customer prices. Never floats. Never trust the browser for price or stock; the server recalculates everything.
4. **P&L is only as good as cost data.** Every variant needs a cost price, and every sale **snapshots** that cost at the moment of sale. Without this, profit reports are wrong after the first price change.
5. **Stock has one source of truth:** an append-only inventory ledger. Available stock = on-hand − reserved.
6. **SQLite rules:** one API process owns the database file, WAL mode on, regular backups, and a repository layer so a later move to PostgreSQL is a contained change, not a rewrite.
7. **Mobile-first, desktop-excellent.** Design and test on a 360 px phone first. Premium here means calm, fast, and uncluttered, not heavy.
8. **Brand look:** minimalist, muted and light colours, derived from the black-on-white "SW" logo (details in `UI_UX.md`).
9. **Four product families with different needs:** clothing and shoes (sizes, high returns), watches (high value, warranty), perfumes (volume, shipping restrictions, hygiene-based returns). The catalogue model must handle all four cleanly.
10. **Ship in phases.** MVP = storefront + core admin + basic P&L. Do not delay launch for P1/P2 items.

---

## 1. Product Overview

### 1.1 Vision
Give Stylish World a single, elegant online store that customers love to browse and buy from, and a back-office that lets the owner run the entire online business (products, stock, orders, returns, expenses, and true profit) from one place, on phone or desktop.

### 1.2 Problem Statement
The brand sells clothing, shoes, watches, perfumes and other products. Running this online today means juggling separate tools or manual records for orders, stock, expenses, and profit, which leads to:
- No reliable view of **actual profit or loss** (per order, product, category, or period).
- Stock mismatches and overselling risk across a varied catalogue.
- Time lost on repetitive "chores" (packing lists, status updates, low-stock checks, follow-ups).
- A storefront that should feel as premium as the brand.

### 1.3 Catalogue Context
| Family | Variant axes | Category-specific attributes | Special considerations |
|---|---|---|---|
| **Clothing** | Size, Colour | Fit, fabric, care, gender/collection | Size chart; higher return rate |
| **Shoes** | Size (UK/EU/US), Colour | Material, sole, closure | Size guide; exchange-friendly returns |
| **Watches** | Strap/Colour (sometimes case size) | Movement, case size, dial, strap material, water resistance, warranty period | High order value; serial number and warranty tracking; authenticity assurance |
| **Perfumes** | Volume (ml) | Concentration (EDT/EDP/Parfum), notes (top/heart/base), gender, longevity | Often non-returnable once opened; some couriers restrict flammable/liquid items (needs a per-product *shipping class*) |
| **Other** | Flexible | Free-form attributes | Accessories, bags, gift sets, etc. |

### 1.4 Existing Website
An existing site is live at `https://thestylishworld.in/`. Its content could not be read automatically (it renders client-side), so this PRD is based on the owner's brief and logo. **Action:** owner to share the current category list, product list/export, and top URLs so we can plan data migration and SEO redirects (§12, Q1).

---

## 2. Goals, Non-Goals and Success Metrics

### 2.1 Goals
| # | Goal |
|---|---|
| G1 | Launch a premium, fast, mobile-and-desktop storefront with frictionless Google sign-in and secure checkout (online payment + COD). |
| G2 | Let the owner and staff manage the *entire* online workflow (catalogue → stock → orders → shipping → returns) from one admin. |
| G3 | Provide trustworthy **profit & loss** tracking: per order, per product, per category, per period, including expenses. |
| G4 | Reduce daily manual chores through an auto-generated operations checklist and alerts. |
| G5 | Keep the system simple enough to run on SQLite with low operational overhead, with a clear upgrade path. |

### 2.2 Non-Goals (for MVP)
- Multi-vendor marketplace functionality.
- Native mobile apps (the responsive web app can later be wrapped as a PWA).
- Multi-warehouse / multi-location inventory (P2).
- Marketplace sync (Amazon, Flipkart, Myntra) and POS for a physical store (future).
- Multi-currency and international shipping (INR and India only at launch).
- Password-based login (Google OAuth only, by decision).

### 2.3 Success Metrics (initial targets, to calibrate after a 4-week baseline)
| Area | Metric | Target |
|---|---|---|
| Experience | Mobile LCP (4G) on home/PLP/PDP | ≤ 2.5 s |
| Experience | Lighthouse (mobile): Performance / Accessibility / SEO | ≥ 90 / ≥ 95 / ≥ 95 |
| Conversion | Visitor → order conversion | Track from day 1; set target after baseline |
| Conversion | Checkout completion (reached checkout → paid/placed) | ≥ 55% |
| Operations | Order confirmed → shipped | ≤ 24 h median |
| Operations | Stock accuracy (system vs physical count) | ≥ 99% |
| Finance | Orders with a cost price on every line | 100% |
| Finance | Time to produce a monthly P&L | < 1 minute (self-serve) |
| Reliability | Payment-to-order reconciliation mismatches | 0 |

---

## 3. Users and Roles

### 3.1 Personas
| Persona | Description | Key needs |
|---|---|---|
| **Shopper (Anonymous)** | Browses on phone, may arrive from Instagram/WhatsApp/Google. | Fast pages, clear photos, trust cues, easy size/variant choice. |
| **Customer (Signed-in)** | Signed in via Google. | One-tap sign-in, saved addresses, order tracking, easy returns. |
| **Owner (Vidit)** | Runs the business end to end. | Full control, profit visibility, minimal daily effort. |
| **Staff** | Packs, ships, manages stock, supports customers, or does bookkeeping. | Only the screens they need; clear daily task list. |

### 3.2 Roles and Capabilities
`✔` full · `R` read-only · `—` none

| Capability | Customer | Owner | Manager | Inventory | Fulfilment | Support | Accountant |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Browse, bag, checkout, own orders | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Products & catalogue | — | ✔ | ✔ | ✔ | R | R | R |
| Stock adjustments, purchasing | — | ✔ | ✔ | ✔ | R | — | R |
| Cost prices | — | ✔ | ✔ | ✔ | — | — | ✔ |
| Orders (view/process) | — | ✔ | ✔ | R | ✔ | ✔ | R |
| Refunds & returns approval | — | ✔ | ✔ | — | — | ✔ (request) | R |
| Customers | — | ✔ | ✔ | — | R | ✔ | R |
| Discounts & coupons | — | ✔ | ✔ | — | — | — | R |
| CMS (banners, pages) | — | ✔ | ✔ | — | — | — | — |
| Expenses | — | ✔ | ✔ | — | — | — | ✔ |
| P&L and financial reports | — | ✔ | ✔ | — | — | — | ✔ |
| Staff & roles, settings, integrations | — | ✔ | — | — | — | — | — |
| Audit log | — | ✔ | R | — | — | — | R |

> Only the **Owner** can create other Owners, change roles, edit payment/GST settings, and see everything. Every role-gated action is enforced **on the API**, never only in the UI.

---

## 4. Scope and Phasing

| Phase | Theme | Contents |
|---|---|---|
| **MVP (P0)** | *Sell & operate* | Storefront (home, PLP, PDP, search, bag, checkout, account, static pages), Google sign-in, online payments + COD, admin (catalogue, inventory, orders, shipping, coupons basic, CMS basic, staff/roles, settings), cost tracking, expenses, **basic P&L**, transactional emails, SEO basics. |
| **Phase 2 (P1)** | *Optimise & automate* | Operations hub (chores), purchase orders and suppliers, manual/offline order entry, reviews, wishlist, courier-aggregator integration, advanced profit reports, GST reports, customer insights, low-margin alerts, CSV bulk import polish. |
| **Phase 3 (P2)** | *Grow* | Abandoned-bag reminders, back-in-stock alerts, WhatsApp/SMS notifications, gift options, cash-flow and COD reconciliation, multi-location stock, PWA, marketplace/channel sync, loyalty. |

---

## 5. Functional Requirements

### 5.1 Authentication and Accounts (AU)
| ID | Requirement | Pri |
|---|---|---|
| AU-01 | Sign in / sign up with **Google OAuth 2.0 (OpenID Connect)**. First successful sign-in automatically creates a customer account (sign-up = first sign-in). | P0 |
| AU-02 | No passwords are collected or stored. | P0 |
| AU-03 | Only Google accounts with a **verified email** are accepted. | P0 |
| AU-04 | Secure sessions with logout, "log out of all devices", and automatic expiry. | P0 |
| AU-05 | Phone number collected (and format-validated) at first checkout for delivery and COD confirmation. | P0 |
| AU-06 | Staff access: the Owner invites a staff member by Google email and assigns a role; the staff member must sign in with that same Google account. | P0 |
| AU-07 | The very first Owner is bootstrapped from a configured email address (environment setting). | P0 |
| AU-08 | Owner can block/unblock a customer or staff account. | P1 |
| AU-09 | Customer can request account deletion and data export (privacy compliance). | P1 |

### 5.2 Storefront (SF)
| ID | Requirement | Pri |
|---|---|---|
| SF-01 | **Home page** with hero, category entry points, new arrivals, best sellers, editorial banners, all admin-managed. | P0 |
| SF-02 | **Category/listing pages** with filters (category, price, size, colour, brand, availability, rating), sorting (newest, price ↑/↓, popularity), pagination or "Load more", and filters reflected in the URL. | P0 |
| SF-03 | **Product detail page**: image gallery with zoom, variant selectors, live price and stock state, size guide, category-specific spec blocks (e.g. perfume notes, watch specs), delivery/pincode check, reviews, related products, sticky "Add to bag" on mobile. | P0 |
| SF-04 | **Search** with instant suggestions and a results page; relevant matches across name, brand, category, SKU, and tags. | P0 |
| SF-05 | **Bag** (cart) as drawer and page: change quantity, remove, stock validation, coupon entry, delivery estimate, GST-inclusive totals. Anonymous visitors can build a bag; it merges into their account at sign-in. | P0 |
| SF-06 | **Checkout** (sign-in required): address select/add, delivery method, payment method, review and place order. | P0 |
| SF-07 | **Payments**: online (UPI, cards, netbanking, wallets via a payment gateway) and **Cash on Delivery** with limits and pincode eligibility. | P0 |
| SF-08 | **Order confirmation** page and email, with order number and expected delivery. | P0 |
| SF-09 | **My account**: profile, saved addresses, orders list, order detail with live status/tracking link, downloadable invoice, and cancel / return / exchange requests. | P0 |
| SF-10 | **Static and policy pages**: About, Contact, Shipping, Returns & Exchanges, Privacy, Terms, FAQ, Size guides. | P0 |
| SF-11 | **SEO**: server-rendered pages, clean URLs, metadata, Open Graph, structured data (Product, Breadcrumb, Organization), sitemap, robots, canonical tags, and 301 redirects from old URLs. | P0 |
| SF-12 | **Wishlist** (guest list merges on sign-in). | P1 |
| SF-13 | **Reviews & ratings** (verified purchasers only; photo reviews P2). | P1 |
| SF-14 | Newsletter sign-up. | P1 |
| SF-15 | Back-in-stock notification; recently viewed; abandoned-bag reminders. | P2 |
| SF-16 | Gift options (gift wrap, message). Natural fit for perfumes and watches. | P2 |

### 5.3 Catalogue Management (CM)
| ID | Requirement | Pri |
|---|---|---|
| CM-01 | Create/edit **products with variants** (SKU, barcode, option values such as size/colour/volume/strap, price, MRP, **cost price**, weight, stock). | P0 |
| CM-02 | **Category tree** and **brands**; category-specific attribute templates (clothing, shoes, watches, perfumes, other). | P0 |
| CM-03 | Multiple images per product (and per colour), drag-to-reorder, alt text, automatic resizing/compression. | P0 |
| CM-04 | Status: **Draft / Active / Archived**. Products with order history can be archived but never hard-deleted. | P0 |
| CM-05 | Per-product fields: HSN code and GST rate, shipping class (standard / fragile / flammable-restricted), returnable flag and window override, country of origin. | P0 |
| CM-06 | SEO fields (title, description, URL slug) with sensible auto-defaults. | P0 |
| CM-07 | Size charts and size guides, assignable per category or product. | P0 |
| CM-08 | Collections/tags (e.g. "New", "Festive", "Gifts under ₹2,000"), manual or rule-based. | P1 |
| CM-09 | **CSV import/export** of products and stock with a validation preview before commit. | P1 |
| CM-10 | Duplicate product; scheduled publish/unpublish; bulk price edits. | P1 |

### 5.4 Inventory and Purchasing (IV / PU)
| ID | Requirement | Pri |
|---|---|---|
| IV-01 | Stock tracked per variant via a **ledger** of movements (sale, return, adjustment, stock-in, write-off, reservation). | P0 |
| IV-02 | Manual stock adjustment with mandatory reason and audit trail. | P0 |
| IV-03 | Low-stock threshold per variant; dashboard and email alerts. | P0 |
| IV-04 | **Stock-in** entry (quantity + unit cost) that updates weighted-average cost. | P0 |
| IV-05 | Store-wide setting for out-of-stock display (hide vs show as "Sold out"). | P0 |
| IV-06 | Stock count (cycle count) workflow with variance report. | P1 |
| PU-01 | Supplier master; purchase orders (draft → ordered → received); receiving creates stock-in entries. | P1 |
| PU-02 | Payables tracking (what is owed to suppliers, paid/unpaid). | P1 |
| IV-07 | Multi-location stock. | P2 |

### 5.5 Orders, Shipping and Returns (OM / SH / RT)
| ID | Requirement | Pri |
|---|---|---|
| OM-01 | Order list with search and filters (status, payment, date, channel, COD/prepaid, customer). | P0 |
| OM-02 | Order detail: items, totals (with GST breakup), addresses, payment info, timeline, internal notes. | P0 |
| OM-03 | Controlled status changes following the state machine in `App_Flow.md`. Invalid jumps are blocked. | P0 |
| OM-04 | Print **invoice**, **packing slip**, and shipping label data. Invoice numbers are sequential per financial year. | P0 |
| OM-05 | Record shipment: courier, AWB/tracking number, tracking URL; customer is notified. | P0 |
| OM-06 | Cancel an order (before shipment) with automatic stock release and refund initiation. | P0 |
| OM-07 | Bulk actions (mark packed, print slips for selected orders). | P1 |
| OM-08 | **Manual / offline order entry** (for Instagram, WhatsApp, or phone orders), tagged by channel so P&L can compare channels. | P1 |
| SH-01 | Shipping rules: flat rate, free above a threshold, COD fee, serviceable pincodes/states, delivery ETA ranges. | P0 |
| SH-02 | Courier-aggregator integration (rate, label, tracking sync). | P1 |
| RT-01 | Customer return/exchange request with reason (and photo for damage); staff approve/reject. | P0 |
| RT-02 | Return receipt and **quality check**: restock (sellable) or write-off (damaged), with automatic P&L impact. | P0 |
| RT-03 | Refund tracking: original payment method for prepaid, bank/UPI transfer for COD; partial refunds supported. | P0 |

### 5.6 Customers and Marketing (CU / MK)
| ID | Requirement | Pri |
|---|---|---|
| CU-01 | Customer list and profile: orders, lifetime value, addresses, internal notes. | P1 |
| MK-01 | **Coupons**: percentage, fixed amount, free shipping; minimum bag value, validity window, usage limits (total and per customer), category/product scope. | P0 |
| MK-02 | Automatic discounts/promotions (e.g. "10% off shoes this week"). | P1 |
| MK-03 | Coupon performance report (orders, discount given, margin after discount). | P1 |

### 5.7 Content (CMS)
| ID | Requirement | Pri |
|---|---|---|
| CMS-01 | Admin-managed announcement bar, homepage banners/sections (order, visibility, schedule), static pages. | P0 |
| CMS-02 | Email template text editing for transactional emails. | P1 |

### 5.8 Finance: Profit & Loss (FN)
| ID | Requirement | Pri |
|---|---|---|
| FN-01 | **Cost price per variant** is captured; products missing cost price are flagged and excluded from "profit-complete" figures with a visible warning. | P0 |
| FN-02 | **COGS snapshot** stored on every order line at time of sale (does not change if cost is edited later). | P0 |
| FN-03 | **Expense tracker**: category, amount, date, vendor/notes, attachment, recurring flag. Default categories: Marketing & Ads, Packaging, Courier/Shipping, Rent, Salaries, Software & Tools, Photography/Content, Utilities, Miscellaneous. | P0 |
| FN-04 | **P&L statement** for any date range with day/week/month grouping and comparison to the previous period (definitions in §9). Loss periods are clearly shown (negative values, distinct but calm styling). | P0 |
| FN-05 | Capture **payment-gateway fees** and **actual shipping cost** per order (manual entry or CSV import; estimates as fallback, clearly labelled). | P0 |
| FN-06 | Refunds, returns, and write-offs automatically flow into P&L. | P0 |
| FN-07 | CSV export of P&L and underlying transactions. | P0 |
| FN-08 | Profit by product, variant, category, brand, channel, and coupon. | P1 |
| FN-09 | **GST reports**: invoice-wise and HSN-wise summaries for filing support. | P1 |
| FN-10 | Inventory valuation (stock × cost), slow movers / dead stock. | P1 |
| FN-11 | Alerts: item sold below cost; order with negative margin (e.g. stacked discounts). | P1 |
| FN-12 | COD remittance reconciliation; cash-flow view; budgets/targets. | P2 |

### 5.9 Dashboard and Reports (DB / RP)
| ID | Requirement | Pri |
|---|---|---|
| DB-01 | Owner dashboard: today / 7 days / 30 days / custom, showing orders, revenue, **net profit and margin**, average order value, pending actions (to pack, to ship, returns to review, low stock), and charts (revenue vs. profit, category mix). | P0 |
| RP-01 | Sales over time, top and bottom products, category mix, new vs. returning customers, return rate by product. | P1 |
| RP-02 | Basic funnel (sessions → product views → bag → checkout → order) via analytics integration. | P1 |

### 5.10 Operations Hub / Chores (OP)
| ID | Requirement | Pri |
|---|---|---|
| OP-01 | **Daily checklist auto-generated from live data**: orders to confirm/pack/ship, COD orders to verify, returns to inspect, low-stock items to reorder, unanswered reviews, failed payments to review. Each item links to the relevant screen. | P1 |
| OP-02 | Manual tasks with assignee, due date, status. | P1 |

### 5.11 Notifications (NT)
| ID | Requirement | Pri |
|---|---|---|
| NT-01 | Customer emails: order placed, payment received, shipped (with tracking), delivered, cancelled, return approved/received, refund issued. | P0 |
| NT-02 | Admin alerts (email + in-app): new order, payment failure, low stock, return request. | P0 |
| NT-03 | WhatsApp/SMS order updates. | P2 |

### 5.12 Platform Administration (AD)
| ID | Requirement | Pri |
|---|---|---|
| AD-01 | Staff and role management (invite, change role, deactivate). | P0 |
| AD-02 | Settings: store details, GST number and state, invoice prefix, payment keys, shipping rules, policies, email sender, return windows. | P0 |
| AD-03 | **Audit log** of every staff change (who, what, before/after, when). | P0 |
| AD-04 | Data backup status visible to the Owner; manual "download backup". | P1 |

### 5.13 Integrations
| System | Purpose | Pri |
|---|---|---|
| Google Identity (OAuth/OIDC) | Sign-in and sign-up | P0 |
| Payment gateway (Razorpay recommended for India; final choice per §12 Q4) | Online payments, refunds, webhooks | P0 |
| Transactional email provider | Order and alert emails | P0 |
| Courier aggregator (e.g. Shiprocket/Delhivery) | Rates, labels, tracking | P1 |
| Google Analytics 4 / Meta Pixel | Traffic and ad measurement | P1 |
| Google Merchant Center feed | Free product listings | P2 |
| WhatsApp Business API | Notifications | P2 |

---

## 6. Business Rules

| ID | Rule |
|---|---|
| BR-01 | Customer-facing prices are **GST-inclusive INR**, stored as integer paise. GST rate is set per HSN code; the tax breakup (CGST+SGST for intra-state, IGST for inter-state) is computed on the invoice from the shipping state vs. the store's state. *Confirm rates and registration details with your CA.* |
| BR-02 | The server always recomputes price, discount, tax, shipping, and stock availability. Client-side totals are display only. |
| BR-03 | Stock is **reserved** when checkout begins (default 15 minutes, configurable) and released on timeout, failure, or cancellation. Prepaid stock is committed on payment confirmation; COD stock is committed on order confirmation. |
| BR-04 | Overselling is impossible: the last unit is awarded atomically inside a database transaction. |
| BR-05 | Default **one coupon per order**. A coupon never makes an order total negative and never discounts shipping unless it is a free-shipping coupon. Orders that fall below cost are flagged for the Owner. |
| BR-06 | Order numbers are human-readable and unique (e.g. `SW-2026-000123`). Invoice numbers are sequential and gap-free per **financial year (April–March)**. |
| BR-07 | Cancellation is allowed until the order is shipped; after that, the return flow applies. |
| BR-08 | Return window is configurable by category (default 7 days from delivery). Perfumes: returnable only if sealed/unused. Watches: unused with all tags, packaging, and serial number intact. Items can be flagged non-returnable. |
| BR-09 | Prepaid refunds go to the original payment method; COD refunds go by bank/UPI transfer (manual confirmation). |
| BR-10 | Returned goods re-enter stock **only after quality check passes**; damaged goods are written off (recorded as a loss). |
| BR-11 | Cost method is **weighted average**, recalculated only on stock-in. The cost at time of sale is snapshotted to the order line. |
| BR-12 | Reports use **IST** and the Indian financial year (April–March) for yearly views. |
| BR-13 | COD has a maximum order value, an optional COD fee, and is available only in serviceable pincodes. |
| BR-14 | Only verified purchasers (delivered orders) can review a product. |
| BR-15 | Products with order history are archived, never hard-deleted. Financial records are never silently edited; corrections are made through adjusting entries. |
| BR-16 | Every staff mutation is written to the audit log. |

---

## 7. Non-Functional Requirements

| Area | Requirement |
|---|---|
| **Performance** | Mobile LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms on mid-range Android over 4G. API p95 ≤ 300 ms for catalogue reads. Images served in modern formats (AVIF/WebP) at responsive sizes. |
| **Responsiveness** | Fully usable from 320 px width up to 1920 px+. Breakpoints defined in `UI_UX.md`. Admin is fully usable on a phone for key tasks (orders, stock, dashboard) and optimised for desktop for data-heavy work. |
| **Browser support** | Latest two versions of Chrome, Safari (including iOS), Edge, Firefox, and Samsung Internet. |
| **Accessibility** | WCAG 2.2 AA: keyboard operable, visible focus, 4.5:1 text contrast, 44 px touch targets, reduced-motion respected, screen-reader labels. |
| **Security** | OWASP ASVS-aligned: server-side authorization on every endpoint, parameterised queries, input validation, secure cookies, CSRF defence, rate limiting, webhook signature verification, upload validation, secrets only in environment variables. Details in `TRD.md`. |
| **Privacy** | Collect minimum personal data; comply with India's Digital Personal Data Protection Act, 2023 (consent notice, deletion/export on request, retention policy). Never store card data (handled by the gateway). |
| **Reliability and data safety** | Automated daily database backups at minimum (target RPO ≤ 24 h in MVP, ≤ 5 min once continuous replication is added); restore procedure documented and tested; target RTO ≤ 4 h. |
| **Scalability** | SQLite (WAL) comfortably supports a small-to-mid-sized store (hundreds of orders per day) on one server. The repository layer keeps a future PostgreSQL migration contained (TRD §5). |
| **SEO** | Server-rendered catalogue, structured data, sitemap, fast Core Web Vitals. |
| **Localisation** | English at launch, with copy externalised so Hindi/Gujarati or other languages can be added. INR and Indian address formats (PIN code, state). |
| **Observability** | Structured logs, request IDs, error tracking, health endpoint, admin-visible failed-job and failed-webhook lists. |
| **Maintainability** | TypeScript throughout, shared validation schemas, automated tests on money, stock, and order logic. |

---

## 8. Key User Stories and Acceptance Criteria

**US-01: Sign in with Google**
*As a shopper, I want to sign in with my Google account so I don't need another password.*
- **Given** I am signed out, **when** I choose "Continue with Google" and approve, **then** I return to the page I was on, signed in, and (if new) my account is created automatically.
- **Given** my Google email is unverified, **then** sign-in is refused with a clear message.
- **Given** I sign out, **then** my session is invalid immediately on the server.

**US-02: Buy a variant that is in stock**
- **Given** a shoe has size 9 in stock (qty 1), **when** two shoppers try to buy it at the same time, **then** exactly one succeeds and the other sees "Just sold out" with alternatives. Stock never goes negative.

**US-03: Pay online**
- **Given** I am at checkout with a valid bag, **when** payment succeeds, **then** my order moves to *Confirmed*, stock is committed, I receive a confirmation email, and the order appears in Admin within seconds.
- **Given** payment is debited but my browser closed before returning, **then** the gateway webhook still confirms the order exactly once (idempotent).

**US-04: Cash on Delivery**
- **Given** my pincode is COD-eligible and the order is under the COD limit, **when** I place a COD order, **then** it is *Confirmed* (or *Awaiting verification* if verification is enabled) and appears with a "COD" badge and the amount to collect.

**US-05: Process an order**
- **Given** a confirmed order, **when** staff mark it packed and enter courier + AWB, **then** the order becomes *Shipped*, the customer is emailed tracking, and an invalid jump (e.g. Confirmed → Delivered) is blocked.

**US-06: Return and refund**
- **Given** a delivered order inside its return window, **when** the customer requests a return and staff approve, receive, and QC-pass it, **then** the item is restocked, the refund is recorded, and P&L reflects the reversed revenue and COGS.
- **Given** the item fails QC (damaged), **then** it is written off and the loss appears in P&L.

**US-07: See profit**
- **Given** orders, costs, and expenses exist for November, **when** the Owner opens P&L for November, **then** they see revenue → COGS → gross profit → fulfilment and gateway costs → operating expenses → **net profit/loss** and margin, matching the sum of underlying transactions (CSV export reconciles to the paise).

**US-08: Stock-in updates cost**
- **Given** 10 units on hand at ₹500 cost, **when** I receive 10 more at ₹600, **then** average cost becomes ₹550, and orders after that snapshot ₹550 while earlier orders keep ₹500.

---

## 9. Reporting Definitions (P&L)

All amounts in INR, **excluding GST** unless stated, reported on an **order-date basis** (default) in IST.

| Line | Definition |
|---|---|
| **Gross sales** | Σ (line selling price × qty) with GST removed |
| **− Discounts** | Coupon and promotion discounts (GST-adjusted) |
| **+ Shipping income** | Shipping/COD fees charged to customers (GST-adjusted) |
| **− Refunds & returns** | Refunds issued in the period (GST-adjusted), recorded in the period the refund is made |
| **= Net revenue** | Gross sales − discounts + shipping income − refunds |
| **− COGS** | Σ (snapshotted unit cost × qty) for sold items, minus cost of items returned and restocked |
| **= Gross profit** | Net revenue − COGS |
| **− Fulfilment costs** | Actual courier charges + packaging + COD handling fees |
| **− Payment gateway fees** | Fees per transaction (including on refunds where applicable) |
| **− Write-offs** | Cost of damaged/lost/expired stock |
| **− Operating expenses** | From the expense tracker (marketing, rent, salaries, software, etc.) |
| **= Net profit / (loss)** | Gross profit − fulfilment − gateway fees − write-offs − operating expenses |
| **Margins** | Gross margin % = gross profit ÷ net revenue; Net margin % = net profit ÷ net revenue |

**Notes:** GST collected is a liability, not revenue, and is shown separately. Inventory purchases are *not* an expense at the time of purchase; they enter COGS when the goods are sold (inventory valuation is a separate report). A cash-basis view is P2.

---

## 10. Assumptions, Constraints, Dependencies and Risks

### 10.1 Assumptions
- A single business entity, a single warehouse/stock location, India-only shipping, INR only.
- Most traffic is on mobile (verify with current analytics).
- The Owner or staff can enter cost prices for existing stock before launch.
- GST registration details, HSN codes, and rates will be provided and verified by the Owner's CA.

### 10.2 Constraints
- Technology fixed: React/Next.js, Node.js, SQLite, Google OAuth.
- **Deployment deferred.** The design must stay host-agnostic while avoiding hosts that cannot run a persistent single-writer SQLite process (see `TRD.md` §17).
- Sign-in is Google-only; customers without a Google account cannot register (see §12, Q3).

### 10.3 Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| SQLite single-writer and single-server limits | Throughput ceiling; no horizontal API scaling | Short transactions, WAL, indexed queries, one API instance, repository layer for a later PostgreSQL move, monitoring of write latency |
| Data loss on server failure | Business-critical | Nightly backups + off-site copy now; continuous replication when deployed; restore drills |
| Incomplete cost data → misleading P&L | Wrong decisions | Cost required for activation (or loud warning), "profit-complete %" indicator, import tools |
| Google-only sign-in friction | Lower conversion for some customers | Anonymous browsing and bag; one-tap sign-in at checkout; revisit guest checkout or phone OTP after launch data |
| COD fraud / RTO (return-to-origin) losses | Direct losses | COD limits, pincode rules, optional confirmation call/OTP, per-pincode RTO tracking |
| Perfume shipping restrictions | Failed shipments | Per-product shipping class; courier restriction rules in shipping settings |
| Payment/webhook edge cases | Orders paid but unconfirmed | Idempotent webhooks, reconciliation job, failed-webhook dashboard |
| Scope creep | Late launch | Strict P0/P1/P2 discipline; MVP exit checklist |
| Regulatory (GST invoicing, consumer e-commerce rules, packaged-goods labelling) | Penalties | Verify requirements with CA/legal before launch; e.g. grievance-officer details, clear return policy, country-of-origin display, Legal Metrology label data for packaged goods such as perfumes |
| Heavy imagery slows the site | Lost sales | Image pipeline, size budgets, lazy loading, CDN later |

### 10.4 Dependencies
Google Cloud project for OAuth credentials · payment gateway merchant account · email provider · domain/DNS · courier account · product photography and copy · GST and legal details.

---

## 11. Release Plan (indicative, for a small team)

| Stage | Focus | Indicative duration |
|---|---|---|
| 0. Discovery | Close open questions, gather product data and photos, finalise brand assets | ~1 week |
| 1. Foundation | Repo, design tokens, DB schema, auth (Google), roles, CI | ~2 weeks |
| 2. Catalogue & storefront | Admin catalogue + inventory; Home/PLP/PDP/search | ~3 weeks |
| 3. Checkout & orders | Bag, checkout, payments, COD, orders, emails, shipping | ~3 weeks |
| 4. Finance & dashboard | Costs, expenses, P&L, dashboard | ~2 weeks |
| 5. Hardening | Accessibility, performance, security review, backup/restore drill, UAT with real products | ~1–2 weeks |
| Deployment | **On hold** per owner. Launch checklist prepared in `TRD.md` §17. | n/a |

**MVP exit criteria:** every P0 item passes acceptance tests; a full test order cycle (place → pay → pack → ship → deliver → return → refund) reconciles to P&L; Lighthouse and accessibility targets met; backup and restore proven; owner sign-off.

---

## 12. Open Questions for the Owner

| # | Question | Default if unanswered |
|---|---|---|
| Q1 | Can you share the current product/category list or export from thestylishworld.in, plus top URLs? | We build from scratch and plan redirects once URLs are known. |
| Q2 | Is the business GST-registered? Which state is the registered address, and which HSN codes apply per product family? | Tax fields built in; rates configured later. |
| Q3 | Should customers without a Google account be able to buy (guest checkout or phone OTP)? | Google sign-in required at checkout. |
| Q4 | Preferred payment gateway (Razorpay, Cashfree, PayU, etc.)? Is COD required at launch? | Razorpay + COD. |
| Q5 | Which couriers or aggregator do you use today? | Manual shipment entry in MVP; aggregator in P1. |
| Q6 | Return policy per family (window, who pays return shipping, exchanges vs refunds)? | 7 days, sealed/unused for perfumes, exchange-friendly for clothing/shoes. |
| Q7 | Roughly how many products, variants, and daily orders do you expect in the first year? | Plan for ≤ 2,000 variants and ≤ 300 orders/day. |
| Q8 | Do you sell offline or via Instagram/WhatsApp and want those orders recorded in the same system? | Manual order entry in P1. |
| Q9 | Do you have professional product photography and brand fonts/colours beyond the logo? | Use the logo-derived system in `UI_UX.md`. |
| Q10 | Who will use the admin (names/roles) at launch? | Owner only, staff invited later. |

---

## 13. Glossary

| Term | Meaning |
|---|---|
| **AOV** | Average order value |
| **AWB** | Air Waybill, the courier tracking number |
| **COD** | Cash on Delivery |
| **COGS** | Cost of goods sold |
| **HSN** | Harmonised System of Nomenclature, the product code used for GST |
| **IST** | Indian Standard Time (UTC+05:30) |
| **PDP / PLP** | Product detail page / product listing page |
| **RTO** | Return to origin (undelivered parcel returned to the seller) |
| **SKU** | Stock keeping unit, a unique code per sellable variant |
| **WAC** | Weighted average cost |
| **WAL** | SQLite write-ahead logging mode |

---

## 14. Document Map

| Need to know… | Go to |
|---|---|
| Architecture, database schema, APIs, security, SQLite specifics, deployment constraints | `TRD.md` |
| Page map, user/admin journeys, state machines, edge cases | `App_Flow.md` |
| Brand analysis, colour/typography tokens, layouts, components, motion, accessibility | `UI_UX.md` |
