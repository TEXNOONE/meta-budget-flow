import { salePrice, type MarkupType } from "@/lib/erp";

export type PriceType = MarkupType | "fixed";
export const PRICE_LABEL: Record<PriceType, string> = { fixed: "Aniq narx, so'm", percent: "Ustama, %", amount: "Ustama, so'm" };

/** Sale price a rule gives at this cost, or null when it cannot be worked out (no value, or a markup without a known cost). */
export function rulePrice(type: PriceType, value: number, costUZS: number): number | null {
  if (!(value > 0)) return null;
  if (type === "fixed") return Math.round(value);
  return costUZS > 0 ? salePrice(costUZS, type, value) : null;
}

export type PriceState = "none" | "loss" | "stale" | "ok";
/** none: no price; loss: below cost; stale: the markup gives another price at today's rate. */
export function priceState(sale: number, type: PriceType, value: number, costUZS: number): PriceState {
  if (!(sale > 0)) return "none";
  if (costUZS > 0 && sale < Math.round(costUZS)) return "loss";
  return isStale(sale, type, value, costUZS) ? "stale" : "ok";
}
export function isStale(sale: number, type: PriceType, value: number, costUZS: number) {
  const due = type === "fixed" ? null : rulePrice(type, value, costUZS);
  return due !== null && Math.abs(due - sale) >= 1;
}

export type StockState = "out" | "low" | "ok";
export const stockState = (qty: number, min: number): StockState => (qty <= 0 ? "out" : min > 0 && qty <= min ? "low" : "ok");
