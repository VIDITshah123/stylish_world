# Stylish World: Engineering Build Plan

> **Status:** Planning phase — awaiting owner sign-off before any application code is written.  
> **Sources of Truth:** `PRD.md` (scope & business rules) · `TRD.md` (technical decisions) · `App_Flow.md` (behaviour & state machines) · `UI_UX.md` (visuals & design tokens)  
> **Scope Boundary:** Local & self-contained build only. Deployment (Dockerfiles, hosting configs, CI/CD deploy pipelines) is **out of scope**.

---

## 1. Non-Negotiable Architecture & Guardrails

1. **Money & Tax:** All monetary values are integer **paise** (`INR`, GST-inclusive customer prices); tax rates in integer **basis points** (`_bp`); never floating-point arithmetic for currency.
2. **SQLite Ownership:** Only `apps/api` (single process, WAL mode, `BEGIN IMMEDIATE` for read-then-write transactions) touches the SQLite file. `apps/web` communicates exclusively via HTTP (`/api/v1/*` same-origin rewrite).
3. **Server Authority:** Prices, discounts (largest-remainder allocation), GST breakup (CGST+SGST vs IGST), shipping fees, COD eligibility, and stock availability are always computed server-side.
4. **Inventory & Cost Integrity:** Every stock change writes to the append-only `inventory_movements` ledger and updates `inventory_levels` in the same transaction. Every confirmed `order_items` row snapshots `unit_cost_paise` from `inventory_levels.avg_cost_paise`.
5. **Security & Audit:** Every `/admin/*` API route enforces `requirePermission()` (deny by default) and writes an entry to the append-only `audit_logs` table. Sensitive admin mutations require step-up re-authentication (`reauth_at <= 10 min`).
6. **Design Fidelity:** Implement `UI_UX.md` tokens verbatim (`tokens.css` + Tailwind mapping); zero hard-coded colours/radii/fonts, Cormorant Garamond ≥ 24 px headlines only, Hanken Grotesk with `tabular-nums` for UI and all financial figures, 44 × 44 px minimum touch targets.
7. **Dependency Discipline:** Only packages listed in `TRD.md` §3 are assumed; any additional package requires explicit approval (see §5 Q1).
8. **Doc Integrity:** The four source documents remain untouched unless explicitly requested and explained.

---

## 2. Exact Monorepo Folder Structure

Aligned strictly with `TRD.md` §4 (with `sqlite-specific/` per §5.10 and `scripts/` per §5.9/§18):

