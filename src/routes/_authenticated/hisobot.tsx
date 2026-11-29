import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell, Stat } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Panel, Table, useProducts, useRate } from "@/components/erp";
import { fmtNum, fmtUSD, fmtUZS } from "@/lib/brand";
import { NON_EXPENSE, companyResult, netProfit, payroll, thisMonth, toUSD, toUZS } from "@/lib/erp";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/hisobot")({
  head: () => ({ meta: [{ title: "Oylik hisobot — MTG" }, { name: "description", content: "Oylik sof foyda, investitsiya va depozit natijasi." }, { property: "og:title", content: "Oylik hisobot — MTG" }, { property: "og:description", content: "Savdo foydasi, sarflar va investitsiyaga nisbatan korxona natijasi." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const rate = useRate().data ?? 12800;
  const [month, setMonth] = useState(thisMonth());
  const products = useProducts();
  const data = useQuery({
    queryKey: ["report-all"],
    queryFn: async () => {
      const [s, c, d, t, i, si, b, pu, pr] = await Promise.all([
        supabase.from("sales").select("id, total_uzs, created_at, branch_id, payment"),
        supabase.from("sale_costs").select("sale_id, cogs_uzs"),
        supabase.from("cash_docs").select("kind, category, currency, amount, date, receipt_id"),
        supabase.from("timesheets").select("month, days_worked, bonus, deduction, employees(daily_rate, currency)"),
        supabase.from("investments").select("kind, amount_usd"),
        supabase.from("sale_items").select("sale_id, product_id, qty, price_uzs"),
        supabase.from("branches").select("id, name"),
        supabase.from("purchases").select("currency, total, status, date"),
        supabase.from("product_costs").select("product_id, cost_usd"),
      ]);
      return { sales: s.data ?? [], costs: c.data ?? [], docs: d.data ?? [], ts: t.data ?? [], inv: i.data ?? [], items: si.data ?? [], branches: b.data ?? [], purchases: pu.data ?? [], pcost: pr.data ?? [] };
    },
  });
  const D = data.data;
  const calc = (m: string | null) => {
    if (!D) return { revenue: 0, cogs: 0, expenses: 0, pay: 0, net: 0 };
    const sales = D.sales.filter((x) => !m || x.created_at.slice(0, 7) === m);
    const ids = new Set(sales.map((x) => x.id));
    const revenue = sales.reduce((a, x) => a + Number(x.total_uzs), 0);
    const cogs = D.costs.filter((x) => ids.has(x.sale_id)).reduce((a, x) => a + Number(x.cogs_uzs), 0);
    const expenses = D.docs.filter((x) => x.kind === "out" && !NON_EXPENSE.includes(x.category) && (!m || x.date.slice(0, 7) === m)).reduce((a, x) => a + toUZS(Number(x.amount), x.currency, rate), 0);
    const pay = D.ts.filter((x) => !m || x.month === m).reduce((a, x) => a + toUZS(payroll(Number(x.employees?.daily_rate ?? 0), Number(x.days_worked), Number(x.bonus), Number(x.deduction)), x.employees?.currency ?? "UZS", rate), 0);
    return { revenue, cogs, expenses, pay, net: netProfit({ revenue, cogs, expenses, payroll: pay }) };
  };
  const mo = calc(month);
  const all = calc(null);
  const invested = (D?.inv ?? []).filter((x) => x.kind === "in").reduce((a, x) => a + Number(x.amount_usd), 0);
  const spent = (D?.docs ?? []).filter((x) => x.kind === "out" && x.category === "investitsiya").reduce((a, x) => a + toUSD(Number(x.amount), x.currency, rate), 0);
  const co = companyResult({ invested, spent, netProfit: all.net / rate });
  // Detailed month breakdowns
  const mSales = (D?.sales ?? []).filter((x) => x.created_at.slice(0, 7) === month);
  const mIds = new Set(mSales.map((x) => x.id));
  const cogsBySale = new Map((D?.costs ?? []).map((x) => [x.sale_id, Number(x.cogs_uzs)]));
  const bName = new Map((D?.branches ?? []).map((x) => [x.id, x.name]));
  const byBranch = new Map<string, { rev: number; n: number; cash: number; card: number; cogs: number }>();
  for (const x of mSales) {
    const v = byBranch.get(x.branch_id) ?? { rev: 0, n: 0, cash: 0, card: 0, cogs: 0 };
    const t = Number(x.total_uzs); v.rev += t; v.n++; v[x.payment === "card" ? "card" : "cash"] += t; v.cogs += cogsBySale.get(x.id) ?? 0;
    byBranch.set(x.branch_id, v);
  }
  const pc = new Map((D?.pcost ?? []).map((x) => [x.product_id, Number(x.cost_usd)]));
  const pName = new Map((products.data ?? []).map((x) => [x.id, x.name]));
  const byProd = new Map<string, { qty: number; rev: number; cost: number }>();
  for (const it of (D?.items ?? []).filter((x) => mIds.has(x.sale_id))) {
    const v = byProd.get(it.product_id) ?? { qty: 0, rev: 0, cost: 0 };
    v.qty += Number(it.qty); v.rev += Number(it.qty) * Number(it.price_uzs); v.cost += Number(it.qty) * (pc.get(it.product_id) ?? 0) * rate;
    byProd.set(it.product_id, v);
  }
  const top = [...byProd].sort((a, b) => b[1].rev - a[1].rev).slice(0, 10);
  const mDocs = (D?.docs ?? []).filter((x) => x.date.slice(0, 7) === month && !x.receipt_id);
  const byCat = new Map<string, number>();
  for (const x of mDocs.filter((x) => x.kind === "out")) byCat.set(x.category, (byCat.get(x.category) ?? 0) + toUZS(Number(x.amount), x.currency, rate));
  const cashIn = mDocs.filter((x) => x.kind === "in").reduce((a, x) => a + toUZS(Number(x.amount), x.currency, rate), 0);
  const cashOut = [...byCat.values()].reduce((a, x) => a + x, 0);
  const mPurch = (D?.purchases ?? []).filter((x) => x.status === "posted" && x.date.slice(0, 7) === month);
  const purchUZS = mPurch.reduce((a, x) => a + toUZS(Number(x.total), x.currency, rate), 0);
  const checks = mSales.length;
  const margin = mo.revenue > 0 ? ((mo.revenue - mo.cogs) / mo.revenue) * 100 : 0;

  const row = (l: string, v: number, minus?: boolean) => <div className="flex justify-between border-b py-2 text-sm"><span>{l}</span><span className="font-semibold">{minus && v > 0 ? "−" : ""}{fmtUZS(v)}</span></div>;
  return (
    <AppShell title="Oylik hisobot" roles={["owner", "seo"]} actions={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />}>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sotuv tushumi" value={fmtUZS(mo.revenue)} hint={`${checks} ta chek`} />
        <Stat label="O'rtacha chek" value={fmtUZS(checks ? mo.revenue / checks : 0)} />
        <Stat label="Yalpi foyda" value={fmtUZS(mo.revenue - mo.cogs)} hint={`Marja ${margin.toFixed(1)}%`} />
        <Stat label="Xaridlar" value={fmtUZS(purchUZS)} hint={`${mPurch.length} ta hujjat`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={`Sof foyda — ${month}`}>
          {row("Sotuv tushumi", mo.revenue)}
          {row("Sotilgan tovar tannarxi", mo.cogs, true)}
          {row("Xarajatlar (ijara, kommunal va b.)", mo.expenses, true)}
          {row("Ish haqi (tabel)", mo.pay, true)}
          <div className="mt-3 flex justify-between font-display text-2xl font-bold"><span>Sof foyda</span><span className={mo.net < 0 ? "text-destructive" : ""}>{fmtUZS(mo.net)}</span></div>
          <p className="text-right text-sm text-muted-foreground">{fmtUSD(mo.net / rate)} (kurs {fmtUZS(rate)})</p>
        </Panel>
        <Panel title="Korxonaning umumiy holati">
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat label="Kiritilgan investitsiya" value={fmtUSD(invested)} />
            <Stat label="Jihozga sarflangan" value={fmtUSD(spent)} hint={`Kapital qoldig'i: ${fmtUSD(co.remaining)}`} />
            <Stat label="Jami sof foyda" value={fmtUSD(all.net / rate)} hint="Barcha oylar bo'yicha" />
            <Stat label="Depozit natijasi" value={fmtUSD(co.value)} hint="Kapital qoldig'i + jami savdo foydasi" />
          </div>
          <div className={`mt-4 rounded-2xl p-5 ${co.profit >= 0 ? "bg-ink text-ink-foreground" : "border border-destructive bg-card"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Korxonaning haqiqiy foydasi</p>
            <p className={`mt-1 font-display text-3xl font-bold ${co.profit < 0 ? "text-destructive" : ""}`}>{fmtUSD(co.profit)}</p>
            <p className="mt-1 text-xs opacity-70">{co.profit >= 0 ? "Investitsiya to'liq qoplandi, ustiga foyda." : "Investitsiya hali qoplanmagan — bu summa qoplanishi kerak."}</p>
          </div>
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Filiallar bo'yicha savdo">
          <Table head={["Filial", "Tushum", "Naqd / karta", "Yalpi foyda"]} empty={byBranch.size === 0}>
            {[...byBranch].map(([id, v]) => (
              <tr key={id} className="border-t">
                <td className="p-3 font-semibold">{bName.get(id) ?? "—"}<p className="text-xs font-normal text-muted-foreground">{v.n} ta chek</p></td>
                <td className="p-3">{fmtUZS(v.rev)}</td>
                <td className="p-3 text-xs">{fmtUZS(v.cash)}<br />{fmtUZS(v.card)}</td>
                <td className="p-3">{fmtUZS(v.rev - v.cogs)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Eng ko'p sotilgan 10 tovar">
          <Table head={["Tovar", "Soni", "Tushum", "Foyda"]} empty={top.length === 0}>
            {top.map(([id, v]) => (
              <tr key={id} className="border-t">
                <td className="p-3 font-semibold">{pName.get(id) ?? "—"}</td>
                <td className="p-3">{fmtNum(v.qty)}</td>
                <td className="p-3">{fmtUZS(v.rev)}</td>
                <td className="p-3">{fmtUZS(v.rev - v.cost)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Chiqimlar toifalar bo'yicha">
          {byCat.size === 0 && <p className="text-sm text-muted-foreground">Bu oyda chiqim yo'q.</p>}
          {[...byCat].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
            <div key={k} className="border-b py-2 text-sm">
              <div className="flex justify-between"><span className="capitalize">{k}</span><span className="font-semibold">{fmtUZS(v)}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${cashOut ? (v / cashOut) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </Panel>
        <Panel title="Pul oqimi (hujjatlar)">
          {row("Kirim hujjatlari", cashIn)}
          {row("Chiqim hujjatlari", cashOut, true)}
          {row("Naqd savdo", mSales.filter((x) => x.payment !== "card").reduce((a, x) => a + Number(x.total_uzs), 0))}
          {row("Karta orqali savdo", mSales.filter((x) => x.payment === "card").reduce((a, x) => a + Number(x.total_uzs), 0))}
          <div className="mt-3 flex justify-between font-display text-xl font-bold"><span>Oy bo'yicha sof oqim</span><span>{fmtUZS(cashIn - cashOut + mSales.reduce((a, x) => a + Number(x.total_uzs), 0))}</span></div>
        </Panel>
      </div>
    </AppShell>
  );
}
