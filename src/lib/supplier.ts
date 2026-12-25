import { fmtMoney } from "@/lib/brand";

/** One balance-changing operation; delta > 0 raises what we owe. */
export type Op = { date: string; kind: string; number: number | null; purchase_id: string | null; currency: string; delta: number; note: string | null };
export type Statement = { currency: string; opening: number; plus: number; minus: number; closing: number; rows: (Op & { balance: number })[] };

/** Reconciliation per currency for a period (empty bound = open). Operations must be in date order. */
export function statement(ops: Op[], from: string, to: string): Statement[] {
  return ["USD", "UZS"].map((currency) => {
    const s: Statement = { currency, opening: 0, plus: 0, minus: 0, closing: 0, rows: [] };
    let bal = 0;
    for (const o of ops) {
      if (o.currency !== currency || (to && o.date > to)) continue;
      const delta = Number(o.delta);
      bal += delta;
      if (from && o.date < from) { s.opening = bal; continue; }
      if (delta > 0) s.plus += delta; else s.minus -= delta;
      s.rows.push({ ...o, delta, balance: bal });
    }
    s.closing = bal;
    return s;
  }).filter((s) => s.rows.length > 0 || Math.abs(s.closing) > 0.005);
}

const OPS: Record<string, string> = { purchase: "Xarid", payment: "To'lov", refund: "Qaytgan pul", credit: "Bekor qilingan xarid puli" };
export const opName = (o: { kind: string; number: number | null }) => `${OPS[o.kind] ?? o.kind}${o.number ? ` №${o.number}` : ""}`;
export const balanceText = (n: number, c: string) => (n > 0.005 ? `Qarzimiz ${fmtMoney(n, c)}` : n < -0.005 ? `Haqdormiz ${fmtMoney(-n, c)}` : "Hisob yopiq");

export const digits = (s: string) => s.replace(/\D/g, "");
/** Existing supplier that looks like the one being saved: same name (ignoring case/spaces), INN or phone. */
export function duplicateOf<T extends { id: string; name: string; phone: string | null; inn: string | null }>(f: { id: string; name: string; phone: string; inn: string }, all: T[]): T | undefined {
  const n = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const ph = digits(f.phone).slice(-9);
  return all.find((x) => x.id !== f.id && (n(x.name) === n(f.name) || (!!f.inn.trim() && x.inn === f.inn.trim()) || (ph.length === 9 && digits(x.phone ?? "").slice(-9) === ph)));
}