```text
stylish-world/
├─ .github/
│  └─ workflows/
│     └─ ci.yml                      # Check-only CI: typecheck, lint, test, build (NO deploy steps)
├─ apps/
│  ├─ web/                           # Next.js (App Router) — Storefront + /admin UI (never touches SQLite)
│  │  ├─ app/
│  │  │  ├─ (shop)/                  # Public storefront routes
│  │  │  │  ├─ layout.tsx            # Announcement bar, centered SW header + Rule, mega-menu/drawer, footer, bag drawer
│  │  │  │  ├─ page.tsx              # Home (ISR tag 'cms'): 4-family quartet, new arrivals, editorial split, best sellers, trust strip
│  │  │  │  ├─ c/[...slug]/page.tsx  # Category / PLP (SSR + URL-synced filters + Load more)
│  │  │  │  ├─ p/[slug]/page.tsx     # PDP (ISR tag 'product:<id>', JSON-LD, gallery, variant picker, family specs, PIN check)
│  │  │  │  ├─ search/page.tsx       # Search results (SSR, noindex)
│  │  │  │  ├─ bag/page.tsx          # Full Bag page (dynamic, no-store)
│  │  │  │  ├─ size-guide/[slug]/page.tsx
│  │  │  │  ├─ about/page.tsx
│  │  │  │  ├─ contact/page.tsx
│  │  │  │  ├─ faq/page.tsx
│  │  │  │  ├─ shipping-policy/page.tsx
│  │  │  │  ├─ returns-policy/page.tsx
│  │  │  │  ├─ privacy/page.tsx
│  │  │  │  └─ terms/page.tsx
│  │  │  ├─ (checkout)/              # Signed-in checkout routes (dynamic, no-store)
│  │  │  │  ├─ layout.tsx
│  │  │  │  ├─ checkout/page.tsx     # 4-step Rule stepper: Address -> Delivery -> Payment -> Review + Razorpay/COD
│  │  │  │  └─ order-confirmation/[orderNo]/page.tsx
│  │  │  ├─ (account)/               # Signed-in customer area (dynamic, no-store, noindex)
│  │  │  │  ├─ layout.tsx
│  │  │  │  └─ account/
│  │  │  │     ├─ page.tsx           # Overview
│  │  │  │     ├─ orders/page.tsx    # Orders list
│  │  │  │     ├─ orders/[orderNo]/page.tsx        # Order detail, vertical timeline, cancel, invoice PDF
│  │  │  │     ├─ orders/[orderNo]/return/page.tsx # Return / exchange request flow
│  │  │  │     ├─ addresses/page.tsx # Saved addresses CRUD
│  │  │  │     ├─ wishlist/page.tsx  # P1 placeholder/gated route
│  │  │  │     └─ profile/page.tsx   # Name, phone, Google email (RO), sign out / everywhere
│  │  │  ├─ (admin)/                 # Role-gated back-office (dynamic, noindex)
│  │  │  │  └─ admin/
│  │  │  │     ├─ layout.tsx         # Fog shell, 240px sidebar / icon rail / mobile bottom tabs, Cmd+K, alerts bell
│  │  │  │     ├─ page.tsx           # Dashboard: completeness banner, 5 KPIs, rev/profit chart, attention queue
│  │  │  │     ├─ orders/page.tsx
│  │  │  │     ├─ orders/[id]/page.tsx
│  │  │  │     ├─ orders/new/page.tsx      # P1 manual/offline order
│  │  │  │     ├─ returns/page.tsx
│  │  │  │     ├─ products/page.tsx
│  │  │  │     ├─ products/new/page.tsx
│  │  │  │     ├─ products/[id]/page.tsx   # Tabs: Details, Variants, Media, Pricing & cost, Tax & shipping, SEO
│  │  │  │     ├─ categories/page.tsx
│  │  │  │     ├─ brands/page.tsx
│  │  │  │     ├─ inventory/page.tsx
│  │  │  │     ├─ inventory/ledger/page.tsx
│  │  │  │     ├─ inventory/stock-in/page.tsx
│  │  │  │     ├─ inventory/counts/page.tsx # P1
│  │  │  │     ├─ purchasing/page.tsx       # P1
│  │  │  │     ├─ customers/page.tsx        # P1
│  │  │  │     ├─ coupons/page.tsx
│  │  │  │     ├─ content/page.tsx
│  │  │  │     ├─ shipping/page.tsx
│  │  │  │     ├─ finance/
│  │  │  │     │  ├─ pnl/page.tsx
│  │  │  │     │  ├─ expenses/page.tsx
│  │  │  │     │  ├─ profit-by/page.tsx     # P1
│  │  │  │     │  ├─ gst/page.tsx           # P1
│  │  │  │     │  └─ valuation/page.tsx     # P1
│  │  │  │     ├─ ops/page.tsx              # P1
│  │  │  │     ├─ reviews/page.tsx          # P1
│  │  │  │     ├─ staff/page.tsx
│  │  │  │     ├─ settings/page.tsx
│  │  │  │     ├─ audit-log/page.tsx
│  │  │  │     └─ system/page.tsx
│  │  │  ├─ sign-in/page.tsx         # Minimal Google sign-in landing
│  │  │  ├─ layout.tsx               # Root layout: self-hosted Cormorant Garamond & Hanken Grotesk, tokens.css
│  │  │  ├─ globals.css              # Tailwind directives + focus/motion rules
│  │  │  ├─ not-found.tsx
│  │  │  ├─ error.tsx
│  │  │  ├─ sitemap.ts
│  │  │  └─ robots.ts
│  │  ├─ components/
│  │  │  ├─ ui/                      # Token-styled Radix primitives (Button, Input, Select, Drawer, Modal, Toast, Tabs, Accordion, Table, Stepper, Badge, Skeleton, Banner)
│  │  │  ├─ shop/                    # Header, MegaMenu, SearchOverlay, ProductCard, Gallery, VariantPicker, FamilySpecs, BagDrawer, CheckoutSteps, OrderTimeline
│  │  │  └─ admin/                   # AdminShell, CommandPalette, NotificationBell, KpiRow, Charts (Recharts + table toggle), ProductEditor, InventoryPanel, PnlStatement
│  │  ├─ lib/                        # api-client (CSRF header, credentials), server-fetch (cookie forward), formatters (en-IN INR, IST), seo (JSON-LD), hooks
│  │  ├─ styles/
│  │  │  └─ tokens.css               # Exact CSS variables from UI_UX.md §3.8
│  │  ├─ public/
│  │  │  └─ brand/                   # SW monogram, wordmark+rule, stacked lockup SVGs, favicon, OG image
│  │  ├─ e2e/                        # Playwright specs (mobile 360px + desktop 1440px + axe)
│  │  ├─ next.config.ts              # /api/v1/* same-origin rewrite to API_URL, image config
│  │  ├─ tailwind.config.ts          # Mapped to tokens.css variables
│  │  ├─ playwright.config.ts
│  │  └─ package.json
│  │
│  └─ api/                           # Fastify API — sole owner of SQLite & uploads/
│     ├─ src/
│     │  ├─ server.ts                # Fastify bootstrap, security headers, cookie/multipart/rate-limit, graceful shutdown (checkpoint WAL)
│     │  ├─ app.ts                   # App factory for Fastify `inject` tests
│     │  ├─ config/
│     │  │  ├─ env.ts                # Zod env validation (fail-fast)
│     │  │  └─ constants.ts
│     │  ├─ db/
│     │  │  ├─ connection.ts         # better-sqlite3 + mandatory WAL/FK/busy_timeout pragmas
│     │  │  ├─ schema.ts             # Drizzle SQLite schema matching TRD §5.4
│     │  │  ├─ sqlite-specific/      # FTS5 DDL/queries, VACUUM INTO backup, integrity check, JSON/strftime helpers (TRD §5.10)
│     │  │  ├─ migrations/           # Forward-only drizzle-kit SQL migrations
│     │  │  └─ seed/                 # Dev seed: 4 families, edge cases (0-stock, missing cost, restricted perfume, non-COD pincode, expired coupon)
│     │  ├─ modules/                 # Strict routes -> service -> repo -> db layering
│     │  │  ├─ auth/                 # Google OIDC + PKCE, sessions, CSRF, step-up reauth
│     │  │  ├─ users/                # /me profile, addresses
│     │  │  ├─ staff/                # Invites, role assignment, deactivation
│     │  │  ├─ catalog/              # Categories, brands, products, variants, FTS5 search/suggest, redirects
│     │  │  ├─ inventory/            # Ledger, levels, reservations, stock-in (WAC), adjustments
│     │  │  ├─ purchasing/           # [P1] Suppliers, POs, receiving
│     │  │  ├─ cart/                 # Anon/user bags, merge on sign-in, stock validation
│     │  │  ├─ pricing/              # Server quote bridge calling packages/shared pricing/tax engine
│     │  │  ├─ checkout/             # Quote, idempotent order placement, stock reservation
│     │  │  ├─ orders/               # State machine, transitions, packing slip, invoice PDF, cancel
│     │  │  ├─ payments/             # Razorpay verify, raw-body webhooks, reconciliation
│     │  │  ├─ shipping/             # Rules, pincode serviceability, COD rules, shipments
│     │  │  ├─ returns/              # Customer requests, approve/reject, receive, QC restock/write-off, refunds, exchanges
│     │  │  ├─ coupons/              # CRUD, server validation, redemptions
│     │  │  ├─ reviews/              # [P1] Verified purchaser reviews & moderation
│     │  │  ├─ cms/                  # Homepage blocks, announcement bar, static pages, size charts
│     │  │  ├─ finance/              # Expense categories, expenses, P&L engine, CSV export, daily_metrics rebuild
│     │  │  ├─ reports/              # Dashboard KPIs, [P1] profit-by, GST summary, valuation
│     │  │  ├─ notifications/        # Outbox enqueue, email templates, admin alerts
│     │  │  ├─ tasks/                # [P1] Ops checklist + manual tasks
│     │  │  ├─ settings/             # Store, GST, COD, return windows, shipping config
│     │  │  ├─ audit/                # Append-only audit log writer & query API
│     │  │  └─ media/                # sharp pipeline (AVIF/WebP/JPEG, 320/640/960/1440, LQIP), MediaStorage interface
│     │  ├─ jobs/                    # node-cron scheduler + DB lock + handlers (outbox, expiry, reconcile, metrics, low-stock, backup, cleanup)
│     │  ├─ integrations/
│     │  │  ├─ google/               # openid-client wrapper
│     │  │  ├─ razorpay/             # PaymentProvider interface + Razorpay implementation + test mock
│     │  │  ├─ mailer/               # Mailer interface + SMTP/Resend/SES + dev console/file adapter
│     │  │  └─ courier/              # [P1] Aggregator adapter
│     │  └─ lib/                     # money, ids (ULID), time (IST/UTC), errors (consistent JSON), logger (pino + PII redaction), rbac, sanitize
│     ├─ scripts/
│     │  ├─ migrate.ts
│     │  ├─ seed.ts
│     │  ├─ backup.ts
│     │  └─ restore.ts
│     └─ package.json
│
├─ packages/
│  ├─ shared/                        # Pure TS shared across web & api (zero DB/DOM deps)
│  │  ├─ src/
│  │  │  ├─ schemas/                 # Zod contracts: auth, catalog, cart, checkout, orders, returns, finance, cms, settings
│  │  │  ├─ domain/                  # Pure pricing/discount/GST engine, WAC math, order/return state transitions, RBAC permission matrix
│  │  │  ├─ format/                  # INR paise formatting, IST date helpers, order/invoice number formatters
│  │  │  └─ constants/               # Enums, error codes, family attribute schemas (clothing/shoes/watches/perfumes/other)
│  │  └─ package.json
│  └─ config/                        # Shared TypeScript, ESLint, Prettier presets
│     ├─ tsconfig/
│     ├─ eslint/
│     └─ prettier/
│
├─ data/                             # Runtime SQLite DB & backups (gitignored)
├─ uploads/                          # Runtime processed media (gitignored)
├─ docs/                             # PRD.md, TRD.md, App_Flow.md, UI_UX.md, BUILD_PLAN.md
├─ .env.example
├─ .nvmrc
├─ package.json
├─ pnpm-workspace.yaml
└─ tsconfig.json
```

