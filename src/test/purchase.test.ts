import { describe, expect, it } from "vitest";
import { catalog, docProblem, docTotal, lastPrice, payState, supplierProducts, tashkentToday } from "@/lib/purchase";

const n = () => "Sovun";
const line = { product_id: "1", qty: "2", price: "5" };
describe("purchase", () => {
  it("uses the Tashkent date after local midnight", () => expect(tashkentToday(new Date("2026-12-25T20:00:00Z"))).toBe("2026-12-26"));
  it("derives payment state", () => expect([payState(100, 100), payState(100, 40), payState(100, 0), payState(0, 0)]).toEqual(["none", "part", "full", "full"]));
  it("sums lines", () => expect(docTotal([line, { ...line, qty: "" }])).toBe(10));
  it("rejects a missing price but allows free goods", () => {
    const f = { supplier: "a", rate: 12000 };
    expect(docProblem({ ...f, lines: [{ ...line, price: "" }] }, n)).toContain("narxini");
    expect(docProblem({ ...f, lines: [{ ...line, price: "0" }] }, n)).toBeNull();
    expect(docProblem({ ...f, rate: 0, lines: [line] }, n)).toContain("Kurs");
    expect(docProblem({ ...f, lines: [] }, n)).toContain("tovar");
  });
  const doc = (supplier_id: string, status: string, product_id: string, price: number, currency = "USD") => ({ supplier_id, status, currency, purchase_items: [{ product_id, price }] });
  const hist = [doc("b", "posted", "1", 9), doc("a", "posted", "1", 5), doc("a", "cancelled", "2", 1), doc("a", "draft", "3", 2)];
  it("knows the supplier's products and price", () => {
    expect([...supplierProducts(hist, "a")]).toEqual(["1", "3"]);
    expect(supplierProducts(hist, "").size).toBe(0);
    expect([lastPrice(hist, "1", "USD", "a"), lastPrice(hist, "1", "USD", "z"), lastPrice(hist, "1", "UZS", "a"), lastPrice(hist, "3", "USD", "a")]).toEqual([5, 9, null, null]);
  });
  it("lists the supplier's products, and searches everything", () => {
    const p = ["Atir sovun", "Kir sovun", "Kukun"].map((name, i) => ({ id: String(i), name, sku: null, barcode: null, brand: null }));
    const ids = (q: string, mine: boolean) => catalog(p, new Set(["1"]), q, mine).map((x) => x.id);
    expect([ids("", true), ids("", false), ids("sovun", true)]).toEqual([["1"], ["0", "1", "2"], ["1", "0"]]);
  });
});
