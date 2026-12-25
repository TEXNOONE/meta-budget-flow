import { describe, expect, it } from "vitest";
import { duplicateOf, statement, type Op } from "@/lib/supplier";

const op = (date: string, delta: number, currency = "USD"): Op => ({ date, delta, currency, kind: "purchase", number: 1, purchase_id: null, note: null });
describe("supplier statement", () => {
  const ops = [op("2026-11-10", 100), op("2026-11-20", -30), op("2026-12-05", 50), op("2026-12-09", -120), op("2027-01-01", 7), op("2026-12-06", 9000, "UZS")];
  it("carries the opening balance and stops at the end date", () => {
    const [usd, uzs] = statement(ops, "2026-12-01", "2026-12-31");
    expect(usd).toMatchObject({ opening: 70, plus: 50, minus: 120, closing: 0 });
    expect(usd?.rows.map((r) => r.balance)).toEqual([120, 0]);
    expect(uzs).toMatchObject({ opening: 0, closing: 9000 });
  });
  it("covers everything without dates", () => expect(statement(ops, "", "")[0]?.closing).toBe(7));
});
describe("duplicateOf", () => {
  const all = [{ id: "1", name: "Alfa Kimyo", phone: "+998 90 123 45 67", inn: "123456789" }];
  const f = { id: "", name: "X", phone: "", inn: "" };
  it("matches name, phone and INN but not itself", () => {
    expect(duplicateOf({ ...f, name: " alfa  kimyo" }, all)?.id).toBe("1");
    expect(duplicateOf({ ...f, phone: "901234567" }, all)?.id).toBe("1");
    expect(duplicateOf({ ...f, inn: "123456789" }, all)?.id).toBe("1");
    expect(duplicateOf({ ...f, id: "1", name: "Alfa Kimyo" }, all)).toBeUndefined();
    expect(duplicateOf(f, all)).toBeUndefined();
  });
});