---

## 3. Milestone Breakdown (Following `TRD.md` §19)

Each milestone ends with verifiable tests, typechecks, and lint passing before proceeding.

### Milestone 1 — Monorepo, Config, Design Tokens, CI Checks & DB Foundation
**Goal:** Establish workspace tooling, design system tokens, strict env validation, SQLite WAL connection, full Drizzle schema/migrations, and check-only CI.
- [ ] Initialize `pnpm-workspace.yaml`, root `package.json` scripts (`dev`, `build`, `lint`, `typecheck`, `test`, `db:migrate`, `db:seed`, `db:backup`, `db:restore`), `.nvmrc`, `.gitignore`, `.env.example`.
- [ ] Configure `packages/config` (strict `tsconfig`, ESLint, Prettier) and `packages/shared` skeleton (error codes, enums, RBAC permission table).
- [ ] Bootstrap `apps/web` (Next.js App Router + Tailwind CSS) with `styles/tokens.css` and `tailwind.config.ts` implementing every `UI_UX.md` §2–3 token, self-hosted `Cormorant Garamond` and `Hanken Grotesk` via `next/font`, and `/api/v1/*` rewrite in `next.config.ts`.
- [ ] Build foundational `apps/web/components/ui/` primitives (Button, Input, Select, Badge, Tabs with 2 px Rule, Accordion, Drawer/Sheet, Modal, Toast, Banner, Skeleton) strictly matching `UI_UX.md` §9 & §12 (44 px targets, focus rings, reduced motion).
- [ ] Bootstrap `apps/api` (Fastify, `pino` logger with PII redaction, Zod `env.ts`, consistent error handler, `/healthz`, `/readyz`, graceful shutdown with WAL checkpoint).
- [ ] Implement `apps/api/src/db/connection.ts` with all mandatory PRAGMAs (`WAL`, `NORMAL`, `foreign_keys = ON`, `busy_timeout = 5000`, `cache_size = -64000`, `wal_autocheckpoint = 1000`).
- [ ] Author Drizzle `schema.ts` + initial `drizzle-kit` SQL migrations covering all `TRD.md` §5.4 tables, `CHECK` constraints, indexes, and append-only triggers (`inventory_movements`, `audit_logs`), plus `db/sqlite-specific/` for FTS5 virtual table and backup/restore utilities.
- [ ] Create `apps/api/src/db/seed/` with realistic sample data across all 4 product families plus required edge cases (`TRD.md` §18).
- [ ] Add check-only GitHub Actions CI workflow (`.github/workflows/ci.yml`: `typecheck`, `lint`, `test`, `build` — zero deploy steps).

