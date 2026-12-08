# Stylish World: Application Flow (App_Flow)

| | |
|---|---|
| **System** | Stylish World E-commerce Platform |
| **Version** | 1.0 (Draft for review) |
| **Date** | 7 December 2026 |
| **Purpose** | Describes every page, user journey, admin workflow, state machine, and edge case, so design, development, and testing all work from the same behaviour spec |
| **Companion docs** | `PRD.md` · `TRD.md` · `UI_UX.md` |

> Diagrams use [Mermaid](https://mermaid.js.org/) and render in GitHub, GitLab, VS Code (with a Mermaid extension), Notion, and most Markdown viewers.

---

## 0. Key Points to Remember

1. **Browsing and bagging are open to everyone. Checkout requires Google sign-in.** The bag survives sign-in (anonymous bag merges into the account).
2. **Sign-in = sign-up.** The first successful Google sign-in creates the account. There are no passwords and no separate registration form.
3. **Stock is reserved when an order is placed** (default 15 min) and committed only when payment is confirmed (prepaid) or the order is confirmed (COD).
4. **Order status changes follow a strict state machine.** Invalid jumps are blocked and every change is audited.
5. **Returns are a flow of their own** (request → approve → receive → quality check → restock or write-off → refund) and feed directly into P&L.
6. **Every number in P&L traces back to a transaction.** Missing cost data is flagged, never silently ignored.
7. **The daily admin loop is checklist-driven** (confirm → pack → ship → handle returns → restock → review profit).
8. **Mobile and desktop share the same flows.** Layouts adapt; journeys do not change.
9. **Every flow has designed failure states** (payment failed, sold out mid-checkout, session expired). See §8.

---

## 1. Site Map and Routes

### 1.1 Storefront (public)

```
/                                   Home
├─ /c/[...slug]                     Category / listing (e.g. /c/shoes, /c/perfumes/for-her)
│   └─ /p/[slug]                    Product detail
├─ /collections/[slug]              Curated collection (P1)
├─ /search?q=                       Search results
├─ /bag                             Bag (also available as a slide-in drawer)
├─ /sign-in                         Google sign-in landing (returnTo supported)
├─ /about  /contact  /faq           Brand and help pages
├─ /shipping-policy  /returns-policy  /privacy  /terms
└─ /size-guide/[slug]               Size guides (clothing, shoes)
```

### 1.2 Customer Area (signed-in)

```
/checkout                           Address → Delivery → Payment → Review
/order-confirmation/[orderNo]       Confirmation
/account                            Overview
├─ /account/orders                  Orders list
│   └─ /account/orders/[orderNo]    Order detail, tracking, invoice
│       └─ /return                  Return / exchange request
├─ /account/addresses               Address book
├─ /account/wishlist                Wishlist (P1)
└─ /account/profile                 Name, phone, sign-out, sign-out everywhere, delete account (P1)
```

### 1.3 Admin (staff, role-gated; all routes `noindex`)

```
/admin                              Dashboard
├─ /admin/orders                    Orders (list, filters)
│   ├─ /admin/orders/[id]           Order detail
│   └─ /admin/orders/new            Manual / offline order (P1)
├─ /admin/returns                   Returns & exchanges queue
├─ /admin/products                  Products
│   ├─ /admin/products/new
│   └─ /admin/products/[id]         Tabs: Details · Variants · Media · Pricing & cost · Tax & shipping · SEO
├─ /admin/categories  /admin/brands
├─ /admin/inventory                 Stock levels
│   ├─ /admin/inventory/ledger      Movement history
│   ├─ /admin/inventory/stock-in    Receive stock with cost
│   └─ /admin/inventory/counts      Stock counts (P1)
├─ /admin/purchasing                Suppliers and purchase orders (P1)
├─ /admin/customers                 Customers (P1)
├─ /admin/coupons                   Coupons and promotions
├─ /admin/content                   Banners, homepage sections, pages, announcement bar
├─ /admin/shipping                  Rules, pincodes, COD settings
├─ /admin/finance
│   ├─ /admin/finance/pnl           Profit & Loss statement
│   ├─ /admin/finance/expenses      Expense tracker
│   ├─ /admin/finance/profit-by     Profit by product / category / brand / channel / coupon (P1)
│   ├─ /admin/finance/gst           GST summaries (P1)
│   └─ /admin/finance/valuation     Inventory valuation (P1)
├─ /admin/ops                       Daily checklist and tasks (P1)
├─ /admin/reviews                   Review moderation (P1)
├─ /admin/staff                     Staff and roles
├─ /admin/settings                  Store, tax, payments, emails, policies
├─ /admin/audit-log                 Who changed what
└─ /admin/system                    Backups, jobs, failed emails/webhooks
```

### 1.4 Route Access Summary

| Area | Anonymous | Customer | Staff (by role) |
|---|:-:|:-:|---|
| Storefront, search, PDP, bag | ✔ | ✔ | ✔ |
| Checkout, account | → sign-in | ✔ | ✔ (as customer) |
| `/admin/**` | → 404/redirect | → 403 | Allowed pages depend on role (matrix in `PRD.md` §3.2) |

> Unauthorised admin access shows a neutral "Page not found" to anonymous users and a clear "You don't have access" to signed-in non-staff.

---

## 2. Global Navigation Behaviour

### 2.1 Storefront
| Element | Desktop | Mobile |
|---|---|---|
| Announcement bar | Single line, dismissible, admin-managed | Same, truncates gracefully |
| Header | Centered logo, primary nav (Clothing · Shoes · Watches · Perfumes · More), search, account, bag | Hamburger left, centered logo, search + bag right |
| Category menu | Hover/focus **mega-menu** with image tiles | Full-height **drawer** with accordion categories |
| Search | Inline expanding field → full-width overlay with suggestions | Full-screen overlay |
| Bag | **Right slide-in drawer** on add; link to full bag page | **Bottom-up sheet** on add; link to full page |
| Account | Dropdown (Orders, Addresses, Sign out) | Account page link in drawer |
| Footer | Multi-column links, newsletter, payment/trust icons | Accordion sections |
| Sticky behaviour | Header condenses on scroll | Header hides on scroll down, shows on scroll up; PDP shows sticky "Add to bag" bar |

### 2.2 Admin
| Element | Desktop | Tablet | Mobile |
|---|---|---|---|
| Navigation | Left sidebar (grouped: Sell · Stock · Money · Content · Admin) | Collapsed icon rail | Top bar + bottom tab bar (Dashboard, Orders, Products, Stock, More) |
| Tables | Dense, sortable, column chooser, sticky header, bulk select | Same, fewer default columns | Card list with key fields; filters in a sheet |
| Global search | `⌘/Ctrl + K` palette: orders, products, customers | Search icon | Search icon |
| Notifications | Bell with unread count (new order, low stock, returns) | Same | Same |

---

## 3. Authentication Flows

### 3.1 Sign in / Sign up with Google

```mermaid
sequenceDiagram
  autonumber
  actor U as Visitor
  participant W as Next.js app
  participant A as Node API
  participant G as Google
  U->>W: Click "Continue with Google" (from checkout, sign-in page, or wishlist)
  W->>A: GET /api/v1/auth/google/start?returnTo=/checkout
  A->>A: Create state, nonce, PKCE verifier (short-lived signed cookie)
  A-->>U: 302 to Google authorization URL
  U->>G: Choose account and approve
  G-->>U: 302 to /api/v1/auth/google/callback?code&state
  U->>A: GET callback
  A->>G: Exchange code (with PKCE verifier) for tokens
  G-->>A: ID token
  A->>A: Verify token (issuer, audience, expiry, nonce, email verified)
  alt New Google identity
    A->>A: Create customer account (sign-up)
  else Existing identity
    A->>A: Load account, update last login
  end
  alt Email matches staff invite or OWNER_EMAIL
    A->>A: Assign staff role
  end
  A->>A: Create session (rotate id), merge anonymous bag
  A-->>U: Set session cookie, 302 to returnTo
  U->>W: Land on returnTo, signed in
```

**Rules and outcomes**
| Situation | Behaviour |
|---|---|
| User cancels on Google's screen | Return to `returnTo` signed out with a calm message: "Sign-in was cancelled. You can try again anytime." |
| Google email not verified | Refuse with explanation and a link to try another account |
| Account is blocked | Show "This account can't be used. Contact support." and no session is created |
| `returnTo` invalid/external | Ignore, go to home (prevents open redirect) |
| Phone number missing | Collected on first checkout (not at sign-in) to keep sign-in one tap |
| Session expires mid-journey | Redirect to sign-in with `returnTo`; bag and in-progress checkout fields are preserved |
| Staff sign in | Same button; admin links appear in the account menu based on role |
| Sensitive admin action (refund, settings, role change) | Prompt Google re-authentication if last sign-in is older than 10 minutes, then continue the action |

### 3.2 Sign out
Sign out (this device) → session deleted server-side → redirect to home. "Sign out of all devices" deletes every session for the user. Bag stays on the server for signed-in users; an anonymous bag starts empty after sign-out.

### 3.3 Staff Invitation
```mermaid
flowchart LR
  A["Owner opens Admin → Staff"] --> B["Invite: enter Google email + role"]
  B --> C["System stores pending invite and emails the person"]
  C --> D["Invitee signs in with that Google account"]
  D --> E{"Email matches pending invite?"}
  E -- Yes --> F["Role assigned, invite marked accepted, audit entry written"]
  E -- No --> G["Normal customer account, no admin access"]
```

---

## 4. Customer Journeys

### 4.1 End-to-End Overview

```mermaid
flowchart LR
  A(["Visitor arrives"]) --> B["Home, category, or product page"]
  B --> C{"How do they look?"}
  C -- Browse --> D["Category listing with filters"]
  C -- Search --> E["Search results"]
  D --> F["Product page"]
  E --> F
  F --> G{"Chosen variant in stock?"}
  G -- Yes --> H["Add to bag"]
  G -- No --> I["Pick another variant, or save to wishlist"]
  I --> F
  H --> J["Bag"]
  J --> K{"Signed in?"}
  K -- No --> L["Continue with Google"]
  L --> M["Checkout"]
  K -- Yes --> M
  M --> N{"Payment method"}
  N -- Online --> O["Pay with UPI, card, netbanking, wallet"]
  N -- COD --> P["Place COD order"]
  O --> Q["Order confirmed"]
  P --> Q
  Q --> R["Track order in account and email"]
  R --> S{"Delivered?"}
  S -- Yes --> T["Review, or request return / exchange"]
```

### 4.2 Discovery: Listing and Search

**Listing page (PLP)**
1. Land via menu, home tile, or external link. The page shows a category header, product grid (2 columns on mobile, up to 4 on desktop), filter and sort controls.
2. Filters (category, price, size, colour, brand, availability, rating) update the URL. Back/forward and shared links reproduce the exact state.
3. On mobile, filters open in a bottom sheet with "Show N results"; on desktop they sit in a left rail or a top drawer.
4. "Load more" appends items; returning from a product page restores scroll position and loaded items.
5. **Empty result:** "No matches for these filters" with a one-tap *Clear filters* and suggested categories.

**Search**
| Step | Behaviour |
|---|---|
| Focus search | Overlay opens with recent searches and popular categories |
| Type (≥ 2 characters, 150 ms debounce) | Suggestions for products, categories, brands |
| Enter / tap result | Results page (same grid and filters as PLP) |
| Zero results | Spell-check hints, popular categories, "Contact us for help finding something" |

### 4.3 Product Detail Page (PDP)

```mermaid
flowchart TD
  A["Open product page"] --> B["See gallery, name, price (MRP struck if discounted), key info"]
  B --> C["Select options one by one (size, colour, volume, strap)"]
  C --> D{"Selected combination available?"}
  D -- Yes --> E["Price and stock state update live"]
  D -- No --> F["Option shown as unavailable; suggest nearest alternatives"]
  E --> G{"Stock level"}
  G -- "Above threshold" --> H["Show 'In stock'"]
  G -- "Low" --> I["Show 'Only N left'"]
  G -- "Zero" --> J["Show 'Sold out'; offer wishlist (P1) or notify me (P2)"]
  H --> K["Optional: check delivery by pincode"]
  I --> K
  K --> L["Add to bag"]
  L --> M["Bag drawer opens with the item and subtotal"]
```

**Category-specific content blocks**
| Family | Extra PDP content |
|---|---|
| Clothing | Size guide link, fit, fabric and care, model details |
| Shoes | Size system toggle (UK/EU/US), size guide, material, exchange policy highlight |
| Watches | Specification table (movement, case size, dial, strap, water resistance), warranty and authenticity note |
| Perfumes | Notes pyramid (top, heart, base), concentration, volume selector, longevity, return policy note about opened items |

**Rules:** the Add to bag button is disabled until all options are chosen (with a gentle prompt explaining what is missing). Quantity is capped by available stock and a per-line maximum. On mobile the CTA sits in a sticky bar.

### 4.4 Bag

| Action | Behaviour |
|---|---|
| Add | Item appears with image, variant, price; if already present, quantity increases |
| Change quantity | Stepper; capped by stock; exceeded cap shows "Only N available" and sets the maximum |
| Remove | Removes with an *Undo* toast |
| Apply coupon | Server validates; success shows savings line; failure explains why (expired, minimum not met, not applicable) |
| Price/stock changed since added | Inline notice on the affected line with the updated figure |
| Totals | Subtotal, discount, shipping (or "Free"), estimated delivery, **total incl. GST** (tax breakup is shown at checkout review and on the invoice) |
| Signed-out → sign-in | Anonymous bag merges into the account bag (quantities summed, capped by stock and max) |
| Empty bag | "Your bag is empty" with category shortcuts |

### 4.5 Checkout

```mermaid
flowchart TD
  A["Bag → Checkout"] --> B{"Signed in?"}
  B -- No --> C["Sign in with Google, return to checkout"]
  C --> D
  B -- Yes --> D["Step 1 Address: choose saved or add new (name, phone, PIN, address)"]
  D --> E{"PIN code serviceable?"}
  E -- No --> E1["Explain; ask for another address"]
  E1 --> D
  E -- Yes --> F["Step 2 Delivery: ETA and shipping fee"]
  F --> G["Step 3 Payment: Online or Cash on Delivery"]
  G --> H{"COD selected?"}
  H -- Yes --> I{"COD allowed for this PIN and amount?"}
  I -- No --> I1["Explain why; offer online payment"]
  I1 --> G
  I -- Yes --> J
  H -- No --> J["Step 4 Review: server-calculated quote"]
  J --> K{"Quote matches bag and stock OK?"}
  K -- No --> K1["Show what changed (price or stock) and ask to confirm"]
  K1 --> J
  K -- Yes --> L["Place order: create order and reserve stock"]
  L --> M{"Payment type"}
  M -- Online --> N["Open payment gateway"]
  N --> O{"Result"}
  O -- Success --> P["Order confirmed: confirmation page and email"]
  O -- "Failed or closed" --> Q["Retry or switch method; reservation held until it expires"]
  Q --> N
  O -- "No response before expiry" --> R["Reservation released, order cancelled, bag restored"]
  M -- COD --> S{"Verification step enabled?"}
  S -- Yes --> T["Awaiting verification: staff or OTP confirms"]
  T --> P
  S -- No --> P
```

**Form and validation rules**
- Phone: required once; validated; reused for later orders. PIN code: 6 digits, auto-fills city and state, checked for serviceability. State drives CGST/SGST vs IGST.
- The **Place order** button sends an idempotency key, so double taps and retries never create two orders.
- The order total shown on the review step is computed by the server; if it differs from the bag, the customer sees a clear "What changed" summary before paying.
- The browser back button during payment never double-charges: the order already exists; the customer is returned to the pending order screen.

### 4.6 After the Order

| Moment | Customer sees |
|---|---|
| Order placed (prepaid success / COD confirmed) | Confirmation page: order number, items, address, payment, expected delivery; confirmation email |
| Awaiting payment | "Complete payment" banner on order detail with retry button until reservation expires |
| Confirmed → Packed → Shipped | Status timeline on order detail; email with courier and tracking link when shipped |
| Delivered | Delivered email; "Rate your purchase" and "Return or exchange" actions appear within the return window |
| Cancelled (by customer before shipment) | Immediate confirmation, stock released, refund status shown |
| Invoice | Downloadable PDF from order detail once confirmed |

### 4.7 Cancellation, Return and Exchange (Customer Side)

```mermaid
flowchart TD
  A["Order detail"] --> B{"Order status"}
  B -- "Confirmed or Packed" --> C["Cancel order"]
  C --> C1["Stock released; refund started if prepaid; email sent"]
  B -- Shipped --> D["Cannot cancel; show tracking and refuse-delivery guidance"]
  B -- Delivered --> E{"Within return window and item returnable?"}
  E -- No --> E1["Show reason (window closed or non-returnable) and contact option"]
  E -- Yes --> F["Select items and quantity, reason, optional photo; choose Refund or Exchange"]
  F --> G["Request submitted: status Requested"]
  G --> H["Customer follows status: Approved, Pickup or ship back, Received, Refund issued"]
```

---

## 5. Admin Journeys

### 5.1 First-Time Setup (Owner)
```mermaid
flowchart LR
  A["Owner signs in with OWNER_EMAIL Google account"] --> B["Settings: store profile, GSTIN and state, invoice prefix"]
  B --> C["Payments: gateway keys, COD rules"]
  C --> D["Shipping: pincodes, rates, free-shipping threshold"]
  D --> E["Policies: return windows by category, legal pages"]
  E --> F["Catalogue: categories, brands, products with cost and opening stock"]
  F --> G["Content: homepage banners, announcement bar"]
  G --> H["Invite staff and assign roles"]
  H --> I["Place a test order end to end"]
```

### 5.2 Create a Product

```mermaid
flowchart TD
  A["Admin → Products → New"] --> B["Choose category (loads family attribute template)"]
  B --> C["Details: name, description, brand, attributes (e.g. fabric / notes / movement)"]
  C --> D["Variants: define options (Size, Colour, Volume, Strap) and generate combinations"]
  D --> E["Per variant: SKU, MRP, selling price, COST price, weight, low-stock threshold"]
  E --> F["Media: upload, reorder, alt text, link images to colours"]
  F --> G["Tax and shipping: HSN, GST rate, shipping class, returnable, warranty, country of origin"]
  G --> H["SEO: title, description, slug (auto-suggested)"]
  H --> I["Opening stock: quantity and unit cost per variant"]
  I --> J{"Validation"}
  J -- "Missing cost or price" --> K["Warn: profit reports will be incomplete; allow save as Draft"]
  J -- "Price above MRP or duplicate SKU" --> L["Block with field-level error"]
  J -- OK --> M["Save as Draft or Publish"]
  K --> M
  M --> N["On publish: update search index, refresh storefront pages, write audit log"]
```

### 5.3 Stock-In and Adjustments
| Flow | Steps | Effects |
|---|---|---|
| **Stock-in** | Inventory → Stock-in → pick variants → quantity and unit cost (optionally linked to a purchase order) → confirm | Ledger entry `stock_in`; on-hand increases; **average cost recalculated**; low-stock flag clears |
| **Adjustment** | Inventory → select variant → Adjust (+/−) → mandatory reason (damaged, lost, recount, gift…) | Ledger entry `adjustment` or `write_off`; write-offs hit P&L; audit log |
| **Stock count (P1)** | Start count → enter physical quantities → review variances → approve | Correction entries created for each variance |
| **Low stock** | Daily digest + dashboard widget + checklist task | Owner sees what to reorder, with last cost and sales velocity |

### 5.4 Order Fulfilment (Daily Core Loop)

```mermaid
flowchart TD
  A["New order alert (bell, email)"] --> B["Admin → Orders → filter: Confirmed"]
  B --> C["Open order"]
  C --> D{"COD with verification?"}
  D -- Yes --> E["Verify by call or OTP"]
  E --> F{"Verified?"}
  F -- No --> F1["Cancel: stock released"]
  F -- Yes --> G
  D -- No --> G["Pick items, check variants"]
  G --> H["Print packing slip and invoice"]
  H --> I["Mark Packed"]
  I --> J["Add shipment: courier, AWB, tracking URL"]
  J --> K["Mark Shipped: customer email with tracking"]
  K --> L["Enter actual courier cost and packaging cost (feeds P&L)"]
  L --> M{"Outcome"}
  M -- Delivered --> N["Mark Delivered (or auto-sync in P1); COD marked collected"]
  M -- "Courier return (RTO)" --> O["Mark RTO; on receipt, QC and restock; shipping loss recorded"]
```

**Bulk actions (P1):** select multiple Confirmed orders → print slips → mark Packed. **Internal notes** are stored on the order and never shown to customers. **Search** by order number, customer name, phone, email, AWB.

### 5.5 Returns, Quality Check and Refund

```mermaid
flowchart TD
  A["Return request arrives (Admin → Returns, alert)"] --> B["Review: reason, photos, window, item rules"]
  B --> C{"Approve?"}
  C -- No --> C1["Reject with reason; customer emailed; status Rejected"]
  C -- Yes --> D["Approved: arrange pickup or customer ships back"]
  D --> E["Mark Received"]
  E --> F["Quality check per item"]
  F --> G{"Condition"}
  G -- Sellable --> H["Restock at original cost; COGS reversed"]
  G -- Damaged --> I["Write-off; loss recorded in P&L"]
  H --> J["Create refund"]
  I --> K{"Refund policy for damaged returns"}
  K -- "Customer not at fault / seller error" --> J
  K -- "Customer damage" --> K1["Reject or partial refund with reason"]
  K1 --> J
  J --> L{"Original payment method"}
  L -- Prepaid --> M["Refund via gateway (step-up auth); webhook confirms"]
  L -- COD --> N["Collect UPI or bank details; pay manually; mark processed"]
  M --> O["Order becomes Partially returned or Returned; customer emailed"]
  N --> O
```
**Exchange:** after QC pass, the system creates a linked replacement order (price difference collected or refunded) and reserves stock for the new variant.

### 5.6 Expenses
```mermaid
flowchart LR
  A["Finance → Expenses → Add"] --> B["Category, amount, date, vendor, note, attachment"]
  B --> C{"Recurring?"}
  C -- Yes --> D["Set monthly / quarterly / yearly; next entries auto-created"]
  C -- No --> E["Save"]
  D --> E
  E --> F["Included in P&L for that date; audit entry written"]
```
Quick-add on mobile: amount → category → save (date defaults to today, IST).

### 5.7 Profit and Loss Review

```mermaid
flowchart TD
  A["Finance → P&L"] --> B["Pick range: today, 7d, month, quarter, financial year, custom"]
  B --> C["Statement: Net revenue → COGS → Gross profit → Fulfilment and gateway → Write-offs → Operating expenses → Net profit or loss"]
  C --> D{"Data completeness banner"}
  D -- "Missing costs or courier charges" --> E["Fix: open list of affected products/orders; enter values"]
  E --> C
  D -- Complete --> F["Compare with previous period"]
  F --> G["Drill down: revenue → orders; COGS → products; expenses → entries"]
  G --> H["Profit by product / category / brand / channel / coupon (P1)"]
  H --> I["Export CSV (and PDF later)"]
```

**How profit data flows through the system**
```mermaid
flowchart LR
  subgraph Sources
    OI["Order lines: selling price, discount, tax, cost SNAPSHOT"]
    OC["Order costs: courier, packaging, gateway fee"]
    RF["Refunds and returns"]
    WO["Write-offs from inventory ledger"]
    EX["Expenses"]
  end
  OI --> ENG["P&L engine (IST days, order-date basis)"]
  OC --> ENG
  RF --> ENG
  WO --> ENG
  EX --> ENG
  ENG --> DM["daily_metrics cache (rebuildable)"]
  DM --> DASH["Dashboard KPIs and charts"]
  ENG --> STMT["P&L statement and drill-downs"]
  ENG --> CSV["CSV exports"]
```

### 5.8 The Daily Operations Loop ("Chores")

```mermaid
flowchart LR
  A["Open Admin → Ops (or Dashboard 'Today')"] --> B["Auto checklist"]
  B --> C["Orders to confirm or verify"]
  B --> D["Orders to pack and ship"]
  B --> E["Returns to inspect and refunds to process"]
  B --> F["Low-stock items to reorder"]
  B --> G["Failed payments or webhooks to review"]
  B --> H["Reviews to moderate"]
  B --> I["Manual tasks assigned to me"]
  C --> J["Each item deep-links to its screen"]
  D --> J
  E --> J
  F --> J
  G --> J
  H --> J
  I --> J
  J --> K["Item resolves automatically when the underlying condition is cleared, or can be dismissed"]
```

### 5.9 Manual / Offline Order (P1)
Admin → Orders → New → select channel (Instagram / WhatsApp / Phone / Store) → find or create customer (by name and phone; email optional) → add items (price editable only with `orders:process` and a reason if below cost) → address and shipping → payment method and status (paid / COD / pending) → confirm. Stock is committed immediately, and the order flows through the same fulfilment, invoice, and P&L paths, tagged with its channel.

### 5.10 Coupon Lifecycle
Create (code, type, value, minimum, validity, limits, scope) → Active → customers apply at bag/checkout → server validates every time → usage tracked in redemptions → performance view shows orders, discount given, and margin after discount → expires or is deactivated. Orders pushed below cost by a coupon are flagged on the dashboard.

---

## 6. Roles and Typical Journeys

| Role | A typical day |
|---|---|
| **Owner** | Dashboard (revenue, net profit, pending actions) → approve refunds → check low stock → review P&L weekly → adjust banners and coupons |
| **Manager** | Orders and returns oversight → catalogue edits → coupons and content |
| **Inventory** | Stock-in, adjustments, counts, product data and cost accuracy |
| **Fulfilment** | Pack and ship queue, print slips, enter AWB and courier cost |
| **Support** | Customer lookups, order notes, return requests and status updates |
| **Accountant** | Expenses, P&L, GST summaries, exports |

---

## 7. State Machines

### 7.1 Order Status

```mermaid
stateDiagram-v2
  [*] --> pending_payment: online order created
  [*] --> awaiting_verification: COD with verification
  [*] --> confirmed: COD without verification or manual paid order
  pending_payment --> confirmed: payment captured
  pending_payment --> cancelled: payment failed or reservation expired
  awaiting_verification --> confirmed: verified
  awaiting_verification --> cancelled: rejected or timed out
  confirmed --> packed: marked packed
  confirmed --> cancelled: cancelled by customer or staff
  packed --> shipped: courier assigned and handed over
  packed --> cancelled: cancelled before handover
  shipped --> delivered: delivered
  shipped --> rto: returned to origin
  delivered --> partially_returned: some items returned and refunded
  delivered --> returned: all items returned and refunded
  partially_returned --> returned: remaining items returned
  cancelled --> [*]
  rto --> [*]
  returned --> [*]
  delivered --> [*]
```

| Transition | Who | Side effects |
|---|---|---|
| `pending_payment → confirmed` | System (payment verify/webhook) | Commit reservations, ledger `sale` entries, **cost snapshot**, invoice number assigned, emails queued |
| `pending_payment → cancelled` | System (expiry/failure) or customer | Release reservations; no refund (nothing captured) |
| `awaiting_verification → confirmed` | Support/Manager | Commit stock, snapshot cost, invoice |
| `confirmed/packed → cancelled` | Customer (self-serve) or staff | Release or return stock to on-hand, refund if prepaid, email |
| `confirmed → packed` | Fulfilment | Packing slip printed, timestamp |
| `packed → shipped` | Fulfilment | Shipment record (courier, AWB), customer email with tracking |
| `shipped → delivered` | Fulfilment / courier sync | Delivered timestamp; COD marked collected; review and return windows start |
| `shipped → rto` | Fulfilment / courier sync | On receipt and QC: restock or write-off; shipping loss recorded |
| `delivered → (partially_)returned` | System after refund processed | Revenue and COGS reversal in P&L |

### 7.2 Payment Status
`pending → paid` (captured or COD collected) · `pending → failed` · `paid → partially_refunded → refunded`. A failed attempt does not end the order; the customer may retry until the reservation expires.

### 7.3 Return Status
```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> approved: staff approves
  requested --> rejected: staff rejects
  approved --> in_transit: pickup or customer ships
  in_transit --> received: warehouse receives
  received --> qc_passed: sellable
  received --> qc_failed: damaged or not as returned
  qc_passed --> refunded: refund processed
  qc_failed --> refunded: refund processed (policy) or closed with no refund
  refunded --> closed
  rejected --> closed
  closed --> [*]
```

### 7.4 Stock Reservation
`active → committed` (payment confirmed / COD confirmed) · `active → released` (cancelled, failed, user removed) · `active → expired` (TTL elapsed; job releases stock).

### 7.5 Product Status
`draft → active` (publish) · `active → archived` (hide, keep history) · `archived → active` (restore). Hard delete is not allowed once a product has any order or stock history.

### 7.6 Shipment Status
`created → picked_up → in_transit → out_for_delivery → delivered`; exceptions: `failed_attempt` (retry) · `rto_initiated → rto_received`.

---

## 8. Edge Cases and Error Handling

| # | Situation | Expected behaviour |
|---|---|---|
| 1 | Two customers buy the last unit simultaneously | Exactly one reservation succeeds; the other sees "Just sold out" with similar alternatives; stock never negative |
| 2 | Item sells out between bag and checkout | Bag line flagged; checkout review shows the change; customer can remove or reduce the item |
| 3 | Price changed after item was added | Bag shows the updated price with a notice; the customer confirms at review; the server's price always wins |
| 4 | Payment succeeds but the customer closes the browser | Gateway webhook confirms the order once (idempotent); customer receives the confirmation email; order visible in account |
| 5 | Payment pending longer than the reservation time | Reconciliation job asks the gateway; if captured, order is confirmed; if not, reservation expires and order is cancelled |
| 6 | Webhook arrives before the client verification (or twice) | Processed exactly once; second delivery ignored |
| 7 | Gateway down at order placement | Order stays `pending_payment`; clear message with retry; reservation held until TTL |
| 8 | Customer double-clicks Place order | Idempotency key prevents duplicate orders |
| 9 | Session expires on checkout | Redirected to sign-in with `returnTo`; bag and entered details preserved |
| 10 | PIN code not serviceable / COD not allowed | Specific message and the nearest valid option (change address / pay online) |
| 11 | Coupon invalid, expired, exhausted, or below minimum | Specific reason shown; bag unchanged |
| 12 | Customer cancels after shipment | Not allowed; show tracking and "refuse delivery / return" guidance |
| 13 | Return requested outside the window or for a non-returnable item | Explain the rule; offer "Contact us" for exceptions (staff can override with a note) |
| 14 | Refund fails at the gateway | Refund marked `failed`, admin task created; retry or switch to manual transfer |
| 15 | Staff tries an illegal status jump | Blocked with the list of allowed next states |
| 16 | Variant has no cost price | Product is flagged; sales still work; P&L shows "profit incomplete" for those lines until cost is added (new cost does **not** rewrite past snapshots unless the owner runs an explicit, audited back-fill) |
| 17 | Product archived while in someone's bag | Line marked unavailable; removed at checkout |
| 18 | Admin edits a product while another admin edits it | Version check; second save shows a conflict with "Reload" option |
| 19 | Image upload fails or file invalid | Clear error (type/size); other fields preserved |
| 20 | CSV import has errors | Dry-run preview lists row-level errors; nothing is committed until fixed or explicitly skipped |
| 21 | Low connectivity on mobile | Skeleton states, retry affordance, no lost form data in checkout |
| 22 | Google sign-in is unavailable | Message with retry; browsing and bag remain usable |
| 23 | Backup fails | Owner alert; System page shows status; job retried |
| 24 | Time zones | All reports and day boundaries use IST regardless of server time |
| 25 | Perfume or restricted item to a restricted route | Shipping rules block or warn at checkout based on shipping class and courier restrictions |

---

## 9. Notifications Matrix

| Event | Customer email | Admin alert (bell + email) | Notes |
|---|:-:|:-:|---|
| Order placed (awaiting payment) | – | – | Optional "complete your payment" reminder (P2) |
| Payment confirmed / order confirmed | ✔ | ✔ | Includes invoice link |
| COD awaiting verification | ✔ (we will call/OTP) | ✔ | |
| Order packed | – | – | Visible in timeline only |
| Order shipped | ✔ (tracking) | – | |
| Out for delivery / delivered | ✔ (delivered) | – | |
| Order cancelled | ✔ | ✔ | |
| Payment failed | – | ✔ | Surfaced in the ops checklist |
| Return requested | ✔ (received) | ✔ | |
| Return approved / rejected | ✔ | – | |
| Return received / refund issued | ✔ | ✔ (refund) | |
| Low stock | – | ✔ (daily digest) | |
| New staff invite | ✔ (invitee) | – | |
| Backup or job failure | – | ✔ (Owner) | |
| WhatsApp/SMS mirrors of the above | P2 | – | |

Emails are queued in an outbox with retries; failures appear in Admin → System.

---

## 10. Screen States Policy (applies to every screen)

| State | Behaviour |
|---|---|
| **Loading** | Skeleton shapes matching final layout; no layout shift; spinners only inside buttons |
| **Empty** | A short explanation plus the single next action (e.g. "No orders yet. Explore the new arrivals.") |
| **Error** | Plain-language cause + what to do + retry; never raw technical text; request id available for support |
| **Success** | Inline confirmation or toast named after the action ("Product published"); consistent verbs across flows |
| **Offline/slow** | Preserve user input; show non-blocking banner |
| **Permission denied** | Explain which role can do it, offer to contact the Owner |

Visual treatment of these states is defined in `UI_UX.md` §9.

---

## 11. Flow-to-Requirement Traceability (sample)

| Flow | PRD requirements | TRD sections |
|---|---|---|
| §3 Authentication | AU-01…AU-07 | §7 |
| §4.3–4.5 Browse, PDP, bag, checkout | SF-01…SF-08, MK-01 | §6.1, §6.3, §9 |
| §4.6–4.7 Post-order, cancel, return | SF-09, RT-01…RT-03 | §6.2, §8 |
| §5.2 Product creation | CM-01…CM-07 | §5.4 |
| §5.3 Stock | IV-01…IV-05 | §5.6, §5.7 |
| §5.4 Fulfilment | OM-01…OM-06, SH-01 | §6.2, §10 |
| §5.5 Returns | RT-01…RT-03 | §5.4 (returns, refunds) |
| §5.6–5.7 Finance | FN-01…FN-07, DB-01 | §6.5 |
| §5.8 Ops loop | OP-01…OP-02 | §10 |
