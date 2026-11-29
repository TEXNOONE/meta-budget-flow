import { describe, expect, it } from "vitest";
import { receiptAmount, receiptDifference, settlementSchema } from "@/lib/day-end";

const shiftId = "00000000-0000-4000-8000-000000000001";
describe("Branch receipt reconciliation", () => {
  it("shows zero when both cash and card equal the expected amounts", () => {
    expect(receiptDifference(100000, 50000, 100000, 50000)).toBe(0);
  });
  it("shows a minus for a shortage", () => {
    expect(receiptDifference(100000, 50000, 90000, 50000)).toBe(-10000);
  });
  it("shows a plus for an excess", () => {
    expect(receiptDifference(100000, 50000, 110000, 50000)).toBe(10000);
  });
  it("requires explicit actual amounts, allowing zero but not blank or negative", () => {
    expect(receiptAmount("")).toBeNull();
    expect(receiptAmount("-1")).toBeNull();
    expect(receiptAmount("Infinity")).toBeNull();
    expect(receiptAmount("0")).toBe(0);
  });
  it("rejects submitting the same branch shift twice", () => {
    const item = { shift_id: shiftId, actual_cash: 100000, actual_card: 50000 };
    expect(settlementSchema.safeParse({ date: "2026-11-29", items: [item, item] }).success).toBe(false);
    expect(settlementSchema.safeParse({ date: "2026-11-29", items: [item] }).success).toBe(true);
  });
});