### Milestone 2 — Authentication (Google OIDC), Sessions, RBAC, Staff Invites & Audit Log
**Goal:** Secure BFF Google sign-in/sign-up, session management, deny-by-default RBAC, and immutable audit trail.
- [ ] Implement `audit` module (`repo.ts`, `service.ts`) + Fastify helper so every admin mutation logs actor, action, entity, before/after JSON, IP, and UA.
- [ ] Implement Google OIDC Authorization Code + PKCE flow (`/auth/google/start`, `/auth/google/callback`) using `openid-client`: verify `iss`, `aud`, `exp`, `nonce`, `email_verified=true`; use `google_sub` as stable key; validate `returnTo` against open-redirect allow-list.
- [ ] Implement opaque `sw_sid` session cookies (SHA-256 hashed in `sessions`), customer (30d/90d) vs staff (8h/12h) expiries, session rotation on sign-in/privilege change, `/auth/logout`, `/auth/logout-all`, and `reauth_at` step-up check (≤ 10 min) for sensitive admin actions.
- [ ] Implement CSRF defence (`SameSite=Lax`, `Origin`/`Sec-Fetch-Site` check, session-bound `X-SW-CSRF` header) and per-route rate limiting (`TRD.md` §11).
- [ ] Implement `OWNER_EMAIL` bootstrap and `staff_invites` flow (`/admin/staff` invite, role change, deactivate) with email notification hook.
- [ ] Implement `requirePermission()` middleware (`TRD.md` §7.4) with field-level `cost:read` stripping and `/me` profile (`name`, `phone`).
- [ ] Build `apps/web` `/sign-in` page, Account dropdown/menu, `/account/profile`, and `/admin/staff` + `/admin/audit-log` UI.
- [ ] Write integration & authz matrix tests (`every admin route × every role`, blocked user, unverified email, open-redirect rejection, step-up auth).

### Milestone 3 — Catalogue, Media Pipeline, Admin Product Editor & FTS5 Search
**Goal:** Full multi-family catalogue backend, image optimization pipeline, admin catalogue UI, and FTS5 search.
- [ ] Implement `media` module: `MediaStorage` interface + `LocalDiskStorage`, upload validation (MIME sniff, ≤ 10 MB), `sharp` EXIF strip + AVIF/WebP/JPEG at 320/640/960/1440 px + LQIP blur placeholder, content-hashed filenames with immutable cache headers.
- [ ] Implement `catalog` backend (`categories`, `brands`, `products`, `product_variants`, `product_images`, `size_charts`, `redirects`): family-specific Zod attribute schemas (`clothing`, `shoes`, `watches`, `perfumes`, `other`), `price_paise <= mrp_paise` check, `Draft/Active/Archived` status rules (block hard delete when order/stock history exists), optimistic concurrency via `ETag`/`If-Match` (`updated_at`).
- [ ] Implement FTS5 `product_search` indexing in the same DB transaction on product publish/update/archive (`active` only), `bm25()` ranked `/catalog/search` and prefix `/catalog/suggest`.
- [ ] Implement `cms` & `settings` P0 endpoints (`/cms/blocks`, `/pages`, `/settings`, `/catalog/serviceability/:pincode`, `/shipping/pincodes` CSV import).
- [ ] Build Admin UI: `/admin/categories`, `/admin/brands`, `/admin/products`, `/admin/products/[id]` (6 tabs: Details, Variants bulk-grid, Media drag-reorder + colour linking, Pricing & Cost, Tax & Shipping, SEO + Readiness checklist), `/admin/content`, `/admin/shipping`, `/admin/settings`.
- [ ] Write API integration tests for variant uniqueness, optimistic lock `409`, archive vs delete guard, FTS5 search accuracy, and image upload validation.

### Milestone 4 — Inventory Ledger, Levels, Reservations & Stock-In (WAC)
**Goal:** Atomic, oversell-proof inventory engine with weighted-average cost tracking.
- [ ] Implement `inventory` repo & service (`inventory_levels`, append-only `inventory_movements`, `stock_reservations`) inside `BEGIN IMMEDIATE` transactions.
- [ ] Implement `stock_in` flow updating weighted-average cost (`round((h*a + q*c)/(h+q))`) and `adjustment` / `write_off` flows with mandatory reason codes and audit logs.
- [ ] Implement atomic stock reservation (`UPDATE ... WHERE on_hand - reserved >= qty`) and release/commit/expire transitions.
- [ ] Implement background jobs: `reservations.expire` (every 1 min, releases expired reservations & cancels unpaid `pending_payment` orders) and `stock.lowAlert` (daily 09:00 IST digest).
- [ ] Build Admin Inventory UI: `/admin/inventory` (levels, low-stock flags, side panel for Adjust / Stock-in), `/admin/inventory/stock-in`, and `/admin/inventory/ledger` (keyset-paginated read-only ledger).
- [ ] Write concurrency tests (parallel `Promise.all` last-unit reservations proving 1 succeeds, 1 gets `OUT_OF_STOCK`, `reserved <= on_hand` never violated) and WAC unit/property tests.

