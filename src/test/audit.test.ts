import { describe, expect, it, vi } from "vitest";
import { monthRange, openTill, thisMonth } from "@/lib/erp";
import { attempts } from "@/lib/attempts";
import { allRows, rowsOf } from "@/lib/all-rows";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

describe("Tashkent month", () => {
  it("belongs to the new month right after midnight in Tashkent", () => {
    expect(thisMonth(new Date("2026-12-31T19:30:00Z"))).toBe("2027-01");
    expect(thisMonth(new Date("2026-12-31T18:59:00Z"))).toBe("2026-12");
  });
  it("starts and ends at Tashkent midnight, with plain calendar days for date columns", () => {
    expect(monthRange("2026-12")).toEqual({ start: "2026-11-30T19:00:00.000Z", end: "2026-12-31T19:00:00.000Z", startDate: "2026-12-01", endDate: "2027-01-01" });
  });
});

describe("open till", () => {
  const shift = { id: "s", branch_id: "b", opened_at: "2026-12-21T05:00:00Z", opening_cash: 100 };
  it("counts sales, returns and cash taken out before the shift is closed", () => {
    const sales = [{ shift_id: "s", total_uzs: 69000 }, { shift_id: "s", total_uzs: -9000 }, { shift_id: "x", total_uzs: 5 }];
    const doc = { branch_id: "b", kind: "out", currency: "UZS", payment: "cash", amount: 1000, created_at: "2026-12-21T06:00:00+00:00" };
    expect(openTill(shift, sales, [doc, { ...doc, kind: "in", amount: 400 }, { ...doc, created_at: "2026-12-20T06:00:00Z" }, { ...doc, branch_id: null }])).toBe(59500);
  });
});

describe("password guessing", () => {
  it("locks after 8 failures and opens again after 15 minutes or a success", () => {
    const g = attempts();
    for (let i = 0; i < 7; i++) g.fail("p", 0);
    expect(g.locked("p", 0)).toBe(false);
    g.fail("p", 0);
    expect(g.locked("p", 1)).toBe(true);
    expect(g.locked("other", 1)).toBe(false);
    expect(g.locked("p", 15 * 60e3)).toBe(false);
  });
});

describe("loading rows", () => {
  it("reads past 1000 rows and never hides an error", async () => {
    const all = Array.from({ length: 2300 }, (_, i) => i);
    expect(await allRows((a, b) => Promise.resolve({ data: all.slice(a, b + 1), error: null }))).toHaveLength(2300);
    expect(() => rowsOf({ data: null, error: { message: "x" } })).toThrow();
  });
});

describe("telegram text", () => {
  it("splits long messages at line ends and strips markup", async () => {
    const { plainText, splitText } = await import("@/lib/telegram.server");
    const parts = splitText(Array.from({ length: 300 }, (_, i) => `• tovar ${i} xxxxxxxxxxxxxxx`).join("\n"));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 3900)).toBe(true);
    expect(parts.join("\n").split("\n")).toHaveLength(300);
    expect(plainText("<b>Fairy & Co</b> &lt;1")).toBe("Fairy & Co <1");
  });
});

describe("dates on screen", () => {
  it("are written day.month.year in Tashkent time", async () => {
    const { fmtDate, fmtDateTime } = await import("@/lib/brand");
    expect(fmtDateTime("2026-12-25T19:31:00Z")).toBe("26.12.2026 00:31");
    expect(fmtDate("2026-12-31T20:00:00Z")).toBe("01.01.2027");
  });
});
