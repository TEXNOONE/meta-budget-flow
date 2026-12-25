import { describe, expect, it } from "vitest";
import { byCode, countRows, countSummary } from "@/lib/inventory";

const p = (id: string, group: string | null = null, barcode: string | null = null) => ({ id, name: id, unit: "dona", sku: `S${id}`, barcode, brand: null, group_name: group });
const products = [p("a", "x", "111"), p("b", "x"), p("c", "y"), p("d")];
const stock = new Map([["a", 10], ["b", 4], ["c", 2]]);
const cost = new Map([["a", 100], ["b", 50]]);
const items = [{ product_id: "a", system_qty: 12, counted_qty: 9, cost: null }, { product_id: "d", system_qty: 0, counted_qty: 1, cost: null }];

describe("stock count", () => {
  it("lists stock of the group plus anything counted, using the stock at the time of counting", () => {
    const rows = countRows(products, stock, items, { group: "x", open: true, cost });
    expect(rows.map((r) => [r.id, r.system, r.counted, r.diff])).toEqual([["a", 12, 9, -3], ["b", 4, null, 0], ["d", 0, 1, 1]]);
    expect(countSummary(rows)).toMatchObject({ total: 3, counted: 2, rest: 1, short: 1, shortSum: 300, over: 1, overSum: 0 });
    expect(countSummary(rows, true)).toMatchObject({ short: 2, shortSum: 500 });
  });
  it("shows only its own lines once closed, at the saved cost", () => {
    const rows = countRows(products, stock, [{ ...items[0]!, cost: 70 }], { group: null, open: false, cost });
    expect(rows.map((r) => [r.id, r.cost])).toEqual([["a", 70]]);
  });
  it("finds a product by barcode or article", () => expect([byCode(products, "111")?.id, byCode(products, " sb ")?.id, byCode(products, "")]).toEqual(["a", "b", undefined]));
});