### Milestone 5 — Storefront Pages (Home, PLP, PDP, Search, Static Pages, SEO)
**Goal:** Calm, fast, mobile-first public storefront matching `UI_UX.md` and `App_Flow.md`.
- [ ] Build Storefront shell (`(shop)/layout.tsx`): admin-managed dismissible announcement bar, centered SW wordmark + signature 600 ms drawing **Rule** (once per session, reduced-motion safe), desktop split nav + mega-menu, mobile drawer, full-width search overlay (150 ms debounce, ≥ 2 chars), footer with stacked lockup.
- [ ] Build Home (`/`, ISR tag `cms`): 4-family 4:5 quartet hero (2×2 mobile / 4-up desktop), New arrivals (mobile horizontal snap rail / desktop 4-up), Editorial split banner, Best sellers, trust strip.
- [ ] Build PLP (`/c/[...slug]`, SSR + URL-synced filters): category/price/size/colour/brand/availability filters (desktop left rail / mobile bottom sheet), sort, active filter chips, 4:5 product cards (second-image hover cross-fade, desktop quick-add if approved, single badge), Load more + scroll restoration.
- [ ] Build PDP (`/p/[slug]`, ISR tag `product:<id>`): Embla swipeable gallery + zoom + colour-linked switching, option selectors (48×48 size boxes with diagonal unavailable hairline, 32 px swatches, volume/strap boxes), live stock/price island, family-specific accordions (Clothing size chart, Shoes UK/EU/US toggle, Watches specs/warranty, Perfumes notes pyramid & sealed-return note), PIN code delivery/COD check, mobile sticky bottom CTA bar, related products.
- [ ] Build Search results (`/search`), Size guides (`/size-guide/[slug]`), and CMS static/policy pages (`/about`, `/contact`, `/faq`, `/shipping-policy`, `/returns-policy`, `/privacy`, `/terms`).
- [ ] Implement SEO: Metadata API, canonical URLs, Open Graph, JSON-LD (`Organization`, `Product`, `BreadcrumbList`), `sitemap.xml`, `robots.txt`, and 301 redirect middleware.

### Milestone 6 — Bag, Pricing/Tax Engine, Checkout, Razorpay, COD & Outbox Emails
**Goal:** End-to-end server-authoritative checkout with idempotency, payment webhooks, COD, and transactional emails.
- [ ] Implement pure `packages/shared/src/domain/pricing.ts`: line gross, coupon eligibility/scope/caps, largest-remainder discount allocation, tax-inclusive GST (`round(total * rate / (10000 + rate))`), intra-state CGST/SGST vs inter-state IGST, shipping & COD fee calculation. Add Vitest + `fast-check` property tests verifying paise-exact sums.
- [ ] Implement `cart` module: `sw_bag` hashed anonymous cookie, add/update/remove (capped 1..20 & available stock), coupon apply/remove, automatic guest-to-user bag merge on Google sign-in, price/stock change detection notices.
- [ ] Build Bag UI: desktop 420 px right drawer / mobile bottom sheet + `/bag` page, undo toast on remove, collapsible coupon box.
- [ ] Implement `coupons` module & Admin `/admin/coupons` CRUD (percent/fixed/free_shipping, validity, usage limits, scope, anti-enumeration rate limit).
- [ ] Implement `addresses` (`/me/addresses`) with 6-digit PIN auto-fill (city/state) & serviceability/restricted-shipping-class checks, plus phone capture on first checkout.
- [ ] Implement `checkout` & `payments` modules: `POST /checkout/quote`, `POST /checkout/orders` (`Idempotency-Key`, atomic `BEGIN IMMEDIATE` order creation + stock reservation + `order_counters` `SW-YYYY-NNNNNN`), `PaymentProvider` interface + Razorpay order creation + HMAC-SHA256 `/payments/razorpay/verify` + raw-body `/webhooks/razorpay` (`webhook_events` dedupe), and `payments.reconcile` 5-min background job.
- [ ] Implement COD order creation (`confirmed` or `awaiting_verification` per settings), stock commitment, and invoice number assignment.
- [ ] Implement `outbox` + `Mailer` (`outbox.process` 10 s job) and email templates (order confirmed + invoice link, COD awaiting verification, shipped, delivered, cancelled, return/refund updates, staff invite, admin alerts).
- [ ] Build `/checkout` (4-step Rule stepper, mobile collapsible summary, Razorpay checkout sheet, retry on failure without double-charge) and `/order-confirmation/[orderNo]`.

