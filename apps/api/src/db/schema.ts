import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

// ===== Identity & Access =====
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified").notNull().default(1),
  name: text("name"),
  avatarUrl: text("avatar_url"),
  phone: text("phone"),
  role: text("role").notNull().default("customer"),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull().default(utcNow),
  updatedAt: text("updated_at").notNull().default(utcNow),
  lastLoginAt: text("last_login_at"),
});

export const staffInvites = sqliteTable("staff_invites", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  invitedBy: text("invited_by")
    .notNull()
    .references(() => users.id),
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull().default(utcNow),
    lastSeenAt: text("last_seen_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    absoluteExpiresAt: text("absolute_expires_at").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    reauthAt: text("reauth_at"),
  },
  (t) => [index("idx_sessions_user").on(t.userId)],
);

export const addresses = sqliteTable("addresses", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  label: text("label"),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(),
  line1: text("line1").notNull(),
  line2: text("line2"),
  landmark: text("landmark"),
  city: text("city").notNull(),
  stateCode: text("state_code").notNull(),
  pincode: text("pincode").notNull(),
  isDefault: integer("is_default").notNull().default(0),
  createdAt: text("created_at").notNull().default(utcNow),
});

// ===== Catalogue =====
export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  parentId: text("parent_id"),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  family: text("family").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
  imageUrl: text("image_url"),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
});

export const brands = sqliteTable("brands", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  logoUrl: text("logo_url"),
});

export const sizeCharts = sqliteTable("size_charts", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  family: text("family").notNull(),
  headersJson: text("headers_json").notNull().default("[]"),
  rowsJson: text("rows_json").notNull().default("[]"),
  howToMeasure: text("how_to_measure"),
  createdAt: text("created_at").notNull().default(utcNow),
  updatedAt: text("updated_at").notNull().default(utcNow),
});

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    brandId: text("brand_id").references(() => brands.id),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    shortDescription: text("short_description"),
    description: text("description"),
    attributes: text("attributes").notNull().default("{}"),
    optionNames: text("option_names").notNull().default("[]"),
    hsnCode: text("hsn_code"),
    taxRateBp: integer("tax_rate_bp").notNull().default(0),
    shippingClass: text("shipping_class").notNull().default("standard"),
    returnable: integer("returnable").notNull().default(1),
    returnWindowDays: integer("return_window_days"),
    countryOfOrigin: text("country_of_origin"),
    warrantyMonths: integer("warranty_months"),
    status: text("status").notNull().default("draft"),
    publishAt: text("publish_at"),
    tags: text("tags").notNull().default("[]"),
    sizeChartId: text("size_chart_id"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    createdAt: text("created_at").notNull().default(utcNow),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (t) => [index("idx_products_category_status").on(t.categoryId, t.status)],
);

export const productVariants = sqliteTable(
  "product_variants",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    barcode: text("barcode"),
    optionValues: text("option_values").notNull().default("{}"),
    mrpPaise: integer("mrp_paise").notNull(),
    pricePaise: integer("price_paise").notNull(),
    costPaise: integer("cost_paise"),
    weightG: integer("weight_g"),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(3),
    imageId: text("image_id"),
    isActive: integer("is_active").notNull().default(1),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (t) => [
    index("idx_variants_product").on(t.productId),
    check("chk_variant_price_le_mrp", sql`${t.pricePaise} <= ${t.mrpPaise}`),
  ],
);

export const productImages = sqliteTable("product_images", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  variantId: text("variant_id").references(() => productVariants.id, {
    onDelete: "set null",
  }),
  url: text("url").notNull(),
  alt: text("alt"),
  width: integer("width"),
  height: integer("height"),
  sortOrder: integer("sort_order").notNull().default(0),
});

// ===== Inventory =====
export const inventoryLevels = sqliteTable(
  "inventory_levels",
  {
    variantId: text("variant_id")
      .primaryKey()
      .references(() => productVariants.id),
    onHand: integer("on_hand").notNull().default(0),
    reserved: integer("reserved").notNull().default(0),
    avgCostPaise: integer("avg_cost_paise").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (t) => [check("chk_reserved_le_on_hand", sql`${t.reserved} <= ${t.onHand}`)],
);

export const inventoryMovements = sqliteTable(
  "inventory_movements",
  {
    id: text("id").primaryKey(),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id),
    type: text("type").notNull(),
    qtyDelta: integer("qty_delta").notNull(),
    unitCostPaise: integer("unit_cost_paise"),
    refType: text("ref_type"),
    refId: text("ref_id"),
    reason: text("reason"),
    actorId: text("actor_id").references(() => users.id),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [index("idx_movements_variant").on(t.variantId, t.createdAt)],
);

export const stockReservations = sqliteTable(
  "stock_reservations",
  {
    id: text("id").primaryKey(),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id),
    ownerType: text("owner_type").notNull(),
    ownerId: text("owner_id").notNull(),
    qty: integer("qty").notNull(),
    expiresAt: text("expires_at").notNull(),
    status: text("status").notNull().default("active"),
  },
  (t) => [index("idx_reservations_expiry").on(t.status, t.expiresAt)],
);

