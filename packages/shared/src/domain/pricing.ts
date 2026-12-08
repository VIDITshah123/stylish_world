import type { CouponType, PaymentMethod } from "../constants/index.js";
import {
  assertIntPaise,
  computeTaxInclusiveGst,
  largestRemainderAllocate,
  roundHalfUpDiv,
  splitGst,
} from "./money.js";

export interface PricableLineInput {
  variantId: string;
  productId: string;
  categoryId: string;
  brandId: string | null;
  sku: string;
  productName: string;
  variantTitle: string | null;
  qty: number;
  unitPricePaise: number;
  taxRateBp: number;
  hsnCode: string | null;
  weightG: number | null;
}

export interface CouponInput {
  code: string;
  type: CouponType;
  value: number; // percent in bp (1000 = 10%) or fixed paise
  maxDiscountPaise: number | null;
  minSubtotalPaise: number;
  scope: {
    productIds?: string[];
    categoryIds?: string[];
    brandIds?: string[];
  };
}

export interface ShippingSettingsInput {
  flatRatePaise: number;
  freeAbovePaise: number | null;
  codEnabled: boolean;
  codFeePaise: number;
  codMaxOrderPaise: number;
  shippingTaxRateBp: number;
  codFeeTaxRateBp: number;
  storeStateCode: string;
}

export interface PricedLineOutput {
  variantId: string;
  qty: number;
  unitPricePaise: number;
  grossPaise: number;
  discountPaise: number;
  lineTotalPaise: number;
  taxRateBp: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  netExGstPaise: number;
  hsnCode: string | null;
}

