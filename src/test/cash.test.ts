import { describe, expect, it } from "vitest";
import { cashFlow, periodRange, toCsv, totals, type CashDoc } from "@/lib/cash";
import { NON_EXPENSE } from "@/lib/erp";

const d = (kind: string, category: string, currency: string, amount: number, date: string): CashDoc => ({ kind, category, currency, amount, date, payment: "cash", receipt_id: null });
const docs = [d("in", "boshqa", "UZS", 1000, "2026-10-05"), d("in", "boshqa", "UZS", 500, "2026-11-05"), d("out", "ijara", "UZS", 300, "2026-11-06"), d("in", "boshqa", "USD", 10, "2026-11-07"),
  d("out", "ko'chirish", "USD", 4, "2026-12-01"), d("in", "ko'chirish", "UZS", 48, "2026-12-01"), d("out", "soliq", "UZS", 200, "2026-12-02")];

describe("cash flow", () => {
  it("balances every month in every currency", () => {
    const m = ["2026-11", "2026-12"];
    expect(cashFlow(docs, m, "UZS", 12)).toMatchObject({ opening: [1000, 1200], closing: [1200, 1048], move: [0, 48] });
    expect(cashFlow(docs, m, "USD", 12)).toMatchObject({ opening: [0, 10], closing: [10, 6], move: [0, -4] });
    const all = cashFlow(docs, m, "ALL", 12);
    expect(all.closing).toEqual([1320, 1120]);
    expect(all.move).toEqual([0, 0]);
  });
  it("leaves transfers out of income and expense", () => {
    expect(totals(docs)).toEqual({ in: { UZS: 1500, USD: 10 }, out: { UZS: 500, USD: 0 } });
    expect(NON_EXPENSE).toEqual(expect.arrayContaining(["ko'chirish", "qarz"]));
  });
  it("builds periods across year ends", () => {
    expect(periodRange("prev", "2027-01-15")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodRange("month", "2027-02-10")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });
  it("writes a safe table", () => expect(toCsv([["=1+1", 2.5, 'a"b', null]])).toBe('\uFEFF"\'=1+1";2,5;"a""b";""'));
});
