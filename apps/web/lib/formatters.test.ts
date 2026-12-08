import { describe, expect, it } from "vitest";
import { formatInr, formatIstDate } from "@stylish-world/shared";

describe("web formatting helpers", () => {
  it("formats INR paise using Indian numbering", () => {
    expect(formatInr(199900)).toBe("₹1,999");
    expect(formatInr(12450000)).toBe("₹1,24,500");
  });

  it("formats UTC dates in IST", () => {
    expect(formatIstDate("2026-11-15T19:00:00.000Z")).toContain("16");
  });
});
