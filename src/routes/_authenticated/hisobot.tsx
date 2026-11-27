import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell, Stat } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Panel, useRate } from "@/components/erp";
import { fmtUSD, fmtUZS } from "@/lib/brand";
import { NON_EXPENSE, companyResult, netProfit, payroll, thisMonth, toUSD, toUZS } from "@/lib/erp";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/hisobot")({
  head: () => ({ meta: [{ title: "Oylik hisobot — MTG" }, { name: "description", content: "Oylik sof foyda va korxonaning umumiy foydasi." }] }),
  component: Page,
});

function Page() {
  const rate = useRate().data ?? 12800;
  const [month, setMonth] = useState(thisMonth());
  const data = useQuery({
    queryKey: ["report-all"],
    queryFn: async () => {
      const [s, c, d, t, i] = await Promise.all([
        supabase.from("sales").select("id, total_uzs, created_at"),
        supabase.from("sale_costs").select("sale_id, cogs_uzs"),
        supabase.from("cash_docs").select("kind, category, currency, amount, date"),
        supabase.from("timesheets").select("month, days_worked, bonus, deduction, employees(daily_rate, currency)"),
        supabase.from("investments").select("kind, amount_usd"),
      ]);
      return { sales: s.data ?? [], costs: c.data ?? [], docs: d.data ?? [], ts: t.data ?? [], inv: i.data ?? [] };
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
  const row = (l: string, v: number, minus?: boolean) => <div className="flex justify-between border-b py-2 text-sm"><span>{l}</span><span className="font-semibold">{minus && v > 0 ? "−" : ""}{fmtUZS(v)}</span></div>;
  return (
    <AppShell title="Oylik hisobot" roles={["owner", "seo"]} actions={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />}>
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
            <Stat label="Jihozga sarflangan" value={fmtUSD(spent)} hint={`Qoldi: ${fmtUSD(co.remaining)}`} />
            <Stat label="Jami sof foyda" value={fmtUSD(all.net / rate)} hint="Barcha oylar bo'yicha" />
            <Stat label="Korxona qiymati" value={fmtUSD(co.value)} hint="Qolgan investitsiya + jami sof foyda" />
          </div>
          <div className={`mt-4 rounded-2xl p-5 ${co.profit >= 0 ? "bg-ink text-ink-foreground" : "border border-destructive bg-card"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Korxonaning haqiqiy foydasi</p>
            <p className={`mt-1 font-display text-3xl font-bold ${co.profit < 0 ? "text-destructive" : ""}`}>{fmtUSD(co.profit)}</p>
            <p className="mt-1 text-xs opacity-70">{co.profit >= 0 ? "Investitsiya to'liq qoplandi, ustiga foyda." : "Investitsiya hali qoplanmagan — bu summa qoplanishi kerak."}</p>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
