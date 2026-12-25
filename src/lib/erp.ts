export type Role = "owner" | "seo" | "warehouse" | "cashier" | "branch_manager" | "accountant";
export type StaffRole = Exclude<Role, "owner">;

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Tashkilot egasi",
  seo: "SEO (butun tizim)",
  warehouse: "Omborchi",
  cashier: "Kassir",
  branch_manager: "Filial menejeri",
  accountant: "Hisobchi",
};
export const STAFF_ROLES: StaffRole[] = ["seo", "warehouse", "cashier", "branch_manager", "accountant"];

/** Only the owner and SEO may see suppliers and product cost prices. */
export const canSeeCost = (r: Role | null | undefined) => r === "owner" || r === "seo";
/** Only the owner may edit or delete records. */
export const canEdit = (r: Role | null | undefined) => r === "owner";

/** Money moved between own accounts or exchanged: neither income nor expense. */
export const TRANSFER = "ko'chirish";
/** Categories that are not operating expenses in the profit report (counted elsewhere). */
export const NON_EXPENSE = ["xarid", "investitsiya", "ish haqi", "qarz", TRANSFER];

export const toUZS = (amount: number, currency: string, rate: number) => (currency === "USD" ? amount * rate : amount);
export const toUSD = (amount: number, currency: string, rate: number) => (currency === "USD" ? amount : amount / rate);

export const payroll = (dailyRate: number, days: number, bonus: number, deduction: number) => dailyRate * days + bonus - deduction;

/** Month net profit = sales − cost of goods sold − operating expenses − payroll − stock lost at counts + stock found (same currency). */
export function netProfit(p: { revenue: number; cogs: number; expenses: number; payroll: number; shortage?: number; surplus?: number }) {
  return p.revenue - p.cogs - p.expenses - p.payroll - (p.shortage ?? 0) + (p.surplus ?? 0);
}

type CountLine = { system_qty: number | string; counted_qty: number | string; inventory_item_costs: { cost_uzs: number | string } | null };
/** Shortage and surplus of confirmed stock counts, at the cost saved when they were confirmed. */
export function countResult(docs: { inventory_items: CountLine[] }[]) {
  const r = { shortage: 0, surplus: 0 };
  for (const d of docs) for (const i of d.inventory_items) {
    const v = (Number(i.counted_qty) - Number(i.system_qty)) * Number(i.inventory_item_costs?.cost_uzs ?? 0);
    if (v < 0) r.shortage -= v; else r.surplus += v;
  }
  return r;
}

/**
 * Company result vs. invested capital.
 * remaining = invested − spent on equipment; value = remaining + net profit; profit = value − invested.
 * Example: 20 000 invested, 1 000 spent, 1 500 net profit → value 20 500, company profit 500.
 */
export function companyResult(p: { invested: number; spent: number; netProfit: number }) {
  const remaining = p.invested - p.spent;
  const value = remaining + p.netProfit;
  return { remaining, value, profit: value - p.invested };
}

type Doc = { kind: string; currency: string; amount: number | string; receipt_id?: string | null };
/** Ledger balance includes central receipts but never adds sales on top. */
export function ledgerBalance(docs: Doc[]) {
  let uzs = 0, usd = 0;
  for (const d of docs) {
    const v = Number(d.amount) * (d.kind === "in" ? 1 : -1);
    if (d.currency === "USD") usd += v; else uzs += v;
  }
  return { uzs, usd };
}

/** Money in a till whose shift is still open: its sales are totalled into the shift only at closing, so they are added up here. */
export function openTill(
  s: { id: string; branch_id: string; opened_at: string; opening_cash: number | string },
  sales: { shift_id: string | null; total_uzs: number | string }[],
  docs: { branch_id: string | null; kind: string; currency: string; payment: string; amount: number | string; created_at: string }[],
) {
  const sold = sales.filter((x) => x.shift_id === s.id).reduce((a, x) => a + Number(x.total_uzs), 0);
  const out = docs.filter((d) => d.branch_id === s.branch_id && d.currency === "UZS" && d.payment === "cash" && new Date(d.created_at) >= new Date(s.opened_at))
    .reduce((a, d) => a + (d.kind === "out" ? 1 : -1) * Number(d.amount), 0);
  return Number(s.opening_cash) + sold - out;
}

/** Company funds: internal branch receipts must not count already-booked sales twice. */
export function cashBalance(salesUZS: number, docs: Doc[]) {
  const balance = ledgerBalance(docs.filter((d) => !d.receipt_id));
  return { uzs: balance.uzs + salesUZS, usd: balance.usd };
}

/** Current month in Tashkent (UTC+5, no daylight saving). */
export const thisMonth = (now = new Date()) => new Date(now.getTime() + 5 * 3600e3).toISOString().slice(0, 7);
/** start/end: moments of the Tashkent month (for timestamps); startDate/endDate: calendar days (for date columns). */
export function monthRange(m: string) {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(y, mo - 1, 1));
  const end = new Date(Date.UTC(y, mo, 1));
  const at = (d: Date) => new Date(d.getTime() - 5 * 3600e3).toISOString();
  return { start: at(start), end: at(end), startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}

/** Payroll balance: accrued (salary + bonus/KPI − deduction) minus cash paid out. >0 company owes the employee, <0 employee owes. */
export const payrollBalance = (accrued: number, paid: number) => accrued - paid;

export type MarkupType = "percent" | "amount";
/** Sale price from cost + markup: amount adds so'm (5000 + 500 = 5500), percent adds a share (5000 + 12% = 5600). Rounded to whole so'm. */
export function salePrice(costUZS: number, type: MarkupType, value: number) {
  return Math.round(type === "amount" ? costUZS + value : costUZS * (1 + value / 100));
}

/** Valid EAN-13: 12 digits plus a check digit. */
export function isEan13(code: string) {
  if (!/^\d{13}$/.test(code)) return false;
  const s = [...code.slice(0, 12)].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return (10 - (s % 10)) % 10 === Number(code[12]);
}

/**
 * Deposit worth in USD = warehouse stock cost + branch stock cost + cash (deposit + open branch tills)
 * − what we owe suppliers (+ what suppliers owe us). Net profit = worth − invested capital.
 */
export function depositWorth(p: { warehouseUSD: number; branchesUSD: number; cashUSD: number; supplierBalanceUSD: number; invested: number }) {
  const worth = p.warehouseUSD + p.branchesUSD + p.cashUSD - p.supplierBalanceUSD;
  return { worth, net: worth - p.invested };
}

/** ABC: sorted by value desc; A = first 80% of cumulative value, B = up to 95%, C = rest. */
export function abcClasses<T extends { value: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const total = sorted.reduce((a, x) => a + x.value, 0);
  let cum = 0;
  return sorted.map((x) => {
    const before = total ? cum / total : 0;
    cum += x.value;
    const cls: "A" | "B" | "C" = before < 0.8 ? "A" : before < 0.95 ? "B" : "C";
    return { ...x, cls };
  });
}
