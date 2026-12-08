/**
 * Integer-only money, tax, allocation, and weighted-average cost helpers.
 * All monetary amounts are integer paise (INR * 100). Never floats.
 */

export function assertIntPaise(value: number, label = "amount"): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer in paise, got ${value}`);
  }
}

/**
 * Half-up integer division for non-negative numerator/denominator.
 * Falls back cleanly for signed numerators (rounds away from zero on .5).
 */
export function roundHalfUpDiv(numerator: number, denominator: number): number {
  if (denominator <= 0 || !Number.isSafeInteger(denominator)) {
    throw new Error(`Invalid denominator: ${denominator}`);
  }
  const sign = numerator < 0 ? -1 : 1;
  const absNum = Math.abs(numerator);
  return sign * Math.floor((absNum * 2 + denominator) / (2 * denominator));
}

/**
 * Compute GST included in a GST-inclusive amount in paise.
 * Formula (TRD §6.1): round(inclusive * rateBp / (10000 + rateBp)), half-up.
 */
export function computeTaxInclusiveGst(
  inclusivePaise: number,
  rateBp: number,
): number {
  assertIntPaise(inclusivePaise, "inclusivePaise");
  if (rateBp <= 0 || inclusivePaise <= 0) return 0;
  return roundHalfUpDiv(inclusivePaise * rateBp, 10000 + rateBp);
}

/**
 * Split total GST paise into CGST/SGST (intra-state) or IGST (inter-state).
 * TRD §6.1: CGST = floor(tax / 2), SGST = tax - CGST.
 */
export function splitGst(
  taxPaise: number,
  supplyStateCode: string,
  storeStateCode: string,
): { cgstPaise: number; sgstPaise: number; igstPaise: number } {
  assertIntPaise(taxPaise, "taxPaise");
  if (taxPaise <= 0) return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
  if (supplyStateCode && storeStateCode && supplyStateCode === storeStateCode) {
    const cgstPaise = Math.floor(taxPaise / 2);
    return { cgstPaise, sgstPaise: taxPaise - cgstPaise, igstPaise: 0 };
  }
  return { cgstPaise: 0, sgstPaise: 0, igstPaise: taxPaise };
}

/**
 * Largest-remainder allocation (Hamilton method) across integer weights.
 * Guarantees Σ allocations === totalPaise, each allocation <= weight[i].
 */
export function largestRemainderAllocate(
  totalPaise: number,
  weights: readonly number[],
): number[] {
  assertIntPaise(totalPaise, "totalPaise");
  if (weights.length === 0) return [];
  if (totalPaise <= 0) return weights.map(() => 0);

  const sumWeights = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (sumWeights <= 0) return weights.map(() => 0);

  const cappedTotal = Math.min(totalPaise, sumWeights);
  const base = weights.map((w, idx) => {
    const cleanW = Math.max(0, w);
    const exactNumerator = cappedTotal * cleanW;
    const quotient = Math.floor(exactNumerator / sumWeights);
    const remainder = exactNumerator % sumWeights;
    return { idx, quotient, remainder, weight: cleanW };
  });

  let allocated = base.reduce((acc, b) => acc + b.quotient, 0);
  let remaining = cappedTotal - allocated;

  const byRemainder = [...base].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.idx - b.idx;
  });

  const result = base.map((b) => b.quotient);
  for (const item of byRemainder) {
    if (remaining <= 0) break;
    if ((result[item.idx] ?? 0) < item.weight) {
      result[item.idx] = (result[item.idx] ?? 0) + 1;
      remaining -= 1;
      allocated += 1;
    }
  }
  return result;
}

/**
 * Weighted-average cost calculation on stock-in / sellable return restock.
 * Formula (TRD §5.7): round((existingOnHand * existingAvg + addedQty * unitCost) / (existingOnHand + addedQty)).
 */
export function computeWeightedAverageCost(
  existingOnHand: number,
  existingAvgCostPaise: number,
  addedQty: number,
  addedUnitCostPaise: number,
): number {
  if (addedQty <= 0) return existingAvgCostPaise;
  const totalQty = existingOnHand + addedQty;
  if (totalQty <= 0) return addedUnitCostPaise;
  const totalValue =
    existingOnHand * existingAvgCostPaise + addedQty * addedUnitCostPaise;
  return roundHalfUpDiv(totalValue, totalQty);
}

/**
 * Format integer paise in Indian Rupee grouping: e.g. 12450000 -> "₹1,24,500" or "₹1,24,500.50".
 * Omits ".00" for whole rupee amounts unless showZeroPaise is true.
 */
export function formatInr(
  paise: number,
  options: { showZeroPaise?: boolean; signed?: boolean } = {},
): string {
  const { showZeroPaise = false, signed = false } = options;
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const hasFraction = absPaise % 100 !== 0;
  const rupees = absPaise / 100;

  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction || showZeroPaise ? 2 : 0,
    maximumFractionDigits: hasFraction || showZeroPaise ? 2 : 0,
  }).format(rupees);

  if (isNegative) return `−${formatted}`;
  if (signed && paise > 0) return `+${formatted}`;
  return formatted;
}
