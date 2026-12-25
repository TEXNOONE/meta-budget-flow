import { describe, expect, it } from "vitest";
import { docProblem, docTotal, payState, tashkentToday } from "@/lib/purchase";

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
});