### Milestone 7 — Orders Admin, Shipments, Invoices, Cancel / Return / Refund Flows
**Goal:** Complete order lifecycle, PDF documents, returns/QC/exchanges, and customer self-serve account pages.
- [ ] Implement `orders` state machine (`packages/shared` + `orders/service.ts`) enforcing `App_Flow.md` §7.1 transitions (`409` on invalid jumps) with `audit_logs` and customer notifications.
- [ ] Implement PDF generator (`pdfkit` or `@react-pdf/renderer`) for GST-compliant sequential FY invoices (`SW` lockup, HSN, CGST/SGST or IGST breakup) and packing slips.
- [ ] Implement `shipments` (courier, AWB, tracking URL, cost entry, status updates, RTO handling with QC restock/write-off) and customer/staff pre-shipment cancellation (atomic stock release/restock + refund trigger).
- [ ] Implement `returns` & `refunds` state machines (`App_Flow.md` §7.3): customer return/exchange request (window & `returnable` enforcement, photo upload), admin approve/reject, mark received, item-level QC (`sellable` → restock at original snapshotted `unit_cost_paise` + WAC update vs `damaged` → `write_off`), prepaid Razorpay API refund (with step-up auth) / COD manual bank/UPI refund, and linked exchange order (per §5 Q8).
- [ ] Build Customer Account UI (`/account`, `/account/orders`, `/account/orders/[orderNo]` with vertical Rule timeline, invoice download, cancel button, `/account/orders/[orderNo]/return`, `/account/addresses`).
- [ ] Build Admin Orders & Returns UI (`/admin/orders`, `/admin/orders/[id]` with valid-next-actions bar, internal notes, financial profit block, shipment & cost modal; `/admin/returns` queue & QC flow; `/admin/system` showing jobs, failed outbox emails, failed webhooks).

### Milestone 8 — Finance: Cost Snapshot, Expenses, P&L, Dashboard & Reconciliation
**Goal:** Accurate, auditable P&L engine, expense tracker, owner dashboard, and paise-exact financial reconciliation.
- [ ] Implement `expenses` & `expense_categories` (default 9 categories from `PRD.md` §5.8), attachment uploads, recurring expense generator job (`monthly`/`quarterly`/`yearly`), and IST `expense_date` grouping.
- [ ] Implement `finance` P&L engine (`PRD.md` §9 + `TRD.md` §6.5): IST day bounds converted to UTC, ex-GST net sales, discounts, shipping income, refunds by `processed_at`, snapshotted COGS minus QC-restocked COGS, actual/estimated fulfilment & gateway fees (explicitly labelled when estimated), ledger `write_offs`, operating expenses, net profit/(loss), and margins.
- [ ] Implement `daily_metrics` cache rebuild (`metrics.daily` hourly + 00:05 IST job + on-demand rebuild tool), period-over-period comparison, data-completeness checks (missing variant costs, missing courier/gateway actuals), drill-downs, and paise-exact CSV exports (step-up auth gated).
- [ ] Build Admin Finance UI: `/admin/finance/expenses` (quick-add mobile sheet + monthly grouped list) and `/admin/finance/pnl` (completeness banner, statement table with Brick negative/Loss styling, Recharts waterfall chart + "View as table" toggle, drill-downs, CSV export).
- [ ] Build Admin Dashboard (`/admin/page.tsx`): completeness banner, 5-KPI hairline row, Revenue vs Profit dual-line chart, Category Mix horizontal bars, "Needs your attention" queue, Recent orders, and `⌘/Ctrl+K` command palette + notification bell.
- [ ] Write automated P&L reconciliation tests proving `P&L statement === Σ drill-down transactions === CSV export` to the exact paise across sales, discounts, cancellations, partial returns, QC restocks, write-offs, gateway fees, and expenses.

### Milestone 9 — Hardening: Accessibility, Performance, Security, Backup/Restore & UAT
**Goal:** Meet all NFRs (`PRD.md` §7, `TRD.md` §11–15, `UI_UX.md` §15) and prove end-to-end reliability.
- [ ] Run automated **axe** accessibility checks + manual keyboard/screen-reader pass on storefront, checkout, and admin order processing; fix any contrast, focus-trap, ARIA, or 44 px target gaps.
- [ ] Verify performance budgets (`TRD.md` §12): Lighthouse mobile (Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95), LCP ≤ 2.5 s, CLS ≤ 0.1, initial storefront JS ≤ 170 KB gzip, image ≤ 150 KB.
- [ ] Security audit: CSP headers, `nosniff`, `frame-ancestors`, raw-body webhook signature verification, Zod strictness, PII log redaction check, `pnpm audit`, full RBAC matrix verification.
- [ ] Implement & rehearse SQLite backup (`db.backup()` / `VACUUM INTO` + `PRAGMA integrity_check` + uploads backup + `db.backup` 02:00 IST job) and `pnpm db:restore` drill; surface backup status & manual download (Owner-only) on `/admin/system`.
- [ ] Run full Playwright E2E suite (mobile 360 px + desktop 1440 px): browse → bag → Google sign-in (mocked OIDC) → checkout (Razorpay sandbox/mock & COD) → admin pack/ship → return/QC/refund → verify P&L reconciliation.

