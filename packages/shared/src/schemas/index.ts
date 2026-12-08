import { z } from "zod";
import {
  COUPON_TYPES,
  ORDER_CHANNELS,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PRODUCT_FAMILIES,
  PRODUCT_STATUSES,
  RETURN_KINDS,
  SHIPPING_CLASSES,
  STAFF_ROLES,
} from "../constants/index.js";

export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")
  .transform((val) => (val.startsWith("+91") ? val : `+91${val}`));

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter a 6-digit PIN code");

export const addressInputSchema = z
  .object({
    label: z.string().trim().max(40).optional().nullable(),
    fullName: z.string().trim().min(2).max(100),
    phone: indianPhoneSchema,
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional().nullable(),
    landmark: z.string().trim().max(120).optional().nullable(),
    city: z.string().trim().min(2).max(80),
    stateCode: z.string().trim().length(2),
    pincode: pincodeSchema,
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const clothingAttributesSchema = z
  .object({
    fit: z.string().max(60).optional(),
    fabric: z.string().max(120).optional(),
    care: z.string().max(200).optional(),
    collection: z.string().max(80).optional(),
    modelDetails: z.string().max(200).optional(),
  })
  .passthrough();

export const shoesAttributesSchema = z
  .object({
    material: z.string().max(120).optional(),
    sole: z.string().max(120).optional(),
    closure: z.string().max(80).optional(),
    sizeSystemDefault: z.enum(["UK", "EU", "US"]).optional(),
  })
  .passthrough();

export const watchesAttributesSchema = z
  .object({
    movement: z.string().max(100).optional(),
    caseSizeMm: z.string().max(40).optional(),
    dialColour: z.string().max(60).optional(),
    strapMaterial: z.string().max(80).optional(),
    waterResistance: z.string().max(80).optional(),
  })
  .passthrough();

export const perfumesAttributesSchema = z
  .object({
    concentration: z
      .enum(["EDT", "EDP", "Parfum", "Cologne", "Extrait", "Mist"])
      .optional(),
    topNotes: z.array(z.string().max(60)).optional(),
    heartNotes: z.array(z.string().max(60)).optional(),
    baseNotes: z.array(z.string().max(60)).optional(),
    longevity: z.string().max(80).optional(),
    gender: z.enum(["Women", "Men", "Unisex"]).optional(),
  })
  .passthrough();

export const productCreateSchema = z
  .object({
    categoryId: z.string().min(1),
    brandId: z.string().min(1).nullable().optional(),
    name: z.string().trim().min(2).max(160),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .regex(/^[a-z0-9-]+$/),
    shortDescription: z.string().trim().max(300).nullable().optional(),
    description: z.string().max(10000).nullable().optional(),
    attributes: z.record(z.unknown()).default({}),
    optionNames: z.array(z.string().trim().min(1).max(40)).max(3).default([]),
    hsnCode: z.string().trim().max(16).nullable().optional(),
    taxRateBp: z.number().int().min(0).max(2800).default(1800),
    shippingClass: z.enum(SHIPPING_CLASSES).default("standard"),
    returnable: z.boolean().default(true),
    returnWindowDays: z.number().int().min(0).max(90).nullable().optional(),
    countryOfOrigin: z.string().trim().max(80).nullable().optional(),
    warrantyMonths: z.number().int().min(0).max(120).nullable().optional(),
    status: z.enum(PRODUCT_STATUSES).default("draft"),
    tags: z.array(z.string().trim().max(50)).default([]),
    sizeChartId: z.string().nullable().optional(),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
  })
  .strict();

export const variantInputSchema = z
  .object({
    sku: z.string().trim().min(2).max(64),
    barcode: z.string().trim().max(64).nullable().optional(),
    optionValues: z.record(z.string().trim().min(1).max(60)).default({}),
    mrpPaise: z.number().int().min(0),
    pricePaise: z.number().int().min(0),
    costPaise: z.number().int().min(0).nullable().optional(),
    weightG: z.number().int().min(0).nullable().optional(),
    lowStockThreshold: z.number().int().min(0).max(1000).default(3),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine((v) => v.pricePaise <= v.mrpPaise, {
    message: "Selling price cannot exceed MRP",
    path: ["pricePaise"],
  });

export const cartItemUpsertSchema = z
  .object({
    variantId: z.string().min(1),
    qty: z.number().int().min(1).max(20),
  })
  .strict();

export const cartItemPatchSchema = z
  .object({
    qty: z.number().int().min(0).max(20),
  })
  .strict();

export const checkoutQuoteSchema = z
  .object({
    addressId: z.string().min(1).optional(),
    pincode: pincodeSchema.optional(),
    supplyStateCode: z.string().length(2).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).default("online"),
    couponCode: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

export const checkoutCreateOrderSchema = z
  .object({
    addressId: z.string().min(1),
    paymentMethod: z.enum(PAYMENT_METHODS),
    couponCode: z.string().trim().max(40).nullable().optional(),
    notes: z.string().trim().max(400).optional(),
  })
  .strict();

export const razorpayVerifySchema = z
  .object({
    orderId: z.string().min(1),
    razorpayOrderId: z.string().min(1),
    razorpayPaymentId: z.string().min(1),
    razorpaySignature: z.string().min(1),
  })
  .strict();

export const orderTransitionSchema = z
  .object({
    toStatus: z.enum(ORDER_STATUSES),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const shipmentCreateSchema = z
  .object({
    courier: z.string().trim().min(2).max(80),
    awb: z.string().trim().min(2).max(80),
    trackingUrl: z.string().url().max(300).optional().nullable(),
    weightG: z.number().int().min(1).optional().nullable(),
    costPaise: z.number().int().min(0).optional().nullable(),
  })
  .strict();

export const orderCostsSchema = z
  .object({
    gatewayFeePaise: z.number().int().min(0).nullable().optional(),
    courierCostPaise: z.number().int().min(0).nullable().optional(),
    packagingCostPaise: z.number().int().min(0).nullable().optional(),
  })
  .strict();

export const stockInSchema = z
  .object({
    variantId: z.string().min(1),
    qty: z.number().int().min(1).max(100000),
    unitCostPaise: z.number().int().min(0),
    reason: z.string().trim().max(200).optional(),
    refType: z.string().trim().max(40).optional(),
    refId: z.string().trim().max(64).optional(),
  })
  .strict();

export const stockAdjustSchema = z
  .object({
    variantId: z.string().min(1),
    qtyDelta: z
      .number()
      .int()
      .refine((n) => n !== 0, "Quantity change must not be zero"),
    type: z.enum(["adjustment", "write_off", "correction"]),
    reason: z.string().trim().min(3).max(200),
  })
  .strict();

export const couponCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .transform((c) => c.toUpperCase()),
    type: z.enum(COUPON_TYPES),
    value: z.number().int().min(0),
    maxDiscountPaise: z.number().int().min(0).nullable().optional(),
    minSubtotalPaise: z.number().int().min(0).default(0),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
    usageLimit: z.number().int().min(1).nullable().optional(),
    perUserLimit: z.number().int().min(1).default(1),
    scope: z
      .object({
        productIds: z.array(z.string()).optional(),
        categoryIds: z.array(z.string()).optional(),
        brandIds: z.array(z.string()).optional(),
      })
      .default({}),
    isActive: z.boolean().default(true),
  })
  .strict();

export const returnRequestSchema = z
  .object({
    kind: z.enum(RETURN_KINDS),
    reasonCode: z.string().trim().min(2).max(60),
    reasonText: z.string().trim().max(500).optional(),
    photos: z.array(z.string().max(400)).max(5).default([]),
    items: z
      .array(
        z.object({
          orderItemId: z.string().min(1),
          qty: z.number().int().min(1),
          exchangeVariantId: z.string().min(1).optional(),
        }),
      )
      .min(1),
  })
  .strict();

export const expenseCreateSchema = z
  .object({
    categoryId: z.string().min(1),
    amountPaise: z.number().int().min(1),
    gstPaise: z.number().int().min(0).default(0),
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    vendor: z.string().trim().max(120).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    attachmentUrl: z.string().max(400).nullable().optional(),
    recurrence: z
      .enum(["monthly", "quarterly", "yearly"])
      .nullable()
      .optional(),
  })
  .strict();

export const staffInviteSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    role: z.enum(STAFF_ROLES),
  })
  .strict();

export const categoryInputSchema = z
  .object({
    parentId: z.string().nullable().optional(),
    name: z.string().trim().min(2).max(100),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9-]+$/),
    family: z.enum(PRODUCT_FAMILIES),
    sortOrder: z.number().int().default(0),
    isActive: z.boolean().default(true),
    imageUrl: z.string().max(400).nullable().optional(),
    seoTitle: z.string().max(160).nullable().optional(),
    seoDescription: z.string().max(320).nullable().optional(),
  })
  .strict();

export const manualOrderCreateSchema = z
  .object({
    channel: z.enum(ORDER_CHANNELS),
    customerName: z.string().trim().min(2).max(100),
    customerPhone: indianPhoneSchema,
    customerEmail: z.string().email().nullable().optional(),
    shippingAddress: addressInputSchema,
    paymentMethod: z.enum(PAYMENT_METHODS),
    markPaid: z.boolean().default(true),
    items: z
      .array(
        z.object({
          variantId: z.string().min(1),
          qty: z.number().int().min(1).max(50),
          overridePricePaise: z.number().int().min(0).optional(),
          overrideReason: z.string().trim().max(200).optional(),
        }),
      )
      .min(1),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId?: string;
  };
}
