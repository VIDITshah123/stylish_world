# Stylish World: Technical Requirements Document (TRD)

| | |
|---|---|
| **System** | Stylish World E-commerce Platform |
| **Version** | 1.0 (Draft for review) |
| **Date** | 7 December 2026 |
| **Audience** | Developers, reviewers, and AI coding agents implementing the system |
| **Companion docs** | `PRD.md` (what & why) · `App_Flow.md` (behaviour) · `UI_UX.md` (look & feel) |

> **Version note:** Library and framework versions are intentionally *not pinned* in this document. At project start, install the latest stable releases, pin them in `package.json`/lockfile, and re-check each library's maintenance status and security advisories.

---

## 0. Key Points to Remember

1. **Stack (fixed):** TypeScript · React + **Next.js** (App Router) · **Node.js** API · **SQLite** · **Google OAuth (OIDC)**. **Deployment is on hold**: see §17 for the constraints to honour now.
2. **Only the API process touches the database file.** The Next.js app never opens SQLite directly. This keeps SQLite's single-writer model safe and the architecture clean.
3. **Run exactly one API instance** per database file. Do not scale the API horizontally while on SQLite.
4. **Money = integer paise.** Dates = UTC ISO-8601 text in the DB, shown and bucketed in **IST**. IDs = ULIDs.
5. **Server is the source of truth** for price, tax, discount, shipping, and stock. The client never sends prices.
6. **Stock = append-only ledger + a derived level table**, updated atomically in transactions. Reservations prevent overselling.
7. **Cost snapshot on every order line** so historical profit never changes when costs change.
8. **Auth = BFF-style server sessions** (opaque cookie, HttpOnly, Secure, SameSite=Lax) over Google OIDC with PKCE, state and nonce. No JWTs in the browser, no passwords.
9. **Webhooks and order creation are idempotent.** Payment reconciliation job as a safety net.
10. **Wrap data access in a repository layer** and avoid SQLite-only tricks outside search (FTS5), so migrating to PostgreSQL later is contained.
11. **Back up from day one** (SQLite online backup API / `VACUUM INTO`), and test a restore.
12. **Everything configurable lives in environment variables or the `settings` table**, never in code (12-factor).

---

## 1. System Context and Goals

```mermaid
flowchart LR
  subgraph Clients
    S[Shopper browser / mobile]
    A[Owner & staff browser / mobile]
  end
  subgraph Server["Application (single host or split, see §17)"]
    W["Next.js app (web)\nstorefront + /admin UI"]
    API["Node.js API (Fastify)\nbusiness logic, jobs, webhooks"]
    DB[("SQLite (WAL)\n+ FTS5")]
    FS[["Media storage\n(local disk → object storage later)"]]
  end
  G[Google Identity]
  P[Payment gateway\n(Razorpay)]
  M[Email provider]
  C[Courier / aggregator\n(P1)]
  S --> W
  A --> W
  W -- "/api/v1/* (same-origin proxy)" --> API
  API --> DB
  API --> FS
  API <--> G
  API <--> P
  API --> M
  API <--> C
```

**Design goals:** correctness of money and stock above all; fast storefront; simple operations; clean upgrade path.

---

## 2. Architecture Decisions (ADR summary)

| ID | Decision | Rationale | Alternatives / revisit trigger |
|---|---|---|---|
| ADR-01 | **Separate Node API** (Fastify) + **Next.js** web app in a monorepo | Single owner of the SQLite file; background jobs and webhooks need a long-lived process; clear boundary for testing | Next.js route handlers only: simpler deploy but entangles DB ownership and jobs with the web tier |
| ADR-02 | **SQLite** in WAL mode via `better-sqlite3` | Chosen by owner; zero-ops, fast reads, ACID | Move to PostgreSQL if: multiple API instances needed, sustained write contention (`SQLITE_BUSY` under load), or analytics queries slow the store |
| ADR-03 | **Drizzle ORM** (type-safe, SQL-first) + SQL migrations | Close to SQL, works well with SQLite, light | Prisma also supports SQLite; choose one and stay consistent |
| ADR-04 | **Server-side sessions** (opaque token cookie) with Google OIDC code flow + PKCE, implemented in the API | Revocable, no token leakage to JS, simple with a same-origin proxy | Auth.js inside Next.js would split session logic across two services |
| ADR-05 | **Same-origin proxy**: Next.js rewrites `/api/v1/*` to the API | First-party cookies, no CORS, simpler CSRF story | Separate API subdomain needs careful cookie domain and CORS config |
| ADR-06 | **Zod schemas shared** between web and API (`packages/shared`) | One validation source; typed API contracts | OpenAPI generation can be added later |
| ADR-07 | **In-process job runner + DB outbox** (no Redis) | Fewer moving parts; durable via SQLite | Add a real queue if throughput or multi-instance requires it |
| ADR-08 | **FTS5** for search | Built into SQLite, no extra service | External search (Meilisearch/Typesense) if relevance needs grow |
| ADR-09 | **Weighted-average cost** for inventory valuation | Simple, audit-friendly for a small catalogue | FIFO layers later if required by accounting |
| ADR-10 | **Razorpay** as default payment gateway (swappable behind an interface) | Common in India: UPI, cards, netbanking, wallets | Owner may choose another provider (PRD Q4) |

---

## 3. Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| Language | **TypeScript** (strict) everywhere | |
| Runtime | **Node.js** (current Active LTS) | Pin in `.nvmrc` and `engines` |
| Package manager | **pnpm** workspaces (+ Turborepo optional) | |
| Frontend | **React** + **Next.js** (App Router, Server Components) | SSR/ISR for SEO and speed |
| Styling | **Tailwind CSS** with CSS-variable design tokens (`UI_UX.md` §3) | |
| UI primitives | Headless accessible primitives (Radix UI or equivalent) styled by tokens | |
| Data fetching (client) | **TanStack Query** (admin & interactive islands); Server Components for storefront | |
| Tables / charts (admin) | **TanStack Table**, **Recharts** (or visx) | |
| Forms | **React Hook Form** + **Zod** resolver | |
| Icons | **Lucide** (thin stroke, matched to brand) | |
| Gallery / carousel | **Embla Carousel** | |
| Backend framework | **Fastify** (alt: Express) | Schema validation, logging, plugin model |
| Validation | **Zod** (shared) | |
| DB driver / ORM | **better-sqlite3** + **Drizzle ORM** + **drizzle-kit** migrations | |
| OIDC | **openid-client** (or equivalent certified library) | Don't hand-roll crypto |
| Images | **sharp** | Resize, convert to AVIF/WebP, strip EXIF |
| Email | Provider-agnostic `Mailer` (SMTP / Resend / SES) + React Email or MJML templates | |
| PDFs (invoice, packing slip) | `pdfkit` or `@react-pdf/renderer` | |
| Scheduling | `node-cron` + DB-backed outbox | |
| Logging | **pino** (JSON) | |
| Errors | Sentry (optional) | |
| Testing | **Vitest**, **Playwright**, Fastify `inject` for API tests, **axe** for a11y | |
| Lint/format | ESLint + Prettier + `tsc --noEmit` | |
| CI | GitHub Actions (build, typecheck, lint, tests, Lighthouse CI) | CI is fine even while deployment is on hold |

---

## 4. Repository Layout

```
stylish-world/
├─ apps/
│  ├─ web/                      # Next.js (storefront + /admin)
│  │  ├─ app/
│  │  │  ├─ (shop)/             # home, c/[...slug], p/[slug], search, bag, pages
│  │  │  ├─ (checkout)/         # checkout, order-confirmation
│  │  │  ├─ (account)/          # account, orders, addresses, wishlist
│  │  │  ├─ (admin)/admin/      # dashboard, catalog, inventory, orders, finance, ...
│  │  │  └─ sign-in/            # sign-in landing (Google button)
│  │  ├─ components/            # ui/ (primitives), shop/, admin/
│  │  ├─ lib/                   # api client, formatters, seo helpers
│  │  └─ styles/tokens.css
│  └─ api/
│     ├─ src/
│     │  ├─ server.ts           # bootstrap, plugins, graceful shutdown
│     │  ├─ config/             # env parsing (zod), constants
│     │  ├─ db/                 # connection, pragmas, schema.ts, migrations/, seed/
│     │  ├─ modules/
│     │  │  ├─ auth/ users/ staff/ catalog/ inventory/ purchasing/
│     │  │  ├─ cart/ pricing/ checkout/ orders/ payments/ shipping/
│     │  │  ├─ returns/ coupons/ reviews/ cms/ finance/ reports/
│     │  │  ├─ notifications/ tasks/ settings/ audit/ media/
│     │  │  └─ (each: routes.ts, service.ts, repo.ts, schemas.ts, *.test.ts)
│     │  ├─ jobs/               # scheduler + job handlers
│     │  ├─ integrations/       # google/, razorpay/, mailer/, courier/
│     │  └─ lib/                # money, ids, time, errors, logger, rbac
│     └─ test/
├─ packages/
│  ├─ shared/                   # zod schemas, types, enums, money & tax utils, constants
│  └─ config/                   # tsconfig, eslint, prettier presets
├─ data/                        # *.db (gitignored)
├─ uploads/                     # media (gitignored)
├─ docs/                        # PRD.md, TRD.md, App_Flow.md, UI_UX.md
├─ .env.example
└─ package.json / pnpm-workspace.yaml
```

**Layering rule (API):** `routes → service → repo → db`. Routes validate and authorize only. Services hold business logic and own transactions. Repos contain SQL/ORM. Pure logic (pricing, tax, P&L maths) lives in side-effect-free functions with heavy unit tests.

---

## 5. Database Design (SQLite)

### 5.1 Connection and Pragmas
Applied on every connection at startup:

```sql
PRAGMA journal_mode = WAL;        -- concurrent readers with one writer
PRAGMA synchronous  = NORMAL;     -- safe with WAL, much faster than FULL
PRAGMA foreign_keys = ON;         -- must be set per connection
PRAGMA busy_timeout = 5000;       -- wait up to 5 s for the write lock
PRAGMA temp_store   = MEMORY;
PRAGMA cache_size   = -64000;     -- ~64 MB page cache
PRAGMA wal_autocheckpoint = 1000;
```

### 5.2 Conventions
| Topic | Convention |
|---|---|
| IDs | ULID as `TEXT` (sortable, no coordination). Human-readable `order_no` (`SW-2026-000123`) from a counter table |
| Money | `INTEGER` **paise**; columns end in `_paise`; never `REAL` |
| Tax rate | `INTEGER` basis points (`_bp`): 5% = 500, 18% = 1800 |
| Timestamps | `TEXT` ISO-8601 UTC (`strftime('%Y-%m-%dT%H:%M:%fZ','now')`). Convert to IST only at the edge. IST day bucket: `date(ts, '+330 minutes')` |
| Booleans | `INTEGER` 0/1 with `CHECK` |
| JSON | `TEXT` guarded by `CHECK (json_valid(col))` (attributes, address snapshots, raw gateway payloads) |
| Deletion | Soft delete / status flags for business entities; hard delete only for ephemeral data (expired sessions, carts) |
| Write transactions | Use `BEGIN IMMEDIATE` (better-sqlite3 `.immediate()`) for anything that reads then writes, to avoid upgrade-deadlock `SQLITE_BUSY` |
| Migrations | Forward-only, versioned SQL via drizzle-kit; run automatically in dev, explicitly in prod |