### Milestone 10 — Phase 2 (P1) Roadmap (Post-MVP, Priority Order)
**Goal:** Deliver operational automation, purchasing, customer engagement, and advanced analytics without delaying MVP.
- [ ] **Operations Hub (`OP-01`, `OP-02`):** Auto-generated daily checklist (`ops.checklist` 08:30 IST job) + manual tasks (`/admin/ops`).
- [ ] **Manual / Offline Orders (`OM-08`):** `/admin/orders/new` for Instagram/WhatsApp/Phone/Store channels with immediate stock commit.
- [ ] **Purchasing & Stock Counts (`PU-01`, `PU-02`, `IV-06`):** Suppliers, purchase orders, PO receiving → stock-in, supplier payables, cycle stock counts (`/admin/purchasing`, `/admin/inventory/counts`).
- [ ] **Customers & Reviews & Wishlist (`CU-01`, `AU-08/09`, `SF-12/13/14`):** `/admin/customers` (LTV, block/unblock), verified-purchaser reviews + `/admin/reviews` moderation, guest-merging wishlist, newsletter, DPDP data export/deletion.
- [ ] **Advanced Finance & Reports (`FN-08..11`, `RP-01/02`):** Profit by product/variant/category/brand/channel/coupon (`/admin/finance/profit-by`), GST invoice/HSN summaries (`/admin/finance/gst`), inventory valuation & dead stock (`/admin/finance/valuation`), below-cost/negative-margin alerts.
- [ ] **Integrations & Bulk Ops (`SH-02`, `OM-07`, `CM-09/10`, `CMS-02`):** Courier aggregator (`shipments.sync` job), bulk order actions, CSV product import dry-run/commit polish, automatic promotions (`MK-02`), editable email templates, GA4/Meta Pixel consent-gated tracking.

---

## 4. Risks, Cross-Document Conflicts & Gaps

### 4.1 Technical & Product Risks
| Risk | Impact | Mitigation in Plan |
|---|---|---|
| **SQLite write contention (`SQLITE_BUSY`)** | Failed checkouts or slow admin saves under burst load | Single API process, WAL mode, `busy_timeout = 5000`, `BEGIN IMMEDIATE` for read-modify-write, short transactions (no network calls inside DB txns). |
| **Razorpay webhook / client verify race** | Double stock commit or order stuck in `pending_payment` | Unique `(provider, event_id)` in `webhook_events`, idempotent `confirmOrder` transition, plus `payments.reconcile` 5-min fallback job. |
| **Missing cost prices or courier actuals** | Misleading P&L and net margin | Surface prominent Ochre completeness banner on Dashboard & P&L, flag profit-incomplete rows, allow cost backfill with explicit audit log. |
| **Image payload bloat on 4G mobile** | Fails LCP ≤ 2.5 s target | Server-side `sharp` resizing (320–1440 px AVIF/WebP) + LQIP blur + strict 4:5 aspect-ratio reservation (`CLS ≤ 0.1`). |
| **Same-origin proxy raw-body / multipart handling** | Broken webhook HMAC verification or large image upload failure | Verify Next.js rewrite preserves raw webhook body bytes and streams multipart uploads, or document direct API webhook endpoint at deploy time. |

### 4.2 Conflicts Found Across the Four Docs
1. **PDP "Add to bag" disabled vs enabled (`App_Flow.md` §4.3 vs `UI_UX.md` §6.3):**
   - `App_Flow.md` line 268 states *"the Add to bag button is disabled until all options are chosen"*.
   - `UI_UX.md` line 355 states *"Add to bag stays enabled; if options are missing, pressing it highlights the missing group and says 'Choose a size to continue'"*.
2. **P0 vs P1 scope in wireframes (`PRD.md` §4/§5 vs `UI_UX.md` §6 & `App_Flow.md` §4.3):**
   - `PRD.md` marks Wishlist (`SF-12`), Reviews (`SF-13`), Newsletter (`SF-14`), and Customer Admin (`CU-01`) as **P1**, whereas `UI_UX.md` shows `★ 4.6 (128)`, `[ ♡ Save ]`, PLP wishlist heart, and footer newsletter in storefront wireframes. (`PRD.md` wins on scope.)
3. **PLP Desktop "Quick add" (`UI_UX.md` §6.2 vs `App_Flow.md` §4.2):**
   - `UI_UX.md` line 323 describes desktop hover revealing a "Quick add" size row on product cards; `App_Flow.md` only specifies clicking through to PDP.
4. **Toast/Popover radius token (`UI_UX.md` §3.5 vs §3.8):**
   - `UI_UX.md` §3.5/§9 specify `4 px` radius for toasts/popovers, while the §3.8 `tokens.css` & `tailwind.config.ts` snippet omits `--radius-toast: 4px`. (Will include `--radius-toast: 4px` so no hard-coded values are needed.)

### 4.3 Gaps Found Across the Four Docs
1. **Missing Logo Artwork (`UI_UX.md` §4):** No logo PNG or SVG assets exist in the workspace yet (`Never retype the logo`).
2. **Missing DDL Tables/Columns in `TRD.md` §5.4 for P0 features:**
   - No `shipping_rules`, `size_charts`, `redirects` (for `SF-11` 301s), or `admin_notifications` (for `NT-02` bell icon) tables in `TRD.md` §5.4 DDL.
   - `orders` lacks `shipping_tax_paise` / `cod_fee_tax_paise` (needed if shipping/COD carry GST per `PRD.md` §9 & `TRD.md` §6.1) and `parent_order_id` (needed for linked exchanges per `App_Flow.md` §5.5).
   - `product_variants` lacks `updated_at` (needed for `ETag`/`If-Match` concurrency checks on variant edits).
   - `returns` lacks `qc_at` timestamp (needed for exact-period COGS reversal in P&L per `TRD.md` §6.5).
3. **Invoice Number Assignment vs Pre-Shipment Cancellation (`PRD.md` BR-06 vs `App_Flow.md` §7.1):**
   - `App_Flow.md` assigns `invoice_no` on `confirmed`, yet `confirmed`/`packed` orders can be cancelled. Needs explicit rule so FY invoice numbers remain gap-free.
