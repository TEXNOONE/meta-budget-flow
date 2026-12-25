export type InvStatus = "counting" | "review" | "posted" | "cancelled";
export const INV_LABEL: Record<string, string> = { counting: "Sanalmoqda", review: "Tekshiruvda", posted: "Tasdiqlangan", cancelled: "Bekor qilingan" };

export type InvProduct = { id: string; name: string; unit: string; sku: string | null; barcode: string | null; brand: string | null; group_name: string | null };
export type InvItem = { product_id: string; system_qty: number; counted_qty: number; cost: number | null };
export type InvRow = InvProduct & { system: number; counted: number | null; diff: number; cost: number };

/** Lines of a count: everything in stock at this place (within the group) plus whatever was counted. A closed document shows only its own lines. */
export function countRows(products: InvProduct[], stock: Map<string, number>, items: InvItem[], opt: { group: string | null; open: boolean; cost: Map<string, number> }): InvRow[] {
  const by = new Map(items.map((i) => [i.product_id, i]));
  return products.filter((p) => by.has(p.id) || (opt.open && !!stock.get(p.id) && (!opt.group || p.group_name === opt.group))).map((p) => {
    const i = by.get(p.id), system = i ? i.system_qty : (stock.get(p.id) ?? 0), counted = i ? i.counted_qty : null;
    return { ...p, system, counted, diff: counted === null ? 0 : Math.round((counted - system) * 1000) / 1000, cost: i?.cost ?? opt.cost.get(p.id) ?? 0 };
  });
}

/** Shortage and surplus. `rest` = uncounted lines, counted as missing when `zeroRest`. */
export function countSummary(rows: Pick<InvRow, "system" | "counted" | "diff" | "cost">[], zeroRest = false) {
  const s = { total: rows.length, counted: 0, rest: 0, short: 0, shortSum: 0, over: 0, overSum: 0 };
  for (const r of rows) {
    if (r.counted === null) s.rest++; else s.counted++;
    const d = r.counted === null ? (zeroRest ? -r.system : 0) : r.diff;
    if (d < 0) { s.short++; s.shortSum -= d * r.cost; } else if (d > 0) { s.over++; s.overSum += d * r.cost; }
  }
  return s;
}

/** Product for a scanned code: barcode first, then article. */
export function byCode<T extends { barcode: string | null; sku: string | null }>(products: T[], code: string): T | undefined {
  const c = code.trim().toLowerCase();
  if (!c) return undefined;
  // Some scanners report a 12-digit UPC with the leading zero of EAN-13.
  return products.find((p) => p.barcode === c || p.barcode === c.replace(/^0(?=\d{12}$)/, "")) ?? products.find((p) => p.sku?.toLowerCase() === c);
}