### 5.3 Entity Overview

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ ADDRESSES : has
  USERS ||--o{ ORDERS : places
  CATEGORIES ||--o{ PRODUCTS : contains
  BRANDS ||--o{ PRODUCTS : makes
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  PRODUCTS ||--o{ PRODUCT_IMAGES : has
  PRODUCT_VARIANTS ||--|| INVENTORY_LEVELS : tracks
  PRODUCT_VARIANTS ||--o{ INVENTORY_MOVEMENTS : logs
  PRODUCT_VARIANTS ||--o{ STOCK_RESERVATIONS : reserves
  ORDERS ||--o{ ORDER_ITEMS : contains
  ORDERS ||--o{ PAYMENTS : paid_by
  ORDERS ||--o{ SHIPMENTS : shipped_in
  ORDERS ||--o{ RETURNS : may_have
  RETURNS ||--o{ RETURN_ITEMS : lists
  ORDERS ||--o{ REFUNDS : refunded_by
  COUPONS ||--o{ COUPON_REDEMPTIONS : used_in
  SUPPLIERS ||--o{ PURCHASE_ORDERS : receives
  PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : lists
  EXPENSE_CATEGORIES ||--o{ EXPENSES : groups
  USERS ||--o{ AUDIT_LOGS : performs
```

### 5.4 Core Schema (DDL reference)

> This is the authoritative shape. Implement in Drizzle `schema.ts` and generate migrations. `ts()` below means `TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))`.

```sql
-- ===== Identity & access =====
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  google_sub    TEXT NOT NULL UNIQUE,                 -- stable Google subject id
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email_verified INTEGER NOT NULL DEFAULT 1 CHECK (email_verified IN (0,1)),
  name          TEXT,
  avatar_url    TEXT,
  phone         TEXT,                                  -- E.164, collected at first checkout
  role          TEXT NOT NULL DEFAULT 'customer'
                CHECK (role IN ('customer','owner','manager','inventory','fulfilment','support','accountant')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at TEXT
);

CREATE TABLE staff_invites (
  id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, role TEXT NOT NULL,
  invited_by TEXT NOT NULL REFERENCES users(id), status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending','accepted','revoked')), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,                       -- SHA-256 of the opaque cookie token
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT NOT NULL,
  expires_at   TEXT NOT NULL,                          -- sliding for customers, shorter for staff
  absolute_expires_at TEXT NOT NULL,
  ip TEXT, user_agent TEXT, reauth_at TEXT             -- reauth_at supports step-up auth
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE addresses (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT, full_name TEXT NOT NULL, phone TEXT NOT NULL,
  line1 TEXT NOT NULL, line2 TEXT, landmark TEXT, city TEXT NOT NULL,
  state_code TEXT NOT NULL,                            -- GST state code, e.g. '24'
  pincode TEXT NOT NULL CHECK (length(pincode)=6),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ===== Catalogue =====
CREATE TABLE categories (
  id TEXT PRIMARY KEY, parent_id TEXT REFERENCES categories(id),
  name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  family TEXT NOT NULL CHECK (family IN ('clothing','shoes','watches','perfumes','other')), -- drives attribute template
  sort_order INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1,
  image_url TEXT, seo_title TEXT, seo_description TEXT
);

CREATE TABLE brands (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, logo_url TEXT
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  brand_id TEXT REFERENCES brands(id),
  name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  short_description TEXT, description TEXT,            -- sanitised rich text/markdown
  attributes TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(attributes)),  -- family-specific, validated by zod
  option_names TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(option_names)), -- e.g. ["Size","Colour"]
  hsn_code TEXT, tax_rate_bp INTEGER NOT NULL DEFAULT 0,
  shipping_class TEXT NOT NULL DEFAULT 'standard' CHECK (shipping_class IN ('standard','fragile','restricted')),
  returnable INTEGER NOT NULL DEFAULT 1, return_window_days INTEGER,   -- NULL = category/store default
  country_of_origin TEXT, warranty_months INTEGER,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  publish_at TEXT, tags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags)),
  size_chart_id TEXT, seo_title TEXT, seo_description TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_products_category_status ON products(category_id, status);

CREATE TABLE product_variants (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE, barcode TEXT,
  option_values TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(option_values)),  -- {"Size":"9","Colour":"Black"}
  mrp_paise INTEGER NOT NULL CHECK (mrp_paise >= 0),
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),          -- selling price, GST-inclusive
  cost_paise INTEGER,                                              -- latest purchase cost (NULL = missing → warning)
  weight_g INTEGER, low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  image_id TEXT, is_active INTEGER NOT NULL DEFAULT 1,
  CHECK (price_paise <= mrp_paise)
);
CREATE INDEX idx_variants_product ON product_variants(product_id);

CREATE TABLE product_images (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id TEXT REFERENCES product_variants(id) ON DELETE SET NULL,
  url TEXT NOT NULL, alt TEXT, width INTEGER, height INTEGER, sort_order INTEGER NOT NULL DEFAULT 0
);

-- ===== Inventory =====
CREATE TABLE inventory_levels (                          -- derived, always updated in same txn as movements
  variant_id TEXT PRIMARY KEY REFERENCES product_variants(id),
  on_hand INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  avg_cost_paise INTEGER NOT NULL DEFAULT 0,             -- weighted average
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (reserved <= on_hand)                            -- DB-level oversell guard
);

CREATE TABLE inventory_movements (                       -- APPEND-ONLY ledger
  id TEXT PRIMARY KEY, variant_id TEXT NOT NULL REFERENCES product_variants(id),
  type TEXT NOT NULL CHECK (type IN ('stock_in','sale','return_restock','adjustment','write_off','correction')),
  qty_delta INTEGER NOT NULL CHECK (qty_delta <> 0),     -- signed
  unit_cost_paise INTEGER,                               -- for stock_in/return_restock
  ref_type TEXT, ref_id TEXT,                            -- 'order','purchase_order','stock_count',...
  reason TEXT, actor_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_movements_variant ON inventory_movements(variant_id, created_at);
CREATE TRIGGER trg_movements_no_update BEFORE UPDATE ON inventory_movements
  BEGIN SELECT RAISE(ABORT,'inventory_movements is append-only'); END;
CREATE TRIGGER trg_movements_no_delete BEFORE DELETE ON inventory_movements
  BEGIN SELECT RAISE(ABORT,'inventory_movements is append-only'); END;

CREATE TABLE stock_reservations (
  id TEXT PRIMARY KEY, variant_id TEXT NOT NULL REFERENCES product_variants(id),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('order','cart')), owner_id TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0), expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','committed','released','expired'))
);
CREATE INDEX idx_reservations_expiry ON stock_reservations(status, expires_at);

-- ===== Cart =====
CREATE TABLE carts (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  anon_token_hash TEXT UNIQUE,                           -- anonymous bag cookie (hashed)
  coupon_code TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE cart_items (
  id TEXT PRIMARY KEY, cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES product_variants(id), qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 20),
  UNIQUE (cart_id, variant_id)
);

-- ===== Promotions =====
CREATE TABLE coupons (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type TEXT NOT NULL CHECK (type IN ('percent','fixed','free_shipping')),
  value INTEGER NOT NULL DEFAULT 0,                      -- percent in bp (1000 = 10%) or paise
  max_discount_paise INTEGER, min_subtotal_paise INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT, ends_at TEXT, usage_limit INTEGER, per_user_limit INTEGER NOT NULL DEFAULT 1,
  scope TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(scope)),   -- category/product/brand ids
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE coupon_redemptions (
  id TEXT PRIMARY KEY, coupon_id TEXT NOT NULL REFERENCES coupons(id),
  user_id TEXT NOT NULL REFERENCES users(id), order_id TEXT NOT NULL, discount_paise INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ===== Orders =====
CREATE TABLE order_counters (scope TEXT PRIMARY KEY, next_value INTEGER NOT NULL);  -- 'order:2026', 'invoice:2026-27'

CREATE TABLE orders (
  id TEXT PRIMARY KEY, order_no TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users(id),
  channel TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web','instagram','whatsapp','phone','store','other')),
  status TEXT NOT NULL CHECK (status IN ('pending_payment','awaiting_verification','confirmed','packed',
        'shipped','delivered','cancelled','rto','partially_returned','returned')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('online','cod')),
  payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN ('pending','paid','failed','partially_refunded','refunded')),
  subtotal_paise INTEGER NOT NULL,                       -- Σ unit_price × qty (before discount)
  discount_paise INTEGER NOT NULL DEFAULT 0, shipping_paise INTEGER NOT NULL DEFAULT 0,
  cod_fee_paise INTEGER NOT NULL DEFAULT 0, total_paise INTEGER NOT NULL,   -- amount payable, GST-inclusive
  tax_paise INTEGER NOT NULL DEFAULT 0,                  -- GST included in total
  coupon_code TEXT,
  customer_email TEXT, customer_phone TEXT,
  shipping_address TEXT NOT NULL CHECK (json_valid(shipping_address)),   -- immutable snapshot
  billing_address  TEXT CHECK (billing_address IS NULL OR json_valid(billing_address)),
  supply_state_code TEXT NOT NULL,                       -- drives CGST/SGST vs IGST
  invoice_no TEXT UNIQUE, invoice_date TEXT,
  gateway_fee_paise INTEGER, courier_cost_paise INTEGER, packaging_cost_paise INTEGER,  -- actuals; NULL until known
  notes TEXT, idempotency_key TEXT UNIQUE,
  placed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT, shipped_at TEXT, delivered_at TEXT, cancelled_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_orders_status_date ON orders(status, placed_at);
CREATE INDEX idx_orders_user ON orders(user_id, placed_at);
CREATE INDEX idx_orders_confirmed ON orders(confirmed_at);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  sku TEXT NOT NULL, product_name TEXT NOT NULL, variant_title TEXT, image_url TEXT, -- snapshots
  qty INTEGER NOT NULL CHECK (qty > 0), returned_qty INTEGER NOT NULL DEFAULT 0,
  unit_price_paise INTEGER NOT NULL,                     -- GST-inclusive, pre-discount
  discount_paise INTEGER NOT NULL DEFAULT 0,             -- allocated order discount (largest-remainder)
  line_total_paise INTEGER NOT NULL,                     -- after discount, GST-inclusive
  tax_rate_bp INTEGER NOT NULL, tax_paise INTEGER NOT NULL, hsn_code TEXT,
  unit_cost_paise INTEGER,                               -- COGS SNAPSHOT at confirmation
  CHECK (returned_qty <= qty)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_variant ON order_items(variant_id);

CREATE TABLE payments (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  provider TEXT NOT NULL, provider_order_id TEXT, provider_payment_id TEXT UNIQUE,
  amount_paise INTEGER NOT NULL, method TEXT,            -- upi/card/netbanking/wallet/cod
  status TEXT NOT NULL CHECK (status IN ('created','authorized','captured','failed','refunded')),
  fee_paise INTEGER, raw TEXT CHECK (raw IS NULL OR json_valid(raw)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT
);

CREATE TABLE webhook_events (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT NOT NULL, type TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)), status TEXT NOT NULL DEFAULT 'received'
  CHECK (status IN ('received','processed','failed','ignored')), error TEXT,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), processed_at TEXT,
  UNIQUE (provider, event_id)                            -- idempotency
);

CREATE TABLE shipments (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  courier TEXT NOT NULL, awb TEXT, tracking_url TEXT, weight_g INTEGER, cost_paise INTEGER,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','picked_up','in_transit','out_for_delivery',
        'delivered','failed_attempt','rto_initiated','rto_received')),
  shipped_at TEXT, delivered_at TEXT, last_event TEXT
);

-- ===== Returns & refunds =====
CREATE TABLE returns (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('return','exchange')),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','rejected',
        'in_transit','received','qc_passed','qc_failed','refunded','closed')),
  reason_code TEXT NOT NULL, reason_text TEXT, photos TEXT NOT NULL DEFAULT '[]',
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), decided_by TEXT REFERENCES users(id),
  decided_at TEXT, received_at TEXT
);
CREATE TABLE return_items (
  id TEXT PRIMARY KEY, return_id TEXT NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  order_item_id TEXT NOT NULL REFERENCES order_items(id), qty INTEGER NOT NULL CHECK (qty > 0),
  condition TEXT CHECK (condition IN ('sellable','damaged')), restock INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE refunds (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), return_id TEXT REFERENCES returns(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0), tax_paise INTEGER NOT NULL DEFAULT 0,
  method TEXT NOT NULL CHECK (method IN ('original','bank_transfer','upi','store_credit')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  provider_refund_id TEXT, created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), processed_at TEXT
);

-- ===== Purchasing =====
CREATE TABLE suppliers (id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT, gstin TEXT, notes TEXT);
CREATE TABLE purchase_orders (
  id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL REFERENCES suppliers(id), po_no TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ordered','partially_received','received','cancelled')),
  total_paise INTEGER NOT NULL DEFAULT 0, paid_paise INTEGER NOT NULL DEFAULT 0, ordered_at TEXT, notes TEXT
);
CREATE TABLE purchase_order_items (
  id TEXT PRIMARY KEY, po_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  qty_ordered INTEGER NOT NULL, qty_received INTEGER NOT NULL DEFAULT 0, unit_cost_paise INTEGER NOT NULL
);

-- ===== Finance =====
CREATE TABLE expense_categories (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'operating' CHECK (kind IN ('operating','fulfilment','other')), is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE expenses (
  id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES expense_categories(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0), gst_paise INTEGER NOT NULL DEFAULT 0,
  expense_date TEXT NOT NULL,                            -- 'YYYY-MM-DD' (IST calendar date)
  vendor TEXT, notes TEXT, attachment_url TEXT,
  recurrence TEXT CHECK (recurrence IN ('monthly','quarterly','yearly')), parent_expense_id TEXT REFERENCES expenses(id),
  created_by TEXT REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_expenses_date ON expenses(expense_date);

CREATE TABLE daily_metrics (                             -- rebuildable cache for dashboard speed
  day TEXT PRIMARY KEY, orders INTEGER, units INTEGER, net_revenue_paise INTEGER, cogs_paise INTEGER,
  fulfilment_paise INTEGER, gateway_fees_paise INTEGER, writeoffs_paise INTEGER, expenses_paise INTEGER,
  computed_at TEXT NOT NULL
);

-- ===== Content, reviews, ops, platform =====
CREATE TABLE pages (id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, is_published INTEGER NOT NULL DEFAULT 1);
CREATE TABLE cms_blocks (id TEXT PRIMARY KEY, placement TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload)),
  sort_order INTEGER NOT NULL DEFAULT 0, starts_at TEXT, ends_at TEXT, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE reviews (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), user_id TEXT NOT NULL REFERENCES users(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id), rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), title TEXT, body TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','hidden')), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, order_item_id));
CREATE TABLE wishlist_items (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES products(id), PRIMARY KEY (user_id, product_id));
CREATE TABLE serviceable_pincodes (pincode TEXT PRIMARY KEY, state_code TEXT, city TEXT, cod_allowed INTEGER NOT NULL DEFAULT 1, eta_min_days INTEGER, eta_max_days INTEGER, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual','auto')), ref_type TEXT, ref_id TEXT,
  assignee_id TEXT REFERENCES users(id), due_date TEXT, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed')), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK (json_valid(value)), updated_by TEXT, updated_at TEXT);
CREATE TABLE outbox (                                    -- emails & async side-effects
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_outbox_due ON outbox(status, next_attempt_at);

CREATE TABLE audit_logs (                                -- APPEND-ONLY
  id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), action TEXT NOT NULL,
  entity_type TEXT NOT NULL, entity_id TEXT, before TEXT, after TEXT, ip TEXT, user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at);
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT,'audit_logs is append-only'); END;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT,'audit_logs is append-only'); END;
```

### 5.5 Full-Text Search (FTS5)
```sql
CREATE VIRTUAL TABLE product_search USING fts5(
  name, brand, category, tags, skus, description,
  tokenize = 'porter unicode61 remove_diacritics 2',
  prefix = '2 3'                                          -- fast "type-ahead" suggestions
);
```
Rows are written in the **same transaction** as product changes (application code or triggers). Ranking via `bm25()` with column weights (name highest). Only `active` products are indexed. Typo tolerance (optional later): trigram index or an external engine.

### 5.6 Concurrency Pattern: Reserving Stock
The `CHECK (reserved <= on_hand)` constraint makes overselling impossible even if application logic has a bug. Reservation is a conditional update inside an immediate transaction:

```ts
// better-sqlite3 style
const reserve = db.prepare(`
  UPDATE inventory_levels
     SET reserved = reserved + @qty, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
   WHERE variant_id = @variantId AND on_hand - reserved >= @qty`);

const tx = db.transaction((lines, ownerId, expiresAt) => {
  for (const l of lines) {
    if (reserve.run({ variantId: l.variantId, qty: l.qty }).changes === 0) throw new OutOfStockError(l.variantId);
    insertReservation.run({ id: ulid(), ...l, ownerId, expiresAt });
  }
});
tx.immediate(lines, orderId, expiresAt);   // BEGIN IMMEDIATE
```

**Commit on payment:** inside one transaction: reservations → `committed`; `on_hand -= qty` and `reserved -= qty`; insert `inventory_movements(type='sale', qty_delta=-qty)`; set `order_items.unit_cost_paise = inventory_levels.avg_cost_paise`.

### 5.7 Weighted-Average Cost
On `stock_in` of `q` units at cost `c` with existing `on_hand = h` and `avg = a`:
`new_avg = round((h·a + q·c) / (h + q))`. Sales do not change the average. Returns restocked as *sellable* re-enter at the **original snapshotted cost** of the returned line (reverses COGS exactly) and the average is recomputed with the same formula.

### 5.8 Indexing and Performance Notes
- Index every foreign key used in joins and every filter/sort column on list screens (see DDL).
- Use **keyset pagination** (`WHERE (placed_at, id) < (?, ?) ORDER BY placed_at DESC, id DESC LIMIT ?`) for orders and ledger; offset is fine for small admin lists.
- Keep write transactions short: no network calls (payment, email, courier) *inside* a transaction.
- Run `PRAGMA optimize` periodically and `ANALYZE` after bulk imports.
- Heavy reports read from `daily_metrics` (rebuildable from base tables) to keep dashboards instant.

### 5.9 Backups and Restore
| Item | Requirement |
|---|---|
| Method | Nightly job using SQLite online backup (`db.backup()`) or `VACUUM INTO 'backup.db'`, then integrity check (`PRAGMA integrity_check`) |
| Retention | Daily × 14, weekly × 8, monthly × 12 (adjust to legal retention guidance for tax records) |
| Off-site | Copy to a second location (object storage or another machine). A backup on the same disk is not a backup |
| Continuous | When deployed, add streaming replication (e.g. **Litestream**) for near-zero RPO |
| Restore drill | Documented script `pnpm db:restore <file>`; rehearsed before launch and quarterly |
| Uploads | Back up `uploads/` alongside the database |

### 5.10 Future PostgreSQL Migration Readiness
Use Drizzle's dialect-agnostic patterns where possible; confine SQLite specifics (FTS5, `strftime` defaults, `json_valid`) to a small `db/sqlite-specific/` area; keep money/time conventions identical; all multi-step writes go through services (not triggers) except the append-only guards.

---

## 6. Domain Logic

### 6.1 Pricing and Tax Engine (pure functions in `packages/shared`)
**Inputs:** bag lines (variant, qty), coupon, shipping address (state, pincode), payment method, settings. **Outputs:** per-line and order-level totals.

Steps (deterministic, unit-tested with property tests):
1. Line gross = `unit_price_paise × qty` (GST-inclusive).
2. Eligible discount (coupon scope, min subtotal, caps) → **allocate across lines** with the *largest-remainder method* so allocated paise sum exactly to the order discount.
3. Line total = gross − allocated discount.
4. **GST per line (tax-inclusive):** `tax = round(line_total × rate_bp / (10000 + rate_bp))`, half-up. Net = line_total − tax.
5. Intra-state (supply state = store state): `CGST = floor(tax/2)`, `SGST = tax − CGST`; inter-state: `IGST = tax`.
6. Shipping from rules (flat / free-above / weight, if any) and COD fee, each with their own GST treatment per settings.
7. `total = Σ line_total + shipping + cod_fee`; rounding to whole rupees is **not** applied unless configured.

> Rates and HSN mappings come from product data and settings. They are configuration, not code. Confirm with your CA.

### 6.2 Order State Machine
Enforced in `orders/service.ts` via an explicit transition table. Illegal transitions throw `409`.

```
pending_payment ──paid──────────────▶ confirmed
pending_payment ──timeout/failed────▶ cancelled
awaiting_verification (COD) ─verify─▶ confirmed
awaiting_verification ─reject/timeout▶ cancelled
confirmed ─pack─▶ packed ─ship─▶ shipped ─deliver─▶ delivered
confirmed|packed ─cancel─▶ cancelled      (stock released + refund if prepaid)
shipped ─courier RTO─▶ rto                (restock after QC, shipping loss recorded)
delivered ─return(s)─▶ partially_returned | returned
```
Full diagrams and edge cases: `App_Flow.md` §7.

### 6.3 Order Creation and Payment (Razorpay default)
```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as API
  participant D as SQLite
  participant R as Razorpay
  B->>A: POST /checkout/quote (bag, address, coupon)
  A-->>B: server-calculated totals
  B->>A: POST /checkout/orders (Idempotency-Key)
  A->>D: BEGIN IMMEDIATE · create order (pending_payment) · reserve stock · COMMIT
  A->>R: Create Razorpay order (amount in paise, receipt = order_no)
  R-->>A: provider_order_id
  A-->>B: order_no, provider_order_id, key_id
  B->>R: Open Checkout, customer pays
  R-->>B: payment_id + signature
  B->>A: POST /payments/razorpay/verify
  A->>A: Verify HMAC-SHA256 signature with key secret
  A->>D: Commit stock, snapshot cost, mark paid → confirmed (idempotent)
  A-->>B: order confirmed
  R-->>A: Webhook payment.captured / order.paid (signed)
  A->>D: Insert webhook_events (unique) → process once
  A->>A: Enqueue emails (outbox)
```
Rules: webhook handler verifies the **signature on the raw body**; unique `(provider,event_id)` ensures once-only processing; the verify endpoint and webhook may arrive in either order. A **reconciliation job** (every 5 min) queries the gateway for orders stuck in `pending_payment` > 10 min and resolves them. Refunds call the gateway API, store `provider_refund_id`, and settle via webhook. *Follow the gateway's current documentation at integration time.*

### 6.4 COD Orders
Eligibility: `serviceable_pincodes.cod_allowed`, order total ≤ `settings.cod.max_order_paise`, optional COD fee. Optional verification step (`awaiting_verification`) via phone confirmation or OTP. Stock is committed on confirmation. Payment status becomes `paid` when the courier remits/Owner marks collected.

### 6.5 Finance Calculations
Revenue recognised at `confirmed_at` (order-date basis). Using order lines with status in (`confirmed`…`delivered`, `partially_returned`, `returned`), computed in IST day buckets:

```sql
-- Example: net sales ex-GST and COGS for [:from, :to) IST (converted to UTC bounds by the app)
SELECT
  SUM(oi.line_total_paise - oi.tax_paise)                          AS net_sales_ex_gst_paise,   -- after discounts
  SUM(oi.unit_cost_paise * oi.qty)                                  AS cogs_paise,
  SUM(CAST(ROUND(oi.unit_price_paise * oi.qty * 10000.0 / (10000 + oi.tax_rate_bp)) AS INTEGER)
      - (oi.line_total_paise - oi.tax_paise))                       AS discounts_ex_gst_paise
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.confirmed_at >= :fromUtc AND o.confirmed_at < :toUtc
  AND o.status NOT IN ('pending_payment','awaiting_verification','cancelled');
```
Refunds (revenue reversal, ex-GST) are summed by `refunds.processed_at`; returned-and-restocked COGS is reversed on the QC-pass date; write-offs come from `inventory_movements(type='write_off')` valued at cost; operating expenses from `expenses` by `expense_date`; gateway fees and courier costs from `orders`/`shipments`. Cancelled pre-shipment orders appear as refunds in the period of cancellation. The formula table is in `PRD.md` §9. **Acceptance:** P&L totals must equal the sum of drill-down rows and the CSV export to the paise (automated reconciliation test).

---

## 7. Authentication and Authorization

### 7.1 Google OAuth 2.0 / OIDC (Authorization Code + PKCE)
| Item | Decision |
|---|---|
| Scopes | `openid email profile` only |
| Flow | API-initiated: `/api/v1/auth/google/start` → Google → `/api/v1/auth/google/callback` |
| Protections | `state` (CSRF), `nonce` (replay), **PKCE** `code_verifier/challenge`; both stored in a short-lived, signed, HttpOnly cookie (10 min) |
| ID-token checks | Signature (Google JWKS), `iss`, `aud` = our client id, `exp`, `nonce`, `email_verified = true` |
| Identity key | `sub` (not email) is the stable identifier; email updated if changed |
| Sign-up | First valid sign-in creates `users` row with role `customer` |
| Staff | If email matches a pending `staff_invites` row (or equals `OWNER_EMAIL`), role is assigned on first sign-in |
| Return URL | `returnTo` accepted only if it is a relative, allow-listed path (prevents open redirect) |
| Redirect URIs | Registered in Google Cloud Console per environment (local, staging, production) |
| Blocked users | `status='blocked'` → sign-in refused and sessions revoked |

### 7.2 Sessions
- Opaque 256-bit random token in cookie `sw_sid` (`HttpOnly; Secure; SameSite=Lax; Path=/`; `__Host-` prefix in production). Only the **SHA-256 hash** is stored.
- Customers: sliding 30-day idle expiry, 90-day absolute. **Staff:** 8-hour idle, 12-hour absolute (recommended defaults, configurable).
- Session id **rotated** at sign-in and on privilege change. "Log out everywhere" deletes all rows for the user.
- **Step-up re-auth** for sensitive staff actions (issue refund, change settings/roles, export financial data): require recent `reauth_at` (≤ 10 min) via Google re-prompt (`max_age=0`/`prompt=login`).
- Anonymous bag identified by a separate hashed `sw_bag` cookie; merged into the user's cart at sign-in.

### 7.3 CSRF and CORS
Same-origin proxy means no CORS needed (API denies cross-origin by default). State-changing requests require: `SameSite=Lax` cookie **and** `Origin`/`Sec-Fetch-Site` verification **and** a custom header (`X-SW-CSRF`) bound to the session for browser calls.

### 7.4 Authorization (RBAC)
Permission keys checked by an API `requirePermission()` guard on every route (deny by default):

| Permission | owner | manager | inventory | fulfilment | support | accountant |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `catalog:read` / `catalog:write` | ✔ / ✔ | ✔ / ✔ | ✔ / ✔ | ✔ / – | ✔ / – | ✔ / – |
| `inventory:read` / `inventory:write` | ✔ / ✔ | ✔ / ✔ | ✔ / ✔ | ✔ / – | – / – | ✔ / – |
| `cost:read` | ✔ | ✔ | ✔ | – | – | ✔ |
| `orders:read` / `orders:process` | ✔ / ✔ | ✔ / ✔ | ✔ / – | ✔ / ✔ | ✔ / ✔ | ✔ / – |
| `refunds:approve` | ✔ | ✔ | – | – | – | – |
| `returns:manage` | ✔ | ✔ | – | – | ✔ | – |
| `customers:read` / `customers:write` | ✔ / ✔ | ✔ / ✔ | – | ✔ / – | ✔ / ✔ | ✔ / – |
| `coupons:write`, `cms:write` | ✔ | ✔ | – | – | – | – |
| `expenses:write` | ✔ | ✔ | – | – | – | ✔ |
| `finance:read` | ✔ | ✔ | – | – | – | ✔ |
| `staff:manage`, `settings:manage`, `integrations:manage` | ✔ | – | – | – | – | – |
| `audit:read` | ✔ | ✔ | – | – | – | ✔ |

Field-level rules: staff without `cost:read` never receive `cost_paise`/margin fields in API responses. Customers can only access their own resources (ownership check on every `/me/*` route). The Next.js middleware may redirect unauthenticated users for UX, but **authorization lives only in the API**.

---

## 8. API Design

**Style:** REST over JSON, versioned at `/api/v1`. Zod validates every request (body, query, params); responses are typed from shared schemas. Time in ISO-8601 UTC; money as integer paise with `currency: "INR"`.

**Errors (consistent shape):**
```json
{ "error": { "code": "OUT_OF_STOCK", "message": "Only 1 left in size 9.", "details": { "variantId": "01J..." }, "requestId": "01J..." } }
```
Status codes: 400 validation · 401 unauthenticated · 403 forbidden · 404 not found · 409 conflict/invalid state · 422 business-rule violation · 429 rate limited · 5xx server (never leak internals).

**Conventions:** `Idempotency-Key` header on `POST /checkout/orders` and refund creation · pagination `?limit=&cursor=` (keyset) or `?page=&pageSize=` for small admin lists · filtering and sorting via explicit allow-listed query params · `ETag`/`If-Match` on admin edits to prevent lost updates (`updated_at` version check).

### 8.1 Public and Customer Endpoints
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/auth/google/start` | Begin OAuth (`returnTo`) | – |
| GET | `/auth/google/callback` | Complete OAuth, create session | – |
| POST | `/auth/logout` · `/auth/logout-all` | End session(s) | user |
| GET / PATCH | `/me` | Profile (name, phone) | user |
| GET | `/catalog/categories` · `/catalog/brands` | Navigation data | – |
| GET | `/catalog/products` | Listing with filters, sort, pagination | – |
| GET | `/catalog/products/:slug` | Product detail with variants and live availability | – |
| GET | `/catalog/search?q=` · `/catalog/suggest?q=` | FTS5 search / type-ahead | – |
| GET | `/catalog/serviceability/:pincode` | Delivery ETA, COD allowed | – |
| GET | `/cart` | Current bag (anon cookie or user) | – |
| POST / PATCH / DELETE | `/cart/items` · `/cart/items/:id` | Modify bag | – |
| POST / DELETE | `/cart/coupon` | Apply/remove coupon | – |
| POST | `/checkout/quote` | Server-calculated totals | user |
| POST | `/checkout/orders` | Create order + reserve stock (idempotent) | user |
| POST | `/payments/razorpay/verify` | Verify client payment signature | user |
| POST | `/webhooks/razorpay` | Gateway webhook (signature-verified, raw body) | signature |
| GET / POST / PATCH / DELETE | `/me/addresses` | Address book | user |
| GET | `/me/orders` · `/me/orders/:orderNo` | Orders and tracking | user |
| POST | `/me/orders/:orderNo/cancel` | Cancel before shipment | user |
| POST | `/me/orders/:orderNo/returns` | Request return/exchange | user |
| GET | `/me/orders/:orderNo/invoice` | Invoice PDF | user |
| GET / PUT / DELETE | `/me/wishlist` | Wishlist (P1) | user |
| POST | `/me/reviews` | Review a delivered product (P1) | user |
| GET | `/cms/home` · `/cms/pages/:slug` | Storefront content | – |

### 8.2 Admin Endpoints (prefix `/admin`, permission in brackets)
| Area | Endpoints |
|---|---|
| Dashboard | `GET /dashboard?range=` `[finance:read or orders:read]` |
| Catalogue | `GET/POST /products` · `GET/PATCH/DELETE(archive) /products/:id` · `POST /products/:id/variants` · `PATCH /variants/:id` · `POST /products/:id/images` (multipart) · `PATCH /images/reorder` · `GET/POST/PATCH /categories` · `/brands` · `POST /products/import` (dry-run + commit) · `GET /products/export` `[catalog:*]` |
| Inventory | `GET /inventory` · `GET /inventory/ledger?variantId=` · `POST /inventory/adjust` · `POST /inventory/stock-in` · `POST /inventory/stock-count` `[inventory:*]` |
| Purchasing (P1) | `/suppliers` · `/purchase-orders` · `POST /purchase-orders/:id/receive` |
| Orders | `GET /orders` · `GET /orders/:id` · `POST /orders/:id/transition` · `POST /orders/:id/shipment` · `PATCH /orders/:id/costs` (courier, gateway fee, packaging) · `POST /orders/:id/notes` · `GET /orders/:id/invoice` · `GET /orders/:id/packing-slip` · `POST /orders` (manual order, P1) · `POST /orders/:id/cancel` `[orders:*]` |
| Returns & refunds | `GET /returns` · `POST /returns/:id/approve | reject | receive | qc` · `POST /orders/:id/refunds` `[returns:manage, refunds:approve]` |
| Customers | `GET /customers` · `GET /customers/:id` · `POST /customers/:id/block` |
| Coupons | CRUD `/coupons` · `GET /coupons/:id/performance` |
| CMS | CRUD `/cms/blocks` · `/pages` |
| Shipping | `/shipping/rules` · `/shipping/pincodes` (import CSV) |
| Finance | `GET/POST/PATCH/DELETE /expenses` · `/expense-categories` · `GET /finance/pnl?from&to&group=day|week|month&compare=prev` · `GET /finance/profit-by?dimension=product|variant|category|brand|channel|coupon` · `GET /finance/gst/summary` · `GET /finance/inventory-valuation` · `GET /finance/export?type=` `[finance:read]` |
| Ops hub (P1) | `GET /ops/checklist` · CRUD `/tasks` |
| Platform | `/staff` (invite, role, deactivate) `[staff:manage]` · `/settings` `[settings:manage]` · `GET /audit-logs` `[audit:read]` · `GET /system/backups` · `GET /system/jobs` |
| Health | `GET /healthz` (liveness) · `GET /readyz` (DB check) |

---

## 9. Frontend Architecture (Next.js)

### 9.1 Rendering Strategy
| Route | Strategy | Notes |
|---|---|---|
| Home `/` | **ISR** (tag `cms`) | On-demand revalidation when admin edits CMS/featured products |
| Category `/c/[...slug]` | **SSR with short cache** (or ISR + client filters) | Filters in URL (searchParams); canonical URL excludes volatile params |
| Product `/p/[slug]` | **ISR** (tag `product:<id>`) + client island for live stock/price | Revalidated on product/stock change; JSON-LD for Product |
| Search `/search` | SSR, `noindex` | |
| Bag, Checkout, Account | Dynamic (`no-store`), auth required for checkout/account | |
| Admin `/admin/**` | Dynamic, `noindex`, client-heavy islands (TanStack) | Layout guard + API authorization |
| Static pages | SSG/ISR | |

### 9.2 Patterns
- **Server Components** fetch from the API using the internal `API_URL` and forward the session cookie when needed; **Client Components** only for interactivity (variant picker, bag drawer, filters, admin tables, charts).
- **Bag** state: server-authoritative; optimistic UI in the drawer; revalidated on focus.
- **Forms:** React Hook Form + shared Zod schemas; inline, field-level errors; disabled-while-submitting; idempotency on place-order.
- **Error/empty/loading states** are first-class (skeletons, error boundaries, `not-found`) per `UI_UX.md`.
- **i18n-ready:** strings externalised; INR formatting via `Intl.NumberFormat('en-IN')`.
- **Env split:** only `NEXT_PUBLIC_*` values reach the browser; never secrets.

### 9.3 Same-Origin Proxy
```ts
// next.config.ts (sketch)
async rewrites() {
  return [{ source: '/api/v1/:path*', destination: `${process.env.API_URL}/api/v1/:path*` }];
}
```

### 9.4 Images and Media
Upload → API validates (MIME sniffing, max 10 MB, dimension limits) → `sharp` re-encodes, strips EXIF, creates AVIF/WebP/JPEG at 320/640/960/1440 px widths + LQIP blur placeholder → files named by content hash and served with `Cache-Control: public, max-age=31536000, immutable`. Storage sits behind a `MediaStorage` interface (`LocalDisk` now, S3-compatible/R2 later). Use `next/image` with explicit `sizes`; reserve aspect ratio (4:5 product cards) to prevent layout shift.

### 9.5 SEO
Metadata API per route, canonical URLs, JSON-LD (`Organization`, `Product` with `offers`, `BreadcrumbList`), `sitemap.xml` (products, categories, pages), `robots.txt` (admin, account, cart, checkout disallowed), Open Graph/Twitter images, 301 redirect map from the old site, clean slugs (`/p/airlume-edp-100ml`).

### 9.6 Analytics and Consent
GA4 / Meta Pixel loaded after consent (P1), server-side events later. No PII in analytics payloads.

---

## 10. Background Jobs (in-process scheduler + outbox)

| Job | Schedule | Purpose |
|---|---|---|
| `outbox.process` | every 10 s | Send emails/notifications with retries (exponential backoff, max attempts → `failed`, visible in admin) |
| `reservations.expire` | every 1 min | Release expired reservations, cancel unpaid orders past TTL |
| `payments.reconcile` | every 5 min | Resolve `pending_payment` orders older than 10 min with the gateway |
| `metrics.daily` | hourly + 00:05 IST | Rebuild `daily_metrics` for today and yesterday |
| `stock.lowAlert` | daily 09:00 IST | Digest of low-stock variants → admin email/task |
| `ops.checklist` | daily 08:30 IST | Generate auto tasks (to pack, to ship, returns to inspect…) |
| `db.backup` | daily 02:00 IST | Online backup + integrity check + off-site copy |
| `sessions.cleanup` | daily | Delete expired sessions, stale anonymous carts |
| `shipments.sync` | every 30 min (P1) | Pull courier tracking updates |

Jobs are idempotent and guarded by a simple DB lock row so an accidental double start cannot double-run.

---

## 11. Security Requirements

| Domain | Requirement |
|---|---|
| **Transport** | HTTPS only in non-local environments; HSTS; TLS terminated at the reverse proxy |
| **Headers** | CSP (nonce-based; allow only self, Google sign-in, payment gateway script/frames, analytics after consent), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, frame-ancestors `'none'` (payment frames allowed explicitly) |
| **Input** | Zod on every route; reject unknown fields; length and range limits; rich text sanitised server-side (allow-list) |
| **SQL** | Parameterised queries only (ORM / prepared statements); no string-built SQL |
| **AuthN/AuthZ** | See §7; deny-by-default; ownership checks; step-up auth for sensitive actions |
| **Rate limiting** | Per IP + per user: auth 10/min, checkout 20/min, search 60/min, admin 120/min, webhooks allow-listed; stricter on coupon validation (anti-enumeration) |
| **Webhooks** | Verify HMAC signature over raw body, constant-time compare, replay protection via unique event id |
| **Uploads** | Size/type limits, MIME sniffing, re-encode images, random filenames, no executable content served |
| **Secrets** | Environment variables only; separate test/live keys; never logged; rotate on exposure; `.env` never committed |
| **PII and privacy** | Store only necessary data; mask phone/email in logs; DPDP Act 2023 alignment: consent notice, access/deletion on request, retention schedule; no card data ever touches our servers |
| **Business-logic abuse** | Coupon stacking limits; quantity caps; COD limits; velocity checks on repeated failed payments; admin alerts on refunds above threshold |
| **Auditability** | Audit log for all staff mutations (who/what/before/after/IP) |
| **Dependencies** | Lockfile, Dependabot/Renovate, `pnpm audit` in CI, minimal dependency footprint |
| **Backups** | Encrypted off-site copies; restore tested |
| **Admin** | Staff accounts only via invite; recommend Google 2-Step Verification for all staff and owner; admin routes `noindex` |

---

## 12. Performance Budgets and Targets

| Metric | Target |
|---|---|
| LCP (mobile, 4G) | ≤ 2.5 s |
| CLS | ≤ 0.1 |
| INP | ≤ 200 ms |
| JS per page (storefront, gzip) | ≤ 170 KB initial; lazy-load admin and checkout scripts |
| Hero/product image | ≤ 150 KB (AVIF/WebP), responsive `sizes`, `priority` only for the LCP image |
| API p95 | ≤ 300 ms catalogue reads; ≤ 800 ms order creation (excl. gateway) |
| Fonts | ≤ 2 families, subset, `font-display: swap`, preloaded critical weight |
| Caching | ISR for catalogue; immutable cache for media; `stale-while-revalidate` where safe |

Lighthouse CI enforces thresholds on key pages in CI.

---

## 13. Accessibility and Cross-Device Requirements
WCAG 2.2 AA; semantic HTML; keyboard navigation and focus management in drawers/modals (focus trap, return focus); `aria-live` for bag/toast updates; touch targets ≥ 44 × 44 px; respects `prefers-reduced-motion` and `prefers-color-scheme` (light theme is the brand default); automated axe checks plus manual screen-reader pass on checkout. Design breakpoints and behaviour are defined in `UI_UX.md` §5.

---

## 14. Observability and Operations
| Area | Requirement |
|---|---|
| Logging | `pino` JSON, request id on every line, PII redaction, log levels by environment |
| Errors | Sentry (or equivalent) for web and API, release tagging |
| Health | `/healthz`, `/readyz`; admin "System" page showing last backup, job statuses, failed emails, failed webhooks |
| Metrics (optional) | Request latency, `SQLITE_BUSY` counts, write-transaction duration, queue depth |
| Alerts | Backup failure, webhook failures, payment reconciliation mismatches, error-rate spike |
| Runbooks | Restore from backup, rotate secrets, replay failed webhook, rebuild `daily_metrics` |

---

## 15. Testing Strategy
| Level | Scope | Tools |
|---|---|---|
| Unit | Pricing/tax/discount allocation, WAC, state machine, P&L maths, RBAC | Vitest (+ property tests for money) |
| Integration (API) | Each module against a **temp SQLite file**; concurrency tests (parallel last-unit purchase); webhook idempotency | Vitest + Fastify `inject` |
| Contract | Shared Zod schemas keep web/API in sync | Type checks, schema tests |
| E2E | Browse → bag → sign-in (mocked Google) → checkout (gateway sandbox) → admin processes → return → refund → P&L reconciles | Playwright (mobile + desktop viewports) |
| Accessibility | Key pages and flows | axe + manual |
| Performance | Core pages | Lighthouse CI |
| Security | Dependency audit, header checks, authz matrix tests (every admin route × every role) | CI + manual review |
| Data | Migration up-tests, backup/restore test | Scripts |

**Definition of Done:** typed, linted, tested, accessible, documented; money/stock changes covered by tests; audit logging in place for admin mutations.

---

## 16. Configuration (`.env.example`)

```ini
# --- App ---
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000
LOG_LEVEL=info
TZ=UTC

# --- Database & media ---
DATABASE_PATH=./data/stylishworld.db
UPLOAD_DIR=./uploads
BACKUP_DIR=./data/backups

# --- Auth ---
SESSION_SECRET=change-me-32+chars
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3000/api/v1/auth/google/callback
OWNER_EMAIL=owner@example.com

# --- Payments ---
PAYMENT_PROVIDER=razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# --- Email ---
MAIL_PROVIDER=smtp            # smtp | resend | ses
MAIL_FROM="Stylish World <orders@yourdomain.com>"
SMTP_URL=
RESEND_API_KEY=

# --- Business defaults (also editable in admin settings) ---
STORE_STATE_CODE=             # GST state code of the registered address
STORE_GSTIN=
RESERVATION_TTL_MINUTES=15

# --- Observability (optional) ---
SENTRY_DSN=
```
Validate all variables at startup with Zod; fail fast with a clear message.

---

## 17. Deployment (ON HOLD) and What to Honour Now

Deployment is intentionally postponed. **No hosting decision is made here.** The following constraints keep every future option open:

| Constraint | Why it matters |
|---|---|
| API needs a **persistent disk** and a **single running instance** | SQLite is a file. Ephemeral filesystems and auto-scaled/serverless runtimes for the API would corrupt or lose data |
| Next.js can run on any Node host, but must reach the API over the same origin | Keeps cookies first-party. Rewrites or reverse-proxy path routing (`/api/v1`) |
| Configuration only via environment | Move between hosts without code changes |
| Health endpoints and graceful shutdown (finish in-flight writes, checkpoint WAL) | Safe restarts/deploys |
| Stateless web tier; stateful API tier | Web can be replaced freely |

**Candidate shapes to evaluate later (non-binding):**
- **A. Single VPS:** reverse proxy (Caddy/Nginx) → Next.js + API as two processes (systemd/PM2/Docker Compose) + local volume + Litestream/off-site backups. Simplest and cheapest.
- **B. Split:** Next.js on a managed Node host; API on a VPS with a persistent volume (proxy `/api/v1` through the web host or a shared domain).

**Pre-launch checklist (for when deployment resumes):** production domain and TLS · Google OAuth production redirect URIs · live payment keys + webhook URL registered · email domain SPF/DKIM/DMARC · backups running **and a restore rehearsed** · monitoring and alerts · security headers verified · 301 redirects from the old site · sitemap submitted · analytics + consent banner · legal pages complete (privacy, terms, shipping, returns, seller/grievance details) · load test the checkout path · staging environment `noindex`.

---

## 18. Development Workflow
- **Local setup:** `pnpm i` → copy `.env.example` → `pnpm db:migrate && pnpm db:seed` (sample products across all four families, test users, test coupons) → `pnpm dev` (web on 3000, API on 4000).
- **Scripts:** `db:migrate`, `db:seed`, `db:backup`, `db:restore`, `test`, `test:e2e`, `lint`, `typecheck`, `build`.
- **Git:** trunk-based with short-lived branches, Conventional Commits, PR template with checklist (tests, a11y, audit logging, migration notes).
- **Seed data** must include edge cases: out-of-stock variant, variant without cost price, perfume with restricted shipping class, COD-ineligible pincode, expired coupon.

---

## 19. Implementation Order (suggested)
1. Monorepo, config, tokens, CI skeleton, DB connection + migrations.
2. Auth (Google OIDC, sessions, RBAC, staff invites) + audit log.
3. Catalogue + media pipeline + admin product editor + FTS5.
4. Inventory ledger/levels + reservations + stock-in.
5. Storefront pages (home, PLP, PDP, search) with design system.
6. Bag, pricing/tax engine, checkout, Razorpay, COD, webhooks, outbox emails.
7. Orders admin, shipments, invoices, cancel/return/refund flows.
8. Finance: cost snapshot, expenses, P&L, dashboard; reconciliation tests.
9. Hardening: accessibility, performance, security review, backup/restore drill, UAT.
10. P1 items in priority order (ops hub, purchasing, reviews, courier integration, advanced reports).

---

## 20. Open Technical Questions
| # | Question | Default |
|---|---|---|
| T1 | Final payment gateway? | Razorpay behind a `PaymentProvider` interface |
| T2 | Email provider and sending domain? | SMTP via provider of choice; Resend/SES supported |
| T3 | Expected scale in year one (orders/day, SKUs)? | ≤ 300 orders/day, ≤ 2,000 variants (SQLite is comfortable) |
| T4 | Hosting shape (A or B in §17) and region? | Decide at deployment time |
| T5 | Data to migrate from the existing site (products, customers, order history)? | Products only, via CSV import |
| T6 | Legal retention period for financial records? | Confirm with CA; backups sized accordingly |
