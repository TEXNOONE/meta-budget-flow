import { describe, expect, it } from "vitest";
import { normalizePhone } from "@/lib/phone";
describe("normalizePhone", () => {
  it("same number in any format matches", () => {
    expect(normalizePhone("+998 90 123-45-67")).toBe("+998901234567");
    expect(normalizePhone("901234567")).toBe("+998901234567");
  });
  it("rejects too short", () => { expect(normalizePhone("12345")).toBeNull(); });
});
