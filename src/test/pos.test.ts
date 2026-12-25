import { describe, expect, it } from "vitest";
import { addToCart, cartGross, cashHints, receiptHtml, setCartQty, type Receipt } from "@/lib/pos";
import { countResult, netProfit } from "@/lib/erp";

const p = { product_id: "a", name: "Sovun", unit: "dona", price: 10000, max: 3 };
describe("POS cart", () => {
  it("never sells more than the branch has", () => {
    let c = addToCart([], p); c = addToCart(c, p, 5);
    expect(c[0]?.qty).toBe(3);
    expect(cartGross(setCartQty(c, "a", 2))).toBe(20000);
    expect(setCartQty(c, "a", 0)).toEqual([]);
    expect(addToCart([], { ...p, max: 0 })).toEqual([]);
  });
  it("suggests banknotes at or above the total", () => expect(cashHints(69000)).toEqual([69000, 70000, 100000, 200000]));
});
describe("receipt", () => {
  const r: Receipt = { branch: { name: "ZINNUR <1>", address: "Qo'qon", phone: null }, number: 7, date: "2026-12-25T20:30:00Z", cashier: "Laylo", payment: "cash", returnOf: null, items: [{ name: "Sovun", unit: "dona", qty: 2, price: 9000, list: 10000 }], total: 18000, discount: 2000, given: 20000 };
  const text = (h: string) => h.replace(/<style>.*?<\/style>/s, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  it("carries the branch, Tashkent time, discount and change", () => {
    const t = text(receiptHtml(r, { auto: true, width: 80, footer: "Rahmat" }));
    for (const s of ["ZINNUR &lt;1&gt;", "№7", "26.12.2026 01:30", "Laylo", "Chegirma -2 000", "18 000 so'm", "Qaytim 2 000", "Rahmat"]) expect(t).toContain(s);
  });
  it("marks a return", () => expect(text(receiptHtml({ ...r, total: -18000, discount: 0, returnOf: 5, given: null }, { auto: true, width: 58, footer: "" }))).toContain("QAYTARILDI 18 000"));
});
describe("profit after a stock count", () => {
  it("subtracts shortage and adds surplus at cost", () => {
    const l = (system_qty: number, counted_qty: number, cost_uzs: number) => ({ system_qty, counted_qty, inventory_item_costs: { cost_uzs } });
    const c = countResult([{ inventory_items: [l(10, 8, 1000), l(5, 6, 300), l(4, 4, 99)] }]);
    expect(c).toEqual({ shortage: 2000, surplus: 300 });
    expect(netProfit({ revenue: 10000, cogs: 5000, expenses: 1000, payroll: 500, ...c })).toBe(1800);
  });
});
