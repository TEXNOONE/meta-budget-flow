import { describe, it, expect } from "vitest";
import { dealStats } from "@/lib/crm";

describe("dealStats", () => {
  const deals = [
    { stage: "won", value: 100, lead_id: "a" },
    { stage: "won", value: 50, lead_id: "a" },
    { stage: "lost", value: 30, lead_id: "b" },
    { stage: "proposal", value: 20, lead_id: null },
  ];
  it("sums total and won value separately", () => {
    const s = dealStats(deals, 4);
    expect(s.total).toBe(200);
    expect(s.wonValue).toBe(150);
  });
  it("counts only non-won, non-lost as open", () => expect(dealStats(deals, 4).open).toBe(1));
  it("conversion = unique leads with won deal / leads", () => expect(dealStats(deals, 4).conversion).toBe(25));
  it("zero leads gives 0 conversion", () => expect(dealStats([], 0).conversion).toBe(0));
});
