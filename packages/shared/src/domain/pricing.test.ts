import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  calculateOrderQuote,
  canTransitionOrder,
  canTransitionReturn,
  computeTaxInclusiveGst,
  computeWeightedAverageCost,
  formatInr,
  getIndianFinancialYear,
  getIstDateString,
  hasPermission,
  istDayToUtcRange,
  largestRemainderAllocate,
  splitGst,
} from "../index.js";

const baseSettings = {
  flatRatePaise: 9900,
  freeAbovePaise: 199900,
  codEnabled: true,
  codFeePaise: 4900,
  codMaxOrderPaise: 1000000,
  shippingTaxRateBp: 1800,
  codFeeTaxRateBp: 1800,
  storeStateCode: "24",
};

describe("money & tax engine", () => {
  it("allocates discounts using largest remainder so sum equals total exactly", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500000 }),
        fc.array(fc.integer({ min: 0, max: 200000 }), {
          minLength: 1,
          maxLength: 12,
        }),
        (discount, weights) => {
          const sumW = weights.reduce((a, b) => a + b, 0);
          const alloc = largestRemainderAllocate(discount, weights);
          expect(alloc).toHaveLength(weights.length);
          const expectedSum = sumW === 0 ? 0 : Math.min(discount, sumW);
          expect(alloc.reduce((a, b) => a + b, 0)).toBe(expectedSum);
          for (let i = 0; i < weights.length; i++) {
            expect(alloc[i]).toBeGreaterThanOrEqual(0);
            expect(alloc[i]).toBeLessThanOrEqual(weights[i]!);
          }
        },
      ),
    );
  });

  it("computes GST-inclusive tax and splits CGST/SGST vs IGST accurately", () => {
    // ₹1,180 at 18% GST -> ₹180 tax (18000 paise)
    expect(computeTaxInclusiveGst(118000, 1800)).toBe(18000);
    // Odd paise split: 101 paise intra-state -> CGST 50, SGST 51
    expect(splitGst(101, "24", "24")).toEqual({
      cgstPaise: 50,
      sgstPaise: 51,
      igstPaise: 0,
    });
    expect(splitGst(101, "27", "24")).toEqual({
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 101,
    });
  });

  it("produces exact order quote totals and reconciles lines to order total", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            price: fc.integer({ min: 100, max: 250000 }),
            qty: fc.integer({ min: 1, max: 5 }),
            taxRateBp: fc.constantFrom(0, 500, 1200, 1800),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        fc.integer({ min: 0, max: 3000 }),
        fc.constantFrom<"online" | "cod">("online", "cod"),
        fc.constantFrom("24", "27"),
        (items, pctBp, paymentMethod, stateCode) => {
          const lines = items.map((item, idx) => ({
            variantId: `v${idx}`,
            productId: `p${idx}`,
            categoryId: `c${idx}`,
            brandId: `b${idx}`,
            sku: `SKU-${idx}`,
            productName: `Product ${idx}`,
            variantTitle: "Default",
            qty: item.qty,
            unitPricePaise: item.price,
            taxRateBp: item.taxRateBp,
            hsnCode: "6109",
            weightG: 200,
          }));

          const quote = calculateOrderQuote({
            lines,
            coupon:
              pctBp > 0
                ? {
                    code: "SAVE",
                    type: "percent",
                    value: pctBp,
                    maxDiscountPaise: null,
                    minSubtotalPaise: 0,
                    scope: {},
                  }
                : null,
            supplyStateCode: stateCode,
            paymentMethod,
            settings: baseSettings,
          });

          const lineDiscountSum = quote.lines.reduce(
            (s, l) => s + l.discountPaise,
            0,
          );
          const lineTotalSum = quote.lines.reduce(
            (s, l) => s + l.lineTotalPaise,
            0,
          );
          expect(lineDiscountSum).toBe(quote.discountPaise);
          expect(lineTotalSum).toBe(quote.subtotalPaise - quote.discountPaise);
          expect(quote.totalPaise).toBe(
            lineTotalSum + quote.shippingPaise + quote.codFeePaise,
          );
          expect(quote.cgstPaise + quote.sgstPaise + quote.igstPaise).toBe(
            quote.taxPaise,
          );
          expect(quote.totalPaise).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });

  it("computes weighted-average cost per PRD US-08", () => {
    // 10 units at ₹500 + 10 units at ₹600 -> ₹550
    expect(computeWeightedAverageCost(10, 50000, 10, 60000)).toBe(55000);
    // 0 on hand + 5 at ₹399 -> ₹399
    expect(computeWeightedAverageCost(0, 0, 5, 39900)).toBe(39900);
  });

  it("formats INR with Indian grouping and minus sign", () => {
    expect(formatInr(12450000)).toBe("₹1,24,500");
    expect(formatInr(-50000)).toBe("−₹500");
    expect(formatInr(429950)).toBe("₹4,299.50");
  });
});

describe("state machines, RBAC & IST time", () => {
  it("blocks illegal order transitions and allows valid ones", () => {
    expect(canTransitionOrder("confirmed", "packed")).toBe(true);
    expect(canTransitionOrder("confirmed", "delivered")).toBe(false);
    expect(canTransitionOrder("shipped", "cancelled")).toBe(false);
    expect(canTransitionReturn("received", "qc_passed")).toBe(true);
    expect(canTransitionReturn("requested", "refunded")).toBe(false);
  });

  it("enforces deny-by-default RBAC permissions", () => {
    expect(hasPermission("customer", "orders:read")).toBe(false);
    expect(hasPermission("fulfilment", "cost:read")).toBe(false);
    expect(hasPermission("fulfilment", "orders:process")).toBe(true);
    expect(hasPermission("accountant", "finance:read")).toBe(true);
    expect(hasPermission("accountant", "staff:manage")).toBe(false);
    expect(hasPermission("owner", "staff:manage")).toBe(true);
  });

  it("converts UTC timestamps to IST calendar days and Indian FY", () => {
    // 2026-04-01T00:00:00Z is 05:30 IST -> 2026-04-01 (FY 2026-27)
    expect(getIstDateString("2026-04-01T00:00:00.000Z")).toBe("2026-04-01");
    expect(getIndianFinancialYear("2026-04-01T00:00:00.000Z")).toBe("2026-27");
    // 2026-03-31T18:30:00Z is 2026-04-01 00:00 IST
    expect(getIstDateString("2026-03-31T18:30:00.000Z")).toBe("2026-04-01");
    // 2026-03-31T18:29:59Z is 2026-03-31 23:59:59 IST -> FY 2025-26
    expect(getIndianFinancialYear("2026-03-31T18:29:59.000Z")).toBe("2025-26");

    const { fromUtc, toUtc } = istDayToUtcRange("2026-11-15");
    expect(fromUtc).toBe("2026-11-14T18:30:00.000Z");
    expect(toUtc).toBe("2026-11-15T18:30:00.000Z");
  });
});
