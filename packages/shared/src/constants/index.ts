export const ROLES = [
  "customer",
  "owner",
  "manager",
  "inventory",
  "fulfilment",
  "support",
  "accountant",
] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES = [
  "owner",
  "manager",
  "inventory",
  "fulfilment",
  "support",
  "accountant",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PRODUCT_FAMILIES = [
  "clothing",
  "shoes",
  "watches",
  "perfumes",
  "other",
] as const;
export type ProductFamily = (typeof PRODUCT_FAMILIES)[number];

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const SHIPPING_CLASSES = ["standard", "fragile", "restricted"] as const;
export type ShippingClass = (typeof SHIPPING_CLASSES)[number];

export const ORDER_CHANNELS = [
  "web",
  "instagram",
  "whatsapp",
  "phone",
  "store",
  "other",
] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const ORDER_STATUSES = [
  "pending_payment",
  "awaiting_verification",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "rto",
  "partially_returned",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["online", "cod"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "partially_refunded",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const RETURN_KINDS = ["return", "exchange"] as const;
export type ReturnKind = (typeof RETURN_KINDS)[number];

export const RETURN_STATUSES = [
  "requested",
  "approved",
  "rejected",
  "in_transit",
  "received",
  "qc_passed",
  "qc_failed",
  "refunded",
  "closed",
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const SHIPMENT_STATUSES = [
  "created",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "failed_attempt",
  "rto_initiated",
  "rto_received",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const INVENTORY_MOVEMENT_TYPES = [
  "stock_in",
  "sale",
  "return_restock",
  "adjustment",
  "write_off",
  "correction",
] as const;
export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

export const COUPON_TYPES = ["percent", "fixed", "free_shipping"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Marketing & Ads", kind: "operating" },
  { name: "Packaging", kind: "fulfilment" },
  { name: "Courier/Shipping", kind: "fulfilment" },
  { name: "Rent", kind: "operating" },
  { name: "Salaries", kind: "operating" },
  { name: "Software & Tools", kind: "operating" },
  { name: "Photography/Content", kind: "operating" },
  { name: "Utilities", kind: "operating" },
  { name: "Miscellaneous", kind: "other" },
] as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  STEP_UP_REQUIRED: "STEP_UP_REQUIRED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  INVALID_STATE_TRANSITION: "INVALID_STATE_TRANSITION",
  OUT_OF_STOCK: "OUT_OF_STOCK",
  BUSINESS_RULE: "BUSINESS_RULE",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export const INDIAN_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};
