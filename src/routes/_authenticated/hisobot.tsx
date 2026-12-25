import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AppShell, Stat } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { LoadError, Panel, Table, allRows, errMsg, rowsOf, useProducts, useRate } from "@/components/erp";
import { fmtNum, fmtUSD, fmtUZS } from "@/lib/brand";
import { openTill, NON_EXPENSE, TRANSFER, companyResult, countResult, netProfit, payroll, thisMonth, toUSD, toUZS } from "@/lib/erp";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { depositQuery } from "@/lib/deposit";
import { abcClasses, depositWorth } from "@/lib/erp";

export const Route = createFileRoute("/_authenticated/hisobot")({
  head: () => ({ meta: [{ title: "Oylik hisobot — MTG" }, { name: "description", content: "Oylik sof foyda, investitsiya va depozit natijasi." }, { property: "og:title", content: "Oylik hisobot — MTG" }, { property: "og:description", content: "Savdo foydasi, sarflar va investitsiyaga nisbatan korxona natijasi." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  const rate = useRate().data ?? 12800;
  const [month, setMonth] = useState(thisMonth());
  const qc = useQueryClient();
  const [newRate, setNewRate] = useState("");
  const setRate = useMutation({
    mutationFn: async () => { const r = Number(newRate); if (!(r > 0)) throw new Error("Kursni kiriting"); if ((r > rate * 1.2 || r < rate * 0.8) && !confirm(`Hozirgi kurs ${fmtUZS(rate)}, siz ${fmtUZS(r)} kiritdingiz. To'g'rimi?`)) return false; const { error } = await supabase.from("exchange_rates").insert({ rate: r }); if (error) throw error; return true; },
    onSuccess: (saved) => { if (!saved) return; setNewRate(""); qc.invalidateQueries({ queryKey: ["rate"] }); toast.success("Kurs yangilandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const products = useProducts();
  const data = useQuery({
    queryKey: ["report-all"],
    queryFn: async () => {
      const [s, c, d, t, i, si, b, pu, pr, st, sh, sb, cn] = await Promise.all([
        allRows((a, b) => supabase.from("sales").select("id, total_uzs, created_at, branch_id, payment, shift_id").order("id").range(a, b)),
        allRows((a, b) => supabase.from("sale_costs").select("sale_id, cogs_uzs").order("sale_id").range(a, b)),
        allRows((a, b) => supabase.from("cash_docs").select("kind, category, currency, amount, date, receipt_id, branch_id, payment, created_at").neq("category", TRANSFER).order("number").range(a, b)),
        allRows((a, b) => supabase.from("timesheets").select("month, daily_rate, days_worked, bonus, deduction, employees(daily_rate, currency)").order("id").range(a, b)),
        allRows((a, b) => supabase.from("investments").select("kind, amount_usd").order("id").range(a, b)),
        allRows((a, b) => supabase.from("sale_items").select("sale_id, product_id, qty, price_uzs").order("id").range(a, b)),
        supabase.from("branches").select("id, name, is_central"),
        allRows((a, b) => supabase.from("purchases").select("currency, total, status, date").order("id").range(a, b)),
        allRows((a, b) => supabase.from("product_costs").select("product_id, cost_usd").order("product_id").range(a, b)),
        allRows((a, b) => supabase.from("stock").select("branch_id, product_id, qty").order("branch_id").order("product_id").range(a, b)),
        allRows((a, b) => supabase.from("cash_shifts").select("id, branch_id, status, opened_at, opening_cash, cash_sales, card_sales, cash_out, closing_cash, branch_receipts!left(id)").order("id").range(a, b)),
        supabase.rpc("supplier_balances"),
        allRows((a, b) => supabase.from("inventories").select("date, inventory_items(system_qty, counted_qty, inventory_item_costs(cost_uzs))").eq("status", "posted").order("number").range(a, b)),
      ]);
      // Shifted to Tashkent time, so a sale after midnight falls into its own day and month.
      const sales = s.map((x) => ({ ...x, created_at: new Date(new Date(x.created_at).getTime() + 5 * 3600e3).toISOString() }));
      return { counts: cn, sales, costs: c, docs: d, ts: t, inv: i, items: si, branches: rowsOf(b), purchases: pu, pcost: pr, stock: st, shifts: sh, sbal: rowsOf(sb) };
    },
  });
  const D = data.data;
  const calc = (m: string | null) => {
    if (!D) return { revenue: 0, cogs: 0, expenses: 0, pay: 0, shortage: 0, surplus: 0, net: 0 };
    const sales = D.sales.filter((x) => !m || x.created_at.slice(0, 7) === m);
    const ids = new Set(sales.map((x) => x.id));
    const revenue = sales.reduce((a, x) => a + Number(x.total_uzs), 0);
    const cogs = D.costs.filter((x) => ids.has(x.sale_id)).reduce((a, x) => a + Number(x.cogs_uzs), 0);
    const expenses = D.docs.filter((x) => x.kind === "out" && !NON_EXPENSE.includes(x.category) && (!m || x.date.slice(0, 7) === m)).reduce((a, x) => a + toUZS(Number(x.amount), x.currency, rate), 0);
    const pay = D.ts.filter((x) => !m || x.month === m).reduce((a, x) => a + toUZS(payroll(Number(x.daily_rate ?? x.employees?.daily_rate ?? 0), Number(x.days_worked), Number(x.bonus), Number(x.deduction)), x.employees?.currency ?? "UZS", rate), 0);
    const cnt = countResult(D.counts.filter((x) => !m || x.date.slice(0, 7) === m));
    return { revenue, cogs, expenses, pay, ...cnt, net: netProfit({ revenue, cogs, expenses, payroll: pay, ...cnt }) };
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
    const t = Number(x.total_uzs); v.rev += t; if (t > 0) v.n++; v[x.payment === "card" ? "card" : "cash"] += t; v.cogs += cogsBySale.get(x.id) ?? 0;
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
  const checks = mSales.filter((x) => Number(x.total_uzs) > 0).length;
  const margin = mo.revenue > 0 ? ((mo.revenue - mo.cogs) / mo.revenue) * 100 : 0;

  const dep = useQuery(depositQuery).data;
  const central = (D?.branches ?? []).find((x) => x.is_central)?.id;
  const stockRows = (D?.stock ?? []).filter((x) => Number(x.qty) > 0).map((x) => ({ ...x, qty: Number(x.qty), value: Number(x.qty) * (pc.get(x.product_id) ?? 0) }));
  const whRows = stockRows.filter((x) => x.branch_id === central);
  const brRows = stockRows.filter((x) => x.branch_id !== central);
  const whUSD = whRows.reduce((a, x) => a + x.value, 0);
  const brUSD = brRows.reduce((a, x) => a + x.value, 0);
  const brStock = new Map<string, { qty: number; value: number }>();
  for (const x of brRows) { const v = brStock.get(x.branch_id) ?? { qty: 0, value: 0 }; v.qty += x.qty; v.value += x.value; brStock.set(x.branch_id, v); }
  const prodStock = new Map<string, { qty: number; value: number }>();
  for (const x of stockRows) { const v = prodStock.get(x.product_id) ?? { qty: 0, value: 0 }; v.qty += x.qty; v.value += x.value; prodStock.set(x.product_id, v); }
  const abc = abcClasses([...byProd].map(([id, v]) => ({ id, value: v.rev, qty: v.qty })));
  const abcSum = (c: string) => abc.filter((x) => x.cls === c);
  const till = (D?.shifts ?? []).filter((x) => !(x.branch_receipts as unknown[] | null)?.length).reduce((a, x) => a + (x.status === "open" ? openTill(x, D?.sales ?? [], D?.docs ?? []) : Number(x.closing_cash ?? 0) + Number(x.card_sales)), 0);
  const depUSD = dep ? Number(dep.usd) + Number(dep.uzs) / rate : 0;
  const cashUSD = depUSD + till / rate;
  const supBal = (D?.sbal ?? []).reduce((a, x) => a + toUSD(Number(x.balance), x.currency, rate), 0);
  const dw = depositWorth({ warehouseUSD: whUSD, branchesUSD: brUSD, cashUSD, supplierBalanceUSD: supBal, invested });
  const grossAllUSD = (all.revenue - all.cogs) / rate;
  const prevMonth = (() => { const [y = 2026, m = 1] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 7); })();
  const branchMonth = (m: string, id: string) => (D?.sales ?? []).filter((x) => x.branch_id === id && x.created_at.slice(0, 7) === m).reduce((a, x) => a + Number(x.total_uzs), 0);
  const months = [...Array(6)].map((_, k) => { const [y = 2026, m = 1] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 - (5 - k), 1)).toISOString().slice(0, 7); });
  const flow = months.map((m) => {
    const sal = (D?.sales ?? []).filter((x) => x.created_at.slice(0, 7) === m).reduce((a, x) => a + Number(x.total_uzs), 0);
    const docs = (D?.docs ?? []).filter((x) => x.date.slice(0, 7) === m && !x.receipt_id);
    const din = docs.filter((x) => x.kind === "in").reduce((a, x) => a + toUZS(Number(x.amount), x.currency, rate), 0);
    const dout = docs.filter((x) => x.kind === "out").reduce((a, x) => a + toUZS(Number(x.amount), x.currency, rate), 0);
    return { m, cin: sal + din, cout: dout, net: sal + din - dout };
  });
  const maxFlow = Math.max(1, ...flow.map((x) => Math.max(x.cin, x.cout)));
  const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : a ? 100 : 0);
  const trend = (a: number, b: number) => { const v = pct(a, b); return <span className={v > 0 ? "text-emerald-600" : v < 0 ? "text-destructive" : "text-muted-foreground"}>{v > 0 ? "▲" : v < 0 ? "▼" : "•"} {Math.abs(v).toFixed(1)}%</span>; };
  const usdRow = (l: string, v: number, minus?: boolean) => <div className="flex justify-between border-b py-2 text-sm"><span>{l}</span><span className="font-semibold">{minus ? "−" : ""}{fmtUSD(Math.abs(v))}</span></div>;

  const row = (l: string, v: number, minus?: boolean) => <div className="flex justify-between border-b py-2 text-sm"><span>{l}</span><span className="font-semibold">{minus && v > 0 ? "−" : ""}{fmtUZS(v)}</span></div>;
  return (
    <AppShell title="Oylik hisobot" roles={["owner", "seo"]} actions={<Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />}>
      <LoadError queries={[data, products]} />
      {data.isLoading && <p className="mb-4 text-sm text-muted-foreground">Hisobot yuklanmoqda…</p>}
      <Tabs defaultValue="fin">
      <TabsList className="mb-6 flex-wrap h-auto">
        <TabsTrigger value="fin">Moliyaviy hisobot</TabsTrigger>
        <TabsTrigger value="stock">Ombor va ABC</TabsTrigger>
        <TabsTrigger value="sales">Filiallar va pul oqimi</TabsTrigger>
        <TabsTrigger value="dep">Depozit ($)</TabsTrigger>
      </TabsList>
      <TabsContent value="fin">
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <Stat accent label="Umumiy kassa qoldig'i" value={fmtUZS(dep ? Number(dep.uzs) + Number(dep.usd) * rate : 0)} hint={dep ? `${fmtUZS(Number(dep.uzs))} + ${fmtUSD(Number(dep.usd))} · naqd ${fmtUZS(Number(dep.cash_uzs))} · karta ${fmtUZS(Number(dep.card_uzs))}` : undefined} />
          <Panel title={`Dollar kursi: 1 $ = ${fmtUZS(rate)}`}><div className="flex gap-2"><Input type="number" placeholder={String(rate)} value={newRate} onChange={(e) => setNewRate(e.target.value)} /><Button variant="ink" disabled={setRate.isPending} onClick={() => setRate.mutate()}>Saqlash</Button></div></Panel>
        </div>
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
          {row("Inventarizatsiya: kamomad", mo.shortage, true)}
          {mo.surplus > 0 && row("Inventarizatsiya: ortiqcha", mo.surplus)}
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
      </TabsContent>
      <TabsContent value="stock">
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Markaziy ombor tannarxi" value={fmtUSD(whUSD)} hint={`${fmtNum(whRows.reduce((a, x) => a + x.qty, 0))} dona`} />
          <Stat label="Filiallardagi tovar tannarxi" value={fmtUSD(brUSD)} hint={`${fmtNum(brRows.reduce((a, x) => a + x.qty, 0))} dona`} />
          <Stat label="Jami tovar tannarxi" value={fmtUSD(whUSD + brUSD)} />
          <Stat label="Tovar turlari" value={fmtNum(prodStock.size)} />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Tovarlar qoldig'i (tannarxda)">
            <Table head={["Tovar", "Soni", "Tannarx"]} empty={prodStock.size === 0}>
              {[...prodStock].sort((a, b) => b[1].value - a[1].value).map(([id, v]) => (
                <tr key={id} className="border-t"><td className="p-3 font-semibold">{pName.get(id) ?? "—"}</td><td className="p-3">{fmtNum(v.qty)}</td><td className="p-3">{fmtUSD(v.value)}</td></tr>
              ))}
            </Table>
          </Panel>
          <Panel title={`ABC tahlil — ${month} (sotuv tushumi bo'yicha)`}>
            <div className="mb-4 grid grid-cols-3 gap-2 text-center text-xs">
              {(["A", "B", "C"] as const).map((c) => <div key={c} className="rounded-xl bg-muted p-3"><p className="font-display text-xl font-bold">{c}</p><p>{abcSum(c).length} ta tovar</p><p className="font-semibold">{fmtUZS(abcSum(c).reduce((a, x) => a + x.value, 0))}</p></div>)}
            </div>
            <p className="mb-3 text-xs text-muted-foreground">A — tushumning 80%i, B — keyingi 15%, C — qolgan 5%.</p>
            <Table head={["Tovar", "Guruh", "Sotildi", "Tushum", "Qoldiq"]} empty={abc.length === 0}>
              {abc.map((x) => (
                <tr key={x.id} className="border-t"><td className="p-3 font-semibold">{pName.get(x.id) ?? "—"}</td><td className="p-3 font-bold">{x.cls}</td><td className="p-3">{fmtNum(x.qty)}</td><td className="p-3">{fmtUZS(x.value)}</td><td className="p-3">{fmtNum(prodStock.get(x.id)?.qty ?? 0)}</td></tr>
              ))}
            </Table>
          </Panel>
        </div>
      </TabsContent>
      <TabsContent value="sales">
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title={`Filiallar: ${month} va ${prevMonth}`}>
            <Table head={["Filial", "Shu oy", "O'tgan oy", "O'zgarish", "Tovar (tannarx)"]} empty={(D?.branches ?? []).length === 0}>
              {(D?.branches ?? []).filter((b) => !b.is_central).map((b) => { const a = branchMonth(month, b.id), p = branchMonth(prevMonth, b.id); return (
                <tr key={b.id} className="border-t"><td className="p-3 font-semibold">{b.name}</td><td className="p-3">{fmtUZS(a)}</td><td className="p-3">{fmtUZS(p)}</td><td className="p-3 font-semibold">{trend(a, p)}</td><td className="p-3">{fmtUSD(brStock.get(b.id)?.value ?? 0)}</td></tr>
              ); })}
            </Table>
            <div className="mt-4 flex justify-between text-sm font-semibold"><span>Jami savdo o'zgarishi</span>{trend(mo.revenue, (D?.sales ?? []).filter((x) => x.created_at.slice(0, 7) === prevMonth).reduce((a, x) => a + Number(x.total_uzs), 0))}</div>
          </Panel>
          <Panel title="Pul oqimi (cash flow) — oxirgi 6 oy">
            {flow.map((f) => (
              <div key={f.m} className="border-b py-2 text-sm">
                <div className="flex justify-between"><span className="font-semibold">{f.m}</span><span className={f.net < 0 ? "text-destructive font-semibold" : "font-semibold"}>{fmtUZS(f.net)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${(f.cin / maxFlow) * 100}%` }} /></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(f.cout / maxFlow) * 100}%` }} /></div>
                <p className="mt-1 text-xs text-muted-foreground">Kirim (cash in) {fmtUZS(f.cin)} · Chiqim (cash out) {fmtUZS(f.cout)}</p>
              </div>
            ))}
          </Panel>
        </div>
      </TabsContent>
      <TabsContent value="dep">
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Depozit (kiritilgan)" value={fmtUSD(invested)} />
          <Stat label="Depozitdan ishlatilgan" value={fmtUSD(spent)} hint={`Qoldiq: ${fmtUSD(invested - spent)}`} />
          <Stat label="Jami yalpi foyda" value={fmtUSD(grossAllUSD)} hint="Sotuv − tannarx, barcha oylar" />
          <Stat label="Jami qiymat" value={fmtUSD(dw.worth)} />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Depozit tarkibi ($)">
            {usdRow("Markaziy ombordagi tovar tannarxi", whUSD)}
            {usdRow("Filiallardagi tovar tannarxi", brUSD)}
            {usdRow("Depozit kassa balansi", depUSD)}
            {usdRow("Filial kassalaridagi pul (topshirilmagan)", till / rate)}
            {supBal >= 0 ? usdRow("Ta'minotchilarga qarzimiz", supBal, supBal > 0) : usdRow("Ta'minotchilar bizga qarzdor", -supBal)}
            <div className="mt-3 flex justify-between font-display text-xl font-bold"><span>Jami qiymat</span><span>{fmtUSD(dw.worth)}</span></div>
            {usdRow("Kiritilgan depozit", invested, true)}
          </Panel>
          <div className={`rounded-2xl p-6 ${dw.net >= 0 ? "bg-ink text-ink-foreground" : "border border-destructive bg-card"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Depozitdan ortib qolgan jami sof foyda</p>
            <p className={`mt-2 font-display text-4xl font-bold ${dw.net < 0 ? "text-destructive" : ""}`}>{fmtUSD(dw.net)}</p>
            <p className="mt-2 text-sm opacity-70">Tovarlar tannarxi + kassalar − ta'minotchi qarzi − kiritilgan depozit. Kurs {fmtUZS(rate)}.</p>
          </div>
        </div>
      </TabsContent>
      </Tabs>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.reports} /></div>
    </AppShell>
  );
}