export interface PricingQuoteOutput {
  lines: PricedLineOutput[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  shippingTaxPaise: number;
  codFeePaise: number;
  codFeeTaxPaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  couponApplied: string | null;
  freeShippingApplied: boolean;
}

function isLineEligibleForCoupon(
  line: PricableLineInput,
  coupon: CouponInput,
): boolean {
  const { productIds, categoryIds, brandIds } = coupon.scope;
  const hasScope =
    (productIds && productIds.length > 0) ||
    (categoryIds && categoryIds.length > 0) ||
    (brandIds && brandIds.length > 0);
  if (!hasScope) return true;
  if (productIds?.includes(line.productId)) return true;
  if (categoryIds?.includes(line.categoryId)) return true;
  if (line.brandId && brandIds?.includes(line.brandId)) return true;
  return false;
}

/**
 * Deterministic, side-effect-free pricing & tax engine (TRD §6.1).
 */
export function calculateOrderQuote(params: {
  lines: readonly PricableLineInput[];
  coupon?: CouponInput | null;
  supplyStateCode: string;
  paymentMethod: PaymentMethod;
  settings: ShippingSettingsInput;
}): PricingQuoteOutput {
  const { lines, coupon, supplyStateCode, paymentMethod, settings } = params;

  const lineGrosses = lines.map((l) => {
    assertIntPaise(l.unitPricePaise, "unitPricePaise");
    if (l.qty <= 0 || !Number.isSafeInteger(l.qty)) {
      throw new Error(`Invalid qty: ${l.qty}`);
    }
    return l.unitPricePaise * l.qty;
  });

  const subtotalPaise = lineGrosses.reduce((a, b) => a + b, 0);

  let discountPaise = 0;
  let freeShippingApplied = false;
  let couponApplied: string | null = null;
  let eligibleLineWeights = lines.map(() => 0);

  if (coupon && subtotalPaise >= coupon.minSubtotalPaise) {
    eligibleLineWeights = lines.map((l, idx) =>
      isLineEligibleForCoupon(l, coupon) ? (lineGrosses[idx] ?? 0) : 0,
    );
    const eligibleSubtotal = eligibleLineWeights.reduce((a, b) => a + b, 0);

    if (coupon.type === "free_shipping") {
      freeShippingApplied = true;
      couponApplied = coupon.code;
    } else if (eligibleSubtotal > 0) {
      if (coupon.type === "percent") {
        discountPaise = roundHalfUpDiv(eligibleSubtotal * coupon.value, 10000);
      } else if (coupon.type === "fixed") {
        discountPaise = Math.min(coupon.value, eligibleSubtotal);
      }
      if (coupon.maxDiscountPaise !== null && coupon.maxDiscountPaise >= 0) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
      discountPaise = Math.min(discountPaise, eligibleSubtotal);
      couponApplied = coupon.code;
    }
  }

  const allocatedDiscounts = largestRemainderAllocate(
    discountPaise,
    eligibleLineWeights,
  );

  const pricedLines: PricedLineOutput[] = lines.map((l, idx) => {
    const grossPaise = lineGrosses[idx] ?? 0;
    const lineDiscount = allocatedDiscounts[idx] ?? 0;
    const lineTotalPaise = grossPaise - lineDiscount;
    const taxPaise = computeTaxInclusiveGst(lineTotalPaise, l.taxRateBp);
    const split = splitGst(taxPaise, supplyStateCode, settings.storeStateCode);
    return {
      variantId: l.variantId,
      qty: l.qty,
      unitPricePaise: l.unitPricePaise,
      grossPaise,
      discountPaise: lineDiscount,
      lineTotalPaise,
      taxRateBp: l.taxRateBp,
      taxPaise,
      cgstPaise: split.cgstPaise,
      sgstPaise: split.sgstPaise,
      igstPaise: split.igstPaise,
      netExGstPaise: lineTotalPaise - taxPaise,
      hsnCode: l.hsnCode,
    };
  });

  const postDiscountGoodsPaise = subtotalPaise - discountPaise;

  let shippingPaise = 0;
  if (lines.length > 0 && !freeShippingApplied) {
    const meetsFreeThreshold =
      settings.freeAbovePaise !== null &&
      postDiscountGoodsPaise >= settings.freeAbovePaise;
    shippingPaise = meetsFreeThreshold
      ? 0
      : Math.max(0, settings.flatRatePaise);
  }

  const codFeePaise =
    lines.length > 0 && paymentMethod === "cod"
      ? Math.max(0, settings.codFeePaise)
      : 0;

  const shippingTaxPaise = computeTaxInclusiveGst(
    shippingPaise,
    settings.shippingTaxRateBp,
  );
  const codFeeTaxPaise = computeTaxInclusiveGst(
    codFeePaise,
    settings.codFeeTaxRateBp,
  );

  const shippingSplit = splitGst(
    shippingTaxPaise,
    supplyStateCode,
    settings.storeStateCode,
  );
  const codSplit = splitGst(
    codFeeTaxPaise,
    supplyStateCode,
    settings.storeStateCode,
  );

  const itemsTaxPaise = pricedLines.reduce((acc, l) => acc + l.taxPaise, 0);
  const itemsCgst = pricedLines.reduce((acc, l) => acc + l.cgstPaise, 0);
  const itemsSgst = pricedLines.reduce((acc, l) => acc + l.sgstPaise, 0);
  const itemsIgst = pricedLines.reduce((acc, l) => acc + l.igstPaise, 0);

  const taxPaise = itemsTaxPaise + shippingTaxPaise + codFeeTaxPaise;
  const cgstPaise = itemsCgst + shippingSplit.cgstPaise + codSplit.cgstPaise;
  const sgstPaise = itemsSgst + shippingSplit.sgstPaise + codSplit.sgstPaise;
  const igstPaise = itemsIgst + shippingSplit.igstPaise + codSplit.igstPaise;

  const totalPaise = postDiscountGoodsPaise + shippingPaise + codFeePaise;

  return {
    lines: pricedLines,
    subtotalPaise,
    discountPaise,
    shippingPaise,
    shippingTaxPaise,
    codFeePaise,
    codFeeTaxPaise,
    taxPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalPaise,
    couponApplied,
    freeShippingApplied,
  };
}
