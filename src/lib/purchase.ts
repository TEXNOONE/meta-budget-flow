export type PurchaseStatus = "draft" | "posted" | "cancelled";
export const STATUS_LABEL: Record<string, string> = { draft: "Buyurtma", posted: "Qabul qilingan", cancelled: "Bekor qilingan" };

/** Today in Tashkent. The UTC date is still yesterday until 05:00 local time. */
export const tashkentToday = (now = new Date()) => new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

export type PayState = "none" | "part" | "full";
export const PAY_LABEL: Record<PayState, string> = { none: "To'lanmagan", part: "Qisman to'langan", full: "To'langan" };
/** Payment state of a received purchase from its total and remaining debt. */
export function payState(total: number, debt: number): PayState {
  if (debt <= 0.005) return "full";
  return debt >= total - 0.005 ? "none" : "part";
}

export type DocLine = { product_id: string; qty: string; price: string };
export const docTotal = (lines: DocLine[]) => lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);

/** First problem in the purchase form, or null. Every line needs a quantity and an explicit price (0 = free goods). */
export function docProblem(f: { supplier: string; rate: number; lines: DocLine[] }, name: (id: string) => string): string | null {
  if (!f.supplier) return "Ta'minotchini tanlang";
  if (!(f.rate > 0)) return "Kurs noldan katta bo'lsin";
  if (!f.lines.length) return "Kamida bitta tovar qo'shing";
  for (const l of f.lines) {
    if (!(Number(l.qty) > 0)) return `"${name(l.product_id)}" sonini kiriting`;
    if (l.price.trim() === "" || !(Number(l.price) >= 0)) return `"${name(l.product_id)}" narxini kiriting`;
  }
  return null;
}

type HistoryDoc = { status: string; supplier_id: string | null; currency: string; purchase_items: { product_id: string; price: number }[] };
/** Products bought or ordered from this supplier before. */
export function supplierProducts(history: HistoryDoc[], supplier: string): Set<string> {
  return new Set(supplier ? history.filter((p) => p.supplier_id === supplier && p.status !== "cancelled").flatMap((p) => p.purchase_items.map((i) => i.product_id)) : []);
}
/** Last received price in this currency, from this supplier if there is one, else from anyone. History is newest first. */
export function lastPrice(history: HistoryDoc[], product: string, currency: string, supplier: string): number | null {
  const docs = history.filter((p) => p.status === "posted" && p.currency === currency && p.purchase_items.some((i) => i.product_id === product));
  const hit = (docs.find((p) => p.supplier_id === supplier) ?? docs[0])?.purchase_items.find((i) => i.product_id === product);
  return hit ? Number(hit.price) : null;
}

type CatalogItem = { id: string; name: string; sku: string | null; barcode: string | null; brand: string | null };
/** Products to offer: the supplier's own (`onlyMine`) or all. A search always covers all, with the supplier's own first. */
export function catalog<T extends CatalogItem>(products: T[], mine: Set<string>, q: string, onlyMine: boolean): T[] {
  const s = q.trim().toLowerCase();
  if (!s) return onlyMine ? products.filter((p) => mine.has(p.id)) : products;
  const hits = products.filter((p) => [p.name, p.sku, p.barcode, p.brand].some((v) => v?.toLowerCase().includes(s)));
  return [...hits.filter((p) => mine.has(p.id)), ...hits.filter((p) => !mine.has(p.id))];
}
