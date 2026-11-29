import { describe, expect, it } from "vitest";
import { abcClasses, depositWorth } from "@/lib/erp";

describe("monthly report rules", () => {
  it("deposit worth adds stock and cash, subtracts supplier debt, net vs invested", () => {
    const r = depositWorth({ warehouseUSD: 10000, branchesUSD: 5000, cashUSD: 6000, supplierBalanceUSD: 500, invested: 20000 });
    expect(r.worth).toBe(20500);
    expect(r.net).toBe(500);
  });
  it("supplier owing us increases worth", () => {
    expect(depositWorth({ warehouseUSD: 0, branchesUSD: 0, cashUSD: 0, supplierBalanceUSD: -300, invested: 0 }).worth).toBe(300);
  });
  it("ABC classes by cumulative share", () => {
    const r = abcClasses([{ value: 10 }, { value: 70 }, { value: 15 }, { value: 5 }]);
    expect(r.map((x) => [x.value, x.cls])).toEqual([[70, "A"], [15, "A"], [10, "B"], [5, "C"]]);
  });
});
