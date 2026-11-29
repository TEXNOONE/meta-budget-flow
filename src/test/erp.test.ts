import { describe, expect, it } from "vitest";
import { payrollBalance, cashBalance, ledgerBalance, canEdit, canSeeCost, companyResult, netProfit, payroll, toUZS } from "@/lib/erp";

describe("MTG business rules", () => {
  it("company profit counts against invested capital (owner's example)", () => {
    const r = companyResult({ invested: 20000, spent: 1000, netProfit: 1500 });
    expect(r.remaining).toBe(19000);
    expect(r.value).toBe(20500);
    expect(r.profit).toBe(500);
  });
  it("company is in loss when net profit does not cover equipment spend", () => {
    expect(companyResult({ invested: 20000, spent: 1000, netProfit: 400 }).profit).toBe(-600);
  });
  it("month net profit subtracts cost, expenses and payroll", () => {
    expect(netProfit({ revenue: 10000, cogs: 6000, expenses: 1000, payroll: 1500 })).toBe(1500);
  });
  it("USD purchase cost converts to so'm by rate", () => {
    expect(toUZS(10, "USD", 12800)).toBe(128000);
    expect(toUZS(5000, "UZS", 12800)).toBe(5000);
  });
  it("payroll = daily rate × days + bonus − deduction", () => {
    expect(payroll(100000, 22, 50000, 20000)).toBe(2230000);
  });
  it("cash balance keeps so'm and dollars apart", () => {
    expect(cashBalance(1000000, [{ kind: "in", currency: "USD", amount: 500 }, { kind: "out", currency: "UZS", amount: 200000 }])).toEqual({ uzs: 800000, usd: 500 });
  });
  it("branch receipts credit the deposit once without recognising sales again", () => {
    const receipts = [
      { kind: "in", currency: "UZS", amount: 100000, receipt_id: "cash-receipt" },
      { kind: "in", currency: "UZS", amount: 50000, receipt_id: "card-receipt" },
    ];
    expect(ledgerBalance(receipts)).toEqual({ uzs: 150000, usd: 0 });
    expect(cashBalance(150000, receipts)).toEqual({ uzs: 150000, usd: 0 });
  });
  it("only owner and SEO see cost; only owner edits", () => {
    expect(canSeeCost("seo")).toBe(true);
    expect(canSeeCost("cashier")).toBe(false);
    expect(canSeeCost("warehouse")).toBe(false);
    expect(canEdit("seo")).toBe(false);
    expect(canEdit("owner")).toBe(true);
  });
  it("payroll balance: overpaid employee becomes a debtor", () => {
    expect(payrollBalance(3000000, 1000000)).toBe(2000000);
    expect(payrollBalance(3000000, 3500000)).toBe(-500000);
  });
});

import { salePrice, isEan13 } from "@/lib/erp";
describe("price list markup", () => {
  it("adds a fixed so'm markup", () => expect(salePrice(5000, "amount", 500)).toBe(5500));
  it("adds a percent markup", () => expect(salePrice(5000, "percent", 12)).toBe(5600));
});
describe("barcode", () => {
  it("accepts a valid EAN-13", () => expect(isEan13("4006381333931")).toBe(true));
  it("rejects a wrong check digit", () => expect(isEan13("4006381333932")).toBe(false));
});