// ===== Cart =====
export const carts = sqliteTable("carts", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  anonTokenHash: text("anon_token_hash").unique(),
  couponCode: text("coupon_code"),
  createdAt: text("created_at").notNull().default(utcNow),
  updatedAt: text("updated_at").notNull().default(utcNow),
});

export const cartItems = sqliteTable(
  "cart_items",
  {
    id: text("id").primaryKey(),
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id),
    qty: integer("qty").notNull(),
  },
  (t) => [uniqueIndex("uq_cart_variant").on(t.cartId, t.variantId)],
);

// ===== Promotions =====
export const coupons = sqliteTable("coupons", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  type: text("type").notNull(),
  value: integer("value").notNull().default(0),
  maxDiscountPaise: integer("max_discount_paise"),
  minSubtotalPaise: integer("min_subtotal_paise").notNull().default(0),
  startsAt: text("starts_at"),
  endsAt: text("ends_at"),
  usageLimit: integer("usage_limit"),
  perUserLimit: integer("per_user_limit").notNull().default(1),
  scope: text("scope").notNull().default("{}"),
  isActive: integer("is_active").notNull().default(1),
});

export const couponRedemptions = sqliteTable("coupon_redemptions", {
  id: text("id").primaryKey(),
  couponId: text("coupon_id")
    .notNull()
    .references(() => coupons.id),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  orderId: text("order_id").notNull(),
  discountPaise: integer("discount_paise").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull().default(utcNow),
});

// ===== Orders =====
export const orderCounters = sqliteTable("order_counters", {
  scope: text("scope").primaryKey(),
  nextValue: integer("next_value").notNull(),
});

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNo: text("order_no").notNull().unique(),
    userId: text("user_id").references(() => users.id),
    parentOrderId: text("parent_order_id"),
    channel: text("channel").notNull().default("web"),
    status: text("status").notNull(),
    paymentMethod: text("payment_method").notNull(),
    paymentStatus: text("payment_status").notNull().default("pending"),
    subtotalPaise: integer("subtotal_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    shippingPaise: integer("shipping_paise").notNull().default(0),
    shippingTaxPaise: integer("shipping_tax_paise").notNull().default(0),
    codFeePaise: integer("cod_fee_paise").notNull().default(0),
    codFeeTaxPaise: integer("cod_fee_tax_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    cgstPaise: integer("cgst_paise").notNull().default(0),
    sgstPaise: integer("sgst_paise").notNull().default(0),
    igstPaise: integer("igst_paise").notNull().default(0),
    couponCode: text("coupon_code"),
    customerEmail: text("customer_email"),
    customerPhone: text("customer_phone"),
    shippingAddress: text("shipping_address").notNull(),
    billingAddress: text("billing_address"),
    supplyStateCode: text("supply_state_code").notNull(),
    invoiceNo: text("invoice_no").unique(),
    invoiceDate: text("invoice_date"),
    gatewayFeePaise: integer("gateway_fee_paise"),
    courierCostPaise: integer("courier_cost_paise"),
    packagingCostPaise: integer("packaging_cost_paise"),
    notes: text("notes"),
    idempotencyKey: text("idempotency_key").unique(),
    placedAt: text("placed_at").notNull().default(utcNow),
    confirmedAt: text("confirmed_at"),
    shippedAt: text("shipped_at"),
    deliveredAt: text("delivered_at"),
    cancelledAt: text("cancelled_at"),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (t) => [
    index("idx_orders_status_date").on(t.status, t.placedAt),
    index("idx_orders_user").on(t.userId, t.placedAt),
    index("idx_orders_confirmed").on(t.confirmedAt),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id),
    sku: text("sku").notNull(),
    productName: text("product_name").notNull(),
    variantTitle: text("variant_title"),
    imageUrl: text("image_url"),
    qty: integer("qty").notNull(),
    returnedQty: integer("returned_qty").notNull().default(0),
    unitPricePaise: integer("unit_price_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    lineTotalPaise: integer("line_total_paise").notNull(),
    taxRateBp: integer("tax_rate_bp").notNull(),
    taxPaise: integer("tax_paise").notNull(),
    hsnCode: text("hsn_code"),
    unitCostPaise: integer("unit_cost_paise"),
  },
  (t) => [
    index("idx_order_items_order").on(t.orderId),
    index("idx_order_items_variant").on(t.variantId),
  ],
);

export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id),
  provider: text("provider").notNull(),
  providerOrderId: text("provider_order_id"),
  providerPaymentId: text("provider_payment_id").unique(),
  amountPaise: integer("amount_paise").notNull(),
  method: text("method"),
  status: text("status").notNull(),
  feePaise: integer("fee_paise"),
  raw: text("raw"),
  createdAt: text("created_at").notNull().default(utcNow),
  updatedAt: text("updated_at"),
});

