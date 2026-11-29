import { z } from "zod";

export const receiptSchema = z.object({
  shift_id: z.string().uuid(),
  actual_cash: z.number().finite().nonnegative(),
  actual_card: z.number().finite().nonnegative(),
});
export const settlementSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(receiptSchema).min(1).refine(
    (items) => new Set(items.map((item) => item.shift_id)).size === items.length,
    "Smena takrorlangan",
  ),
});

export function receiptDifference(expectedCash: number, expectedCard: number, actualCash: number, actualCard: number) {
  return actualCash + actualCard - expectedCash - expectedCard;
}

export function receiptAmount(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const tashkentDate = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());