4. **Recurring Expenses Job (`PRD.md` FN-03 vs `TRD.md` §10):**
   - `App_Flow.md` §5.6 states recurring expenses auto-create future entries, but `TRD.md` §10 omits an `expenses.recurring` scheduled job.
5. **Coupon Redemptions on Failed/Expired `pending_payment` Orders:**
   - `TRD.md` §5.4 `coupon_redemptions` must be released/ignored when a `pending_payment` order expires or cancels, so `per_user_limit` is not unfairly consumed.
6. **Dependencies Not Listed in `TRD.md` §3 (Rule 7):**
   - Supporting libraries required to execute `TRD.md` (ULIDs, Fastify cookie/multipart/rate-limit plugins, Razorpay SDK, `nodemailer`, `sanitize-html`, CSV parser/serializer, `fast-check`, `tsx`, `turbo`) are not named in `TRD.md` §3.

---

## 5. Questions for the Owner (Max 10)

1. **Supporting Dependencies Beyond `TRD.md` §3 (Rule 7):** Do you approve adding these minimal supporting packages to implement the TRD spec: `ulid`, `@fastify/cookie`, `@fastify/multipart`, `@fastify/rate-limit`, `razorpay`, `nodemailer`, `sanitize-html`, `csv-parse`/`csv-stringify`, `fast-check` (property tests), `tsx`, and `turbo`?
   - **Recommended default:** Approve this exact list and pin versions in `pnpm-lock.yaml`.
2. **Logo Artwork & Trust Strip Copy (`UI_UX.md` §4 & §6.1):** Can you share the "SW" monogram / wordmark vector SVGs (or source PNG) and confirm the exact 4 trust-strip statements?
   - **Recommended default:** Use clean temporary SVG placeholders following the exact proportions/clear space and placeholder trust copy (*Genuine products · Easy returns · Secure payments · Delivery across India*) until you supply the final files.
3. **PDP "Add to bag" & PLP "Quick add" Behaviour (`App_Flow.md` §4.3 vs `UI_UX.md` §6.2–6.3):** Should PDP "Add to bag" stay clickable (highlighting missing options on press per `UI_UX.md`) or stay disabled until selected (`App_Flow.md`), and should PLP desktop cards include hover "Quick add"?
   - **Recommended default:** Keep PDP "Add to bag" clickable with inline missing-option guidance (`UI_UX.md` §6.3), and include desktop-only hover Quick Add on PLP cards.
4. **P0 vs P1 Feature Boundary (`PRD.md` vs `UI_UX.md`):** `UI_UX.md` wireframes show Wishlist, Reviews, and Newsletter, which `PRD.md` marks as P1. Should we keep them deferred to Milestone 10 (P1)?
   - **Recommended default:** Defer Wishlist, Reviews, Newsletter, and Customer Admin to Milestone 10 per `PRD.md` scope precedence.
5. **GST Treatment of Shipping & COD Fees (`PRD.md` §9 & `TRD.md` §6.1):** What GST rate applies to shipping and COD fees, and should `orders` store `shipping_tax_paise` and `cod_fee_tax_paise` separately?
   - **Recommended default:** Store `shipping_tax_paise` and `cod_fee_tax_paise` on `orders`, driven by configurable rates in `settings` (default `1800` bp / 18% GST-inclusive until confirmed by your CA).
6. **Invoice Numbering & Pre-Shipment Cancellations (`PRD.md` BR-06 & `App_Flow.md` §7.1):** Should `invoice_no` be assigned immediately on `confirmed` (keeping cancelled invoices void/credit-noted in the sequence) or assigned later at `packed`/`shipped`?
   - **Recommended default:** Assign `invoice_no` on `confirmed` (enabling instant invoice download) and retain the number as voided/refunded if cancelled so the FY sequence stays gap-free.
7. **COD Launch Defaults (`PRD.md` BR-13 & `App_Flow.md` §4.5):** Should manual COD verification (`awaiting_verification`) be enabled at launch, and what default max COD order value / COD fee should we seed?
   - **Recommended default:** COD enabled with verification **off** by default (toggleable in Settings), default max COD order ₹10,000 (`1000000` paise), and ₹49 (`4900` paise) COD fee.
8. **Exchanges in MVP (`App_Flow.md` §5.5 vs `TRD.md` §5.4):** Should P0 support automated linked replacement orders for exchanges, or same-price size/variant exchanges only?
   - **Recommended default:** Support same-price variant exchanges in P0 via a linked ₹0 replacement order (`orders.parent_order_id` + `returns.exchange_order_id`) created on QC pass; handle differential-price exchanges via refund + new order.
9. **Missing Schema Tables/Columns (`TRD.md` §5.4 Gaps):** May I add `shipping_rules`, `size_charts`, `redirects`, `admin_notifications`, `product_variants.updated_at`, `returns.qc_at`, and a recurring-expenses cron job (`expenses.recurring`)?
   - **Recommended default:** Yes—add them in Milestone 1/3/7/8 migrations using `TRD.md` §5.2 conventions.
10. **Seed Data & Credentials (`PRD.md` §12 & `TRD.md` §20):** Until you share the `thestylishworld.in` catalog export, GSTIN/state, Google OAuth creds, Razorpay keys, and SMTP/Resend keys, should we build against Razorpay test adapter, dev mailer, configurable `STORE_STATE_CODE`, and comprehensive seed data?
    - **Recommended default:** Yes—proceed with the swappable `PaymentProvider` (Razorpay + test mock), `Mailer` (SMTP/dev logger), env-configurable store state, and full 4-family seed data.
