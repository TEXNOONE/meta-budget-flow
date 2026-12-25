import { TRANSFER } from "@/lib/erp";

export type Account = "cash" | "card" | "usd";
export const ACCOUNT_LABEL: Record<Account, string> = { cash: "Naqd so'm", card: "Karta so'm", usd: "Dollar" };
export const ACCOUNTS = (Object.keys(ACCOUNT_LABEL) as Account[]).map((value) => ({ value, label: ACCOUNT_LABEL[value] }));
export const accountOf = (d: { currency: string; payment: string }): Account => (d.currency === "USD" ? "usd" : d.payment === "card" ? "card" : "cash");
export const accountFields = (a: Account) => ({ currency: a === "usd" ? "USD" : "UZS", payment: a === "card" ? "card" : "cash" });

export const CATEGORIES = {
  in: ["savdo tushumi", "marketplace tushumi", "mijozdan tushum", "qarz", "xarid", "boshqa"],
  out: ["xarajat", "ijara", "kommunal", "transport", "reklama", "ish haqi", "xarid", "soliq", "qarz", "investitsiya", "boshqa"],
} as const;
export const catLabel = (c: string, kind: string) =>
  c === "xarid" ? (kind === "in" ? "ta'minotchidan qaytim" : "ta'minotchiga to'lov") : c === "investitsiya" ? (kind === "in" ? "sarmoya kiritildi" : "jihozga sarf") : c === "qarz" ? (kind === "in" ? "qarz (oldik / qaytdi)" : "qarz (berdik / qaytardik)") : c;

export type CashDoc = { kind: string; category: string; currency: string; payment: string; amount: number; date: string; receipt_id: string | null };

/** Income and expense per currency. Transfers between own accounts are left out. */
export function totals(docs: CashDoc[]) {
  const t = { in: { UZS: 0, USD: 0 }, out: { UZS: 0, USD: 0 } };
  for (const d of docs) if (d.category !== TRANSFER) t[d.kind === "in" ? "in" : "out"][d.currency === "USD" ? "USD" : "UZS"] += d.amount;
  return t;
}

export type Flow = { months: string[]; opening: number[]; closing: number[]; in: { cat: string; v: number[] }[]; out: { cat: string; v: number[] }[]; move: number[] };
/** Cash flow by category and month: opening + in − out ± transfers = closing. `mode` ALL converts dollars at `rate`. */
export function cashFlow(docs: CashDoc[], months: string[], mode: "UZS" | "USD" | "ALL", rate: number): Flow {
  const zero = () => months.map(() => 0), first = months[0] ?? "";
  const f: Flow = { months, opening: zero(), closing: zero(), in: [], out: [], move: zero() };
  const cats = { in: new Map<string, number[]>(), out: new Map<string, number[]>() };
  let start = 0;
  for (const d of docs) {
    if (mode !== "ALL" && d.currency !== mode) continue;
    const v = d.amount * (mode === "ALL" && d.currency === "USD" ? rate : 1), m = d.date.slice(0, 7), side = d.kind === "in" ? "in" : "out", i = months.indexOf(m);
    if (m < first) { start += side === "in" ? v : -v; continue; }
    if (i < 0) continue;
    if (d.category === TRANSFER) { f.move[i]! += side === "in" ? v : -v; continue; }
    const row = cats[side].get(d.category) ?? zero(); row[i]! += v; cats[side].set(d.category, row);
  }
  const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
  for (const side of ["in", "out"] as const) f[side] = [...cats[side]].map(([cat, v]) => ({ cat, v })).sort((a, b) => total(b.v) - total(a.v));
  let bal = start;
  months.forEach((_, i) => { f.opening[i] = bal; bal += f.in.reduce((a, r) => a + r.v[i]!, 0) - f.out.reduce((a, r) => a + r.v[i]!, 0) + f.move[i]!; f.closing[i] = bal; });
  return f;
}

export const addMonths = (m: string, n: number) => { const [y = 2026, mo = 1] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
export type Period = "all" | "today" | "month" | "prev" | "custom";
export function periodRange(p: Period, today: string): { from: string; to: string } {
  if (p === "today") return { from: today, to: today };
  if (p !== "month" && p !== "prev") return { from: "", to: "" };
  const m = addMonths(today.slice(0, 7), p === "prev" ? -1 : 0);
  return { from: `${m}-01`, to: new Date(new Date(`${addMonths(m, 1)}-01T00:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10) };
}

/** Table for Excel: semicolons and a BOM so it opens in columns with Uzbek letters; text cannot turn into a formula. */
export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => { if (typeof v === "number") return String(v).replace(".", ","); const s = v ?? ""; return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}`;
}
