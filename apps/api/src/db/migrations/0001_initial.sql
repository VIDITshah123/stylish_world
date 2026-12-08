-- Initial schema migration for Stylish World (TRD §5.4 + §5.5 + §5.10)

CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  google_sub     TEXT NOT NULL UNIQUE,
  email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email_verified INTEGER NOT NULL DEFAULT 1 CHECK (email_verified IN (0,1)),
  name           TEXT,
  avatar_url     TEXT,
  phone          TEXT,
  role           TEXT NOT NULL DEFAULT 'customer'
                 CHECK (role IN ('customer','owner','manager','inventory','fulfilment','support','accountant')),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at  TEXT
);

CREATE TABLE IF NOT EXISTS staff_invites (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL COLLATE NOCASE,
  role       TEXT NOT NULL CHECK (role IN ('owner','manager','inventory','fulfilment','support','accountant')),
  invited_by TEXT NOT NULL REFERENCES users(id),
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at        TEXT NOT NULL,
  expires_at          TEXT NOT NULL,
  absolute_expires_at TEXT NOT NULL,
  ip                  TEXT,
  user_agent          TEXT,
  reauth_at           TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS addresses (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label      TEXT,
  full_name  TEXT NOT NULL,
  phone      TEXT NOT NULL,
  line1      TEXT NOT NULL,
  line2      TEXT,
  landmark   TEXT,
  city       TEXT NOT NULL,
  state_code TEXT NOT NULL,
  pincode    TEXT NOT NULL CHECK (length(pincode) = 6),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id              TEXT PRIMARY KEY,
  parent_id       TEXT REFERENCES categories(id),
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  family          TEXT NOT NULL CHECK (family IN ('clothing','shoes','watches','perfumes','other')),
  sort_order      INTEGER NOT NULL DEFAULT 0,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  image_url       TEXT,
  seo_title       TEXT,
  seo_description TEXT
);

CREATE TABLE IF NOT EXISTS brands (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  slug     TEXT NOT NULL UNIQUE,
  logo_url TEXT
);

CREATE TABLE IF NOT EXISTS size_charts (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  family         TEXT NOT NULL CHECK (family IN ('clothing','shoes','watches','perfumes','other')),
  headers_json   TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(headers_json)),
  rows_json      TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(rows_json)),
  how_to_measure TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS products (
  id                 TEXT PRIMARY KEY,
  category_id        TEXT NOT NULL REFERENCES categories(id),
  brand_id           TEXT REFERENCES brands(id),
  name               TEXT NOT NULL,
  slug               TEXT NOT NULL UNIQUE,
  short_description  TEXT,
  description        TEXT,
  attributes         TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(attributes)),
  option_names       TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(option_names)),
  hsn_code           TEXT,
  tax_rate_bp        INTEGER NOT NULL DEFAULT 0,
  shipping_class     TEXT NOT NULL DEFAULT 'standard' CHECK (shipping_class IN ('standard','fragile','restricted')),
  returnable         INTEGER NOT NULL DEFAULT 1 CHECK (returnable IN (0,1)),
  return_window_days INTEGER,
  country_of_origin  TEXT,
  warranty_months    INTEGER,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  publish_at         TEXT,
  tags               TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags)),
  size_chart_id      TEXT,
  seo_title          TEXT,
  seo_description    TEXT,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_products_category_status ON products(category_id, status);

CREATE TABLE IF NOT EXISTS product_variants (
  id                  TEXT PRIMARY KEY,
  product_id          TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku                 TEXT NOT NULL UNIQUE,
  barcode             TEXT,
  option_values       TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(option_values)),
  mrp_paise           INTEGER NOT NULL CHECK (mrp_paise >= 0),
  price_paise         INTEGER NOT NULL CHECK (price_paise >= 0),
  cost_paise          INTEGER CHECK (cost_paise IS NULL OR cost_paise >= 0),
  weight_g            INTEGER,
  low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  image_id            TEXT,
  is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (price_paise <= mrp_paise)
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);

