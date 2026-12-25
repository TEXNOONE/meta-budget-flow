import { describe, expect, it } from "vitest";
import { isStale, priceState, rulePrice, stockState } from "@/lib/product";

describe("product prices", () => {
  it("applies each rule and refuses a markup without a cost", () => {
    expect([rulePrice("fixed", 9000, 0), rulePrice("percent", 20, 10000), rulePrice("amount", 500, 10000)]).toEqual([9000, 12000, 10500]);
    expect([rulePrice("percent", 20, 0), rulePrice("fixed", 0, 10000)]).toEqual([null, null]);
  });
  it("flags missing, loss-making and outdated prices", () => {
    expect(priceState(0, "fixed", 0, 100)).toBe("none");
    expect(priceState(144000, "percent", 20, 150000)).toBe("loss");
    expect(priceState(144000, "percent", 20, 130000)).toBe("stale");
    expect(priceState(144000, "percent", 20, 120000)).toBe("ok");
    expect(isStale(144000, "fixed", 144000, 150000)).toBe(false);
  });
  it("flags low stock only when a minimum is set", () => expect([stockState(0, 0), stockState(3, 5), stockState(3, 0)]).toEqual(["out", "low", "ok"]));
});