export const webhookEvents = sqliteTable(
  "webhook_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    payload: text("payload").notNull(),
    status: text("status").notNull().default("received"),
    error: text("error"),
    receivedAt: text("received_at").notNull().default(utcNow),
    processedAt: text("processed_at"),
  },
  (t) => [uniqueIndex("uq_webhook_provider_event").on(t.provider, t.eventId)],
);

export const shipments = sqliteTable("shipments", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id),
  courier: text("courier").notNull(),
  awb: text("awb"),
  trackingUrl: text("tracking_url"),
  weightG: integer("weight_g"),
  costPaise: integer("cost_paise"),
  status: text("status").notNull().default("created"),
  shippedAt: text("shipped_at"),
  deliveredAt: text("delivered_at"),
  lastEvent: text("last_event"),
});

// ===== Returns & Refunds =====
export const returns = sqliteTable("returns", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("requested"),
  reasonCode: text("reason_code").notNull(),
  reasonText: text("reason_text"),
  photos: text("photos").notNull().default("[]"),
  exchangeOrderId: text("exchange_order_id"),
  requestedAt: text("requested_at").notNull().default(utcNow),
  decidedBy: text("decided_by").references(() => users.id),
  decidedAt: text("decided_at"),
  receivedAt: text("received_at"),
  qcAt: text("qc_at"),
});

export const returnItems = sqliteTable("return_items", {
  id: text("id").primaryKey(),
  returnId: text("return_id")
    .notNull()
    .references(() => returns.id, { onDelete: "cascade" }),
  orderItemId: text("order_item_id")
    .notNull()
    .references(() => orderItems.id),
  qty: integer("qty").notNull(),
  exchangeVariantId: text("exchange_variant_id"),
  condition: text("condition"),
  restock: integer("restock").notNull().default(0),
});

export const refunds = sqliteTable("refunds", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id),
  returnId: text("return_id").references(() => returns.id),
  amountPaise: integer("amount_paise").notNull(),
  taxPaise: integer("tax_paise").notNull().default(0),
  method: text("method").notNull(),
  status: text("status").notNull().default("pending"),
  providerRefundId: text("provider_refund_id"),
  createdBy: text("created_by").references(() => users.id),
  createdAt: text("created_at").notNull().default(utcNow),
  processedAt: text("processed_at"),
});

// ===== Purchasing (P1) =====
export const suppliers = sqliteTable("suppliers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  contact: text("contact"),
  gstin: text("gstin"),
  notes: text("notes"),
});

export const purchaseOrders = sqliteTable("purchase_orders", {
  id: text("id").primaryKey(),
  supplierId: text("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  poNo: text("po_no").unique(),
  status: text("status").notNull().default("draft"),
  totalPaise: integer("total_paise").notNull().default(0),
  paidPaise: integer("paid_paise").notNull().default(0),
  orderedAt: text("ordered_at"),
  notes: text("notes"),
});

export const purchaseOrderItems = sqliteTable("purchase_order_items", {
  id: text("id").primaryKey(),
  poId: text("po_id")
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: "cascade" }),
  variantId: text("variant_id")
    .notNull()
    .references(() => productVariants.id),
  qtyOrdered: integer("qty_ordered").notNull(),
  qtyReceived: integer("qty_received").notNull().default(0),
  unitCostPaise: integer("unit_cost_paise").notNull(),
});

// ===== Stock Counts (P1) =====
export const stockCounts = sqliteTable("stock_counts", {
  id: text("id").primaryKey(),
  status: text("status").notNull().default("draft"),
  notes: text("notes"),
  createdBy: text("created_by").references(() => users.id),
  approvedBy: text("approved_by").references(() => users.id),
  createdAt: text("created_at").notNull().default(utcNow),
  approvedAt: text("approved_at"),
});

export const stockCountItems = sqliteTable("stock_count_items", {
  id: text("id").primaryKey(),
  countId: text("count_id")
    .notNull()
    .references(() => stockCounts.id, { onDelete: "cascade" }),
  variantId: text("variant_id")
    .notNull()
    .references(() => productVariants.id),
  systemQty: integer("system_qty").notNull(),
  countedQty: integer("counted_qty").notNull(),
  variance: integer("variance").notNull(),
});