CREATE TABLE IF NOT EXISTS product_images (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id TEXT REFERENCES product_variants(id) ON DELETE SET NULL,
  url        TEXT NOT NULL,
  alt        TEXT,
  width      INTEGER,
  height     INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inventory_levels (
  variant_id     TEXT PRIMARY KEY REFERENCES product_variants(id),
  on_hand        INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved       INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  avg_cost_paise INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (reserved <= on_hand)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id              TEXT PRIMARY KEY,
  variant_id      TEXT NOT NULL REFERENCES product_variants(id),
  type            TEXT NOT NULL CHECK (type IN ('stock_in','sale','return_restock','adjustment','write_off','correction')),
  qty_delta       INTEGER NOT NULL CHECK (qty_delta <> 0),
  unit_cost_paise INTEGER,
  ref_type        TEXT,
  ref_id          TEXT,
  reason          TEXT,
  actor_id        TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_movements_variant ON inventory_movements(variant_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_movements_no_update BEFORE UPDATE ON inventory_movements
  BEGIN SELECT RAISE(ABORT,'inventory_movements is append-only'); END;
CREATE TRIGGER IF NOT EXISTS trg_movements_no_delete BEFORE DELETE ON inventory_movements
  BEGIN SELECT RAISE(ABORT,'inventory_movements is append-only'); END;

CREATE TABLE IF NOT EXISTS stock_reservations (
  id         TEXT PRIMARY KEY,
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('order','cart')),
  owner_id   TEXT NOT NULL,
  qty        INTEGER NOT NULL CHECK (qty > 0),
  expires_at TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','committed','released','expired'))
);
CREATE INDEX IF NOT EXISTS idx_reservations_expiry ON stock_reservations(status, expires_at);

CREATE TABLE IF NOT EXISTS carts (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES users(id) ON DELETE CASCADE,
  anon_token_hash TEXT UNIQUE,
  coupon_code     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS cart_items (
  id         TEXT PRIMARY KEY,
  cart_id    TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id TEXT NOT NULL REFERENCES product_variants(id),
  qty        INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 20),
  UNIQUE (cart_id, variant_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  id                 TEXT PRIMARY KEY,
  code               TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type               TEXT NOT NULL CHECK (type IN ('percent','fixed','free_shipping')),
  value              INTEGER NOT NULL DEFAULT 0,
  max_discount_paise INTEGER,
  min_subtotal_paise INTEGER NOT NULL DEFAULT 0,
  starts_at          TEXT,
  ends_at            TEXT,
  usage_limit        INTEGER,
  per_user_limit     INTEGER NOT NULL DEFAULT 1,
  scope              TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(scope)),
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id             TEXT PRIMARY KEY,
  coupon_id      TEXT NOT NULL REFERENCES coupons(id),
  user_id        TEXT NOT NULL REFERENCES users(id),
  order_id       TEXT NOT NULL,
  discount_paise INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','released')),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS order_counters (
  scope      TEXT PRIMARY KEY,
  next_value INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id                   TEXT PRIMARY KEY,
  order_no             TEXT NOT NULL UNIQUE,
  user_id              TEXT REFERENCES users(id),
  parent_order_id      TEXT,
  channel              TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web','instagram','whatsapp','phone','store','other')),
  status               TEXT NOT NULL CHECK (status IN ('pending_payment','awaiting_verification','confirmed','packed','shipped','delivered','cancelled','rto','partially_returned','returned')),
  payment_method       TEXT NOT NULL CHECK (payment_method IN ('online','cod')),
  payment_status       TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','partially_refunded','refunded')),
  subtotal_paise       INTEGER NOT NULL,
  discount_paise       INTEGER NOT NULL DEFAULT 0,
  shipping_paise       INTEGER NOT NULL DEFAULT 0,
  shipping_tax_paise   INTEGER NOT NULL DEFAULT 0,
  cod_fee_paise        INTEGER NOT NULL DEFAULT 0,
  cod_fee_tax_paise    INTEGER NOT NULL DEFAULT 0,
  total_paise          INTEGER NOT NULL,
  tax_paise            INTEGER NOT NULL DEFAULT 0,
  cgst_paise           INTEGER NOT NULL DEFAULT 0,
  sgst_paise           INTEGER NOT NULL DEFAULT 0,
  igst_paise           INTEGER NOT NULL DEFAULT 0,
  coupon_code          TEXT,
  customer_email       TEXT,
  customer_phone       TEXT,
  shipping_address     TEXT NOT NULL CHECK (json_valid(shipping_address)),
  billing_address      TEXT CHECK (billing_address IS NULL OR json_valid(billing_address)),
  supply_state_code    TEXT NOT NULL,
  invoice_no           TEXT UNIQUE,
  invoice_date         TEXT,
  gateway_fee_paise    INTEGER,
  courier_cost_paise   INTEGER,
  packaging_cost_paise INTEGER,
  notes                TEXT,
  idempotency_key      TEXT UNIQUE,
  placed_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at         TEXT,
  shipped_at           TEXT,
  delivered_at         TEXT,
  cancelled_at         TEXT,
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_status_date ON orders(status, placed_at);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at);
CREATE INDEX IF NOT EXISTS idx_orders_confirmed ON orders(confirmed_at);

CREATE TABLE IF NOT EXISTS order_items (
  id               TEXT PRIMARY KEY,
  order_id         TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id       TEXT NOT NULL REFERENCES product_variants(id),
  sku              TEXT NOT NULL,
  product_name     TEXT NOT NULL,
  variant_title    TEXT,
  image_url        TEXT,
  qty              INTEGER NOT NULL CHECK (qty > 0),
  returned_qty     INTEGER NOT NULL DEFAULT 0,
  unit_price_paise INTEGER NOT NULL,
  discount_paise   INTEGER NOT NULL DEFAULT 0,
  line_total_paise INTEGER NOT NULL,
  tax_rate_bp      INTEGER NOT NULL,
  tax_paise        INTEGER NOT NULL,
  hsn_code         TEXT,
  unit_cost_paise  INTEGER,
  CHECK (returned_qty <= qty)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_variant ON order_items(variant_id);

CREATE TABLE IF NOT EXISTS payments (
  id                  TEXT PRIMARY KEY,
  order_id            TEXT NOT NULL REFERENCES orders(id),
  provider            TEXT NOT NULL,
  provider_order_id   TEXT,
  provider_payment_id TEXT UNIQUE,
  amount_paise        INTEGER NOT NULL,
  method              TEXT,
  status              TEXT NOT NULL CHECK (status IN ('created','authorized','captured','failed','refunded')),
  fee_paise           INTEGER,
  raw                 TEXT CHECK (raw IS NULL OR json_valid(raw)),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id           TEXT PRIMARY KEY,
  provider     TEXT NOT NULL,
  event_id     TEXT NOT NULL,
  type         TEXT NOT NULL,
  payload      TEXT NOT NULL CHECK (json_valid(payload)),
  status       TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','processed','failed','ignored')),
  error        TEXT,
  received_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  processed_at TEXT,
  UNIQUE (provider, event_id)
);

CREATE TABLE IF NOT EXISTS shipments (
  id           TEXT PRIMARY KEY,
  order_id     TEXT NOT NULL REFERENCES orders(id),
  courier      TEXT NOT NULL,
  awb          TEXT,
  tracking_url TEXT,
  weight_g     INTEGER,
  cost_paise   INTEGER,
  status       TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','picked_up','in_transit','out_for_delivery','delivered','failed_attempt','rto_initiated','rto_received')),
  shipped_at   TEXT,
  delivered_at TEXT,
  last_event   TEXT
);

CREATE TABLE IF NOT EXISTS returns (
  id                TEXT PRIMARY KEY,
  order_id          TEXT NOT NULL REFERENCES orders(id),
  kind              TEXT NOT NULL CHECK (kind IN ('return','exchange')),
  status            TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','rejected','in_transit','received','qc_passed','qc_failed','refunded','closed')),
  reason_code       TEXT NOT NULL,
  reason_text       TEXT,
  photos            TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(photos)),
  exchange_order_id TEXT,
  requested_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_by        TEXT REFERENCES users(id),
  decided_at        TEXT,
  received_at       TEXT,
  qc_at             TEXT
);

CREATE TABLE IF NOT EXISTS return_items (
  id                  TEXT PRIMARY KEY,
  return_id           TEXT NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  order_item_id       TEXT NOT NULL REFERENCES order_items(id),
  qty                 INTEGER NOT NULL CHECK (qty > 0),
  exchange_variant_id TEXT,
  condition           TEXT CHECK (condition IS NULL OR condition IN ('sellable','damaged')),
  restock             INTEGER NOT NULL DEFAULT 0 CHECK (restock IN (0,1))
);

CREATE TABLE IF NOT EXISTS refunds (
  id                 TEXT PRIMARY KEY,
  order_id           TEXT NOT NULL REFERENCES orders(id),
  return_id          TEXT REFERENCES returns(id),
  amount_paise       INTEGER NOT NULL CHECK (amount_paise > 0),
  tax_paise          INTEGER NOT NULL DEFAULT 0,
  method             TEXT NOT NULL CHECK (method IN ('original','bank_transfer','upi','store_credit')),
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  provider_refund_id TEXT,
  created_by         TEXT REFERENCES users(id),
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  processed_at       TEXT
);

CREATE TABLE IF NOT EXISTS suppliers (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  contact TEXT,
  gstin   TEXT,
  notes   TEXT
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id          TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  po_no       TEXT UNIQUE,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ordered','partially_received','received','cancelled')),
  total_paise INTEGER NOT NULL DEFAULT 0,
  paid_paise  INTEGER NOT NULL DEFAULT 0,
  ordered_at  TEXT,
  notes       TEXT
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id              TEXT PRIMARY KEY,
  po_id           TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  variant_id      TEXT NOT NULL REFERENCES product_variants(id),
  qty_ordered     INTEGER NOT NULL,
  qty_received    INTEGER NOT NULL DEFAULT 0,
  unit_cost_paise INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_counts (
  id          TEXT PRIMARY KEY,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  notes       TEXT,
  created_by  TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  approved_at TEXT
);

CREATE TABLE IF NOT EXISTS stock_count_items (
  id          TEXT PRIMARY KEY,
  count_id    TEXT NOT NULL REFERENCES stock_counts(id) ON DELETE CASCADE,
  variant_id  TEXT NOT NULL REFERENCES product_variants(id),
  system_qty  INTEGER NOT NULL,
  counted_qty INTEGER NOT NULL,
  variance    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL UNIQUE,
  kind      TEXT NOT NULL DEFAULT 'operating' CHECK (kind IN ('operating','fulfilment','other')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS expenses (
  id                TEXT PRIMARY KEY,
  category_id       TEXT NOT NULL REFERENCES expense_categories(id),
  amount_paise      INTEGER NOT NULL CHECK (amount_paise > 0),
  gst_paise         INTEGER NOT NULL DEFAULT 0,
  expense_date      TEXT NOT NULL,
  vendor            TEXT,
  notes             TEXT,
  attachment_url    TEXT,
  recurrence        TEXT CHECK (recurrence IS NULL OR recurrence IN ('monthly','quarterly','yearly')),
  parent_expense_id TEXT REFERENCES expenses(id),
  created_by        TEXT REFERENCES users(id),
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

CREATE TABLE IF NOT EXISTS daily_metrics (
  day                TEXT PRIMARY KEY,
  orders             INTEGER NOT NULL DEFAULT 0,
  units              INTEGER NOT NULL DEFAULT 0,
  net_revenue_paise  INTEGER NOT NULL DEFAULT 0,
  cogs_paise         INTEGER NOT NULL DEFAULT 0,
  fulfilment_paise   INTEGER NOT NULL DEFAULT 0,
  gateway_fees_paise INTEGER NOT NULL DEFAULT 0,
  writeoffs_paise    INTEGER NOT NULL DEFAULT 0,
  expenses_paise     INTEGER NOT NULL DEFAULT 0,
  computed_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pages (
  id           TEXT PRIMARY KEY,
  slug         TEXT UNIQUE NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0,1)),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS cms_blocks (
  id         TEXT PRIMARY KEY,
  placement  TEXT NOT NULL,
  type       TEXT NOT NULL,
  payload    TEXT NOT NULL CHECK (json_valid(payload)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  starts_at  TEXT,
  ends_at    TEXT,
  is_active  INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS redirects (
  id          TEXT PRIMARY KEY,
  from_path   TEXT NOT NULL UNIQUE,
  to_path     TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS reviews (
  id            TEXT PRIMARY KEY,
  product_id    TEXT NOT NULL REFERENCES products(id),
  user_id       TEXT NOT NULL REFERENCES users(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title         TEXT,
  body          TEXT,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','hidden')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, order_item_id)
);

CREATE TABLE IF NOT EXISTS wishlist_items (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status     TEXT NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed','unsubscribed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS serviceable_pincodes (
  pincode            TEXT PRIMARY KEY CHECK (length(pincode) = 6),
  state_code         TEXT,
  city               TEXT,
  cod_allowed        INTEGER NOT NULL DEFAULT 1 CHECK (cod_allowed IN (0,1)),
  restricted_allowed INTEGER NOT NULL DEFAULT 1 CHECK (restricted_allowed IN (0,1)),
  eta_min_days       INTEGER,
  eta_max_days       INTEGER,
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS shipping_rules (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  shipping_class  TEXT NOT NULL DEFAULT 'standard' CHECK (shipping_class IN ('standard','fragile','restricted')),
  flat_rate_paise INTEGER NOT NULL DEFAULT 9900,
  free_above_paise INTEGER,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  sort_order      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual','auto')),
  ref_type    TEXT,
  ref_id      TEXT,
  assignee_id TEXT REFERENCES users(id),
  due_date    TEXT,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS admin_notifications (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_notif_read ON admin_notifications(is_read, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL CHECK (json_valid(value)),
  updated_by TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS outbox (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL,
  payload         TEXT NOT NULL CHECK (json_valid(payload)),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL,
  last_error      TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_outbox_due ON outbox(status, next_attempt_at);

CREATE TABLE IF NOT EXISTS job_locks (
  job_name     TEXT PRIMARY KEY,
  locked_until TEXT NOT NULL,
  last_run_at  TEXT,
  last_status  TEXT,
  last_error   TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT REFERENCES users(id),
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT,
  before      TEXT,
  after       TEXT,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_audit_no_update BEFORE UPDATE ON audit_logs
  BEGIN SELECT RAISE(ABORT,'audit_logs is append-only'); END;
CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete BEFORE DELETE ON audit_logs
  BEGIN SELECT RAISE(ABORT,'audit_logs is append-only'); END;

-- FTS5 full-text search virtual table (TRD §5.5)
CREATE VIRTUAL TABLE IF NOT EXISTS product_search USING fts5(
  product_id UNINDEXED,
  name,
  brand,
  category,
  tags,
  skus,
  description,
  tokenize = 'porter unicode61 remove_diacritics 2',
  prefix = '2 3'
);