// ===== Finance =====
export const expenseCategories = sqliteTable("expense_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  kind: text("kind").notNull().default("operating"),
  isActive: integer("is_active").notNull().default(1),
});

export const expenses = sqliteTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => expenseCategories.id),
    amountPaise: integer("amount_paise").notNull(),
    gstPaise: integer("gst_paise").notNull().default(0),
    expenseDate: text("expense_date").notNull(),
    vendor: text("vendor"),
    notes: text("notes"),
    attachmentUrl: text("attachment_url"),
    recurrence: text("recurrence"),
    parentExpenseId: text("parent_expense_id"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [index("idx_expenses_date").on(t.expenseDate)],
);

export const dailyMetrics = sqliteTable("daily_metrics", {
  day: text("day").primaryKey(),
  orders: integer("orders").notNull().default(0),
  units: integer("units").notNull().default(0),
  netRevenuePaise: integer("net_revenue_paise").notNull().default(0),
  cogsPaise: integer("cogs_paise").notNull().default(0),
  fulfilmentPaise: integer("fulfilment_paise").notNull().default(0),
  gatewayFeesPaise: integer("gateway_fees_paise").notNull().default(0),
  writeoffsPaise: integer("writeoffs_paise").notNull().default(0),
  expensesPaise: integer("expenses_paise").notNull().default(0),
  computedAt: text("computed_at").notNull(),
});

// ===== Content, Reviews, Ops, Shipping & Platform =====
export const pages = sqliteTable("pages", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  isPublished: integer("is_published").notNull().default(1),
  updatedAt: text("updated_at").notNull().default(utcNow),
});

export const cmsBlocks = sqliteTable("cms_blocks", {
  id: text("id").primaryKey(),
  placement: text("placement").notNull(),
  type: text("type").notNull(),
  payload: text("payload").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  startsAt: text("starts_at"),
  endsAt: text("ends_at"),
  isActive: integer("is_active").notNull().default(1),
});

export const redirects = sqliteTable("redirects", {
  id: text("id").primaryKey(),
  fromPath: text("from_path").notNull().unique(),
  toPath: text("to_path").notNull(),
  statusCode: integer("status_code").notNull().default(301),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    orderItemId: text("order_item_id")
      .notNull()
      .references(() => orderItems.id),
    rating: integer("rating").notNull(),
    title: text("title"),
    body: text("body"),
    status: text("status").notNull().default("pending"),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [uniqueIndex("uq_review_user_item").on(t.userId, t.orderItemId)],
);

export const wishlistItems = sqliteTable(
  "wishlist_items",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const newsletterSubscribers = sqliteTable("newsletter_subscribers", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  status: text("status").notNull().default("subscribed"),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const serviceablePincodes = sqliteTable("serviceable_pincodes", {
  pincode: text("pincode").primaryKey(),
  stateCode: text("state_code"),
  city: text("city"),
  codAllowed: integer("cod_allowed").notNull().default(1),
  restrictedAllowed: integer("restricted_allowed").notNull().default(1),
  etaMinDays: integer("eta_min_days"),
  etaMaxDays: integer("eta_max_days"),
  isActive: integer("is_active").notNull().default(1),
});

export const shippingRules = sqliteTable("shipping_rules", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  shippingClass: text("shipping_class").notNull().default("standard"),
  flatRatePaise: integer("flat_rate_paise").notNull().default(9900),
  freeAbovePaise: integer("free_above_paise"),
  isActive: integer("is_active").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const tasks = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  kind: text("kind").notNull().default("manual"),
  refType: text("ref_type"),
  refId: text("ref_id"),
  assigneeId: text("assignee_id").references(() => users.id),
  dueDate: text("due_date"),
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const adminNotifications = sqliteTable(
  "admin_notifications",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    isRead: integer("is_read").notNull().default(0),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [index("idx_admin_notif_read").on(t.isRead, t.createdAt)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: text("updated_at"),
});

export const outbox = sqliteTable(
  "outbox",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    payload: text("payload").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: text("next_attempt_at").notNull(),
    lastError: text("last_error"),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [index("idx_outbox_due").on(t.status, t.nextAttemptAt)],
);

export const jobLocks = sqliteTable("job_locks", {
  jobName: text("job_name").primaryKey(),
  lockedUntil: text("locked_until").notNull(),
  lastRunAt: text("last_run_at"),
  lastStatus: text("last_status"),
  lastError: text("last_error"),
});

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    before: text("before"),
    after: text("after"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (t) => [index("idx_audit_entity").on(t.entityType, t.entityId, t.createdAt)],
);
