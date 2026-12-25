import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { FinancialLoadError } from "@/components/FinancialLoadError";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, fmtDateTime, fmtNum, fmtUSD, fmtUZS } from "@/lib/brand";
import { monthRange, thisMonth } from "@/lib/erp";
import { depositQuery } from "@/lib/deposit";
import { LoadError, allRows, rowsOf, useRate } from "@/components/erp";
import { addMonths } from "@/lib/cash";
import { tashkentToday } from "@/lib/purchase";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Bosh panel — MTG" }, { name: "description", content: "MTG korxona holati: depozit, sotuv va ombor." }, { property: "og:title", content: "Bosh panel — MTG" }, { property: "og:description", content: "Korxonaning depoziti, sotuvlari va ombor qoldiqlari." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(depositQuery); },
  component: Dashboard,
  errorComponent: FinancialLoadError,
  notFoundComponent: () => <p>Hisobot topilmadi.</p>,
});

function Dashboard() {
  const me = useMe().data;
  const rate = useRate().data ?? 12800;
  const deposit = useSuspenseQuery(depositQuery);
  const today = tashkentToday();
  const { start } = monthRange(thisMonth());
    const prevStart = monthRange(addMonths(thisMonth(), -1)).start;
  const q = useQuery({
    queryKey: ["dash", me?.role],
    enabled: !!me?.role,
    queryFn: async () => {
      const [sales, stock, costs, shifts, br, items, prods, sc] = await Promise.all([
        allRows((a, b) => supabase.from("sales").select("id, total_uzs, payment, created_at, branch_id").gte("created_at", prevStart).order("id").range(a, b)),
        allRows((a, b) => supabase.from("stock").select("qty, product_id, branch_id").order("branch_id").order("product_id").range(a, b)),
        me?.isMgr ? allRows((a, b) => supabase.from("product_costs").select("product_id, cost_usd").order("product_id").range(a, b)) : [],
        supabase.from("cash_shifts").select("branch_id, status").eq("status", "open"),
        supabase.from("branches").select("id, name, is_central"),
        allRows((a, b) => supabase.from("sale_items").select("sale_id, product_id, qty, price_uzs, sales!inner(created_at)").gte("sales.created_at", start).order("id").range(a, b)),
        allRows((a, b) => supabase.from("products").select("id, name").order("id").range(a, b)),
        me?.isMgr ? allRows((a, b) => supabase.from("sale_costs").select("sale_id, cogs_uzs, sales!inner(created_at)").gte("sales.created_at", start).order("sale_id").range(a, b)) : [],
      ]);
      return { sales: sales.map((x) => ({ ...x, day: tashkentToday(new Date(x.created_at)) })), stock, costs, shifts: rowsOf(shifts), branches: rowsOf(br), items, prods, sc };
    },
  });
  const d = q.data;
  const sum = (xs: { total_uzs: number | string }[]) => xs.reduce((s, x) => s + Number(x.total_uzs), 0);
  const all = d?.sales ?? [];
  const todaySales = all.filter((x) => x.day === today);
  const realToday = todaySales.filter((x) => Number(x.total_uzs) > 0);
  const tSum = sum(todaySales);
  const mList = all.filter((x) => x.day >= today.slice(0, 8) + "01");
  const monthSales = sum(mList);
  const dom = Number(today.slice(8));
  const prevSame = sum(all.filter((x) => x.day < today.slice(0, 8) + "01" && Number(x.day.slice(8)) <= dom));
  const ch = prevSame ? ((monthSales - prevSame) / prevSame) * 100 : 0;
  const bal = deposit.data ?? { uzs: 0, usd: 0, cash_uzs: 0, card_uzs: 0 };
  const costMap = new Map((d?.costs ?? []).map((c) => [c.product_id, Number(c.cost_usd)]));
  const stockValue = (d?.stock ?? []).reduce((s, x) => s + Number(x.qty) * (costMap.get(x.product_id) ?? 0), 0);
  const units = (d?.stock ?? []).reduce((s, x) => s + Number(x.qty), 0);
  const cogsMap = new Map((d?.sc ?? []).map((x) => [x.sale_id, Number(x.cogs_uzs)]));
  const mGross = monthSales - mList.reduce((s, x) => s + (cogsMap.get(x.id) ?? 0), 0);
  const pName = new Map((d?.prods ?? []).map((x) => [x.id, x.name]));
  const bName = new Map((d?.branches ?? []).map((x) => [x.id, x.name]));
  const top = new Map<string, { qty: number; rev: number }>();
  for (const it of d?.items ?? []) { const v = top.get(it.product_id) ?? { qty: 0, rev: 0 }; v.qty += Number(it.qty); v.rev += Number(it.qty) * Number(it.price_uzs); top.set(it.product_id, v); }
  const top5 = [...top].sort((a, b) => b[1].rev - a[1].rev).slice(0, 5);
  const low = (d?.stock ?? []).filter((x) => Number(x.qty) > 0 && Number(x.qty) <= 3).sort((a, b) => Number(a.qty) - Number(b.qty)).slice(0, 8);
  const openSet = new Set((d?.shifts ?? []).map((x) => x.branch_id));
  const shops = (d?.branches ?? []).filter((b) => !b.is_central);
  const fin = me?.isMgr || me?.role === "accountant";
  const card = "rounded-2xl border bg-card p-5";
  const h = "mb-3 font-display text-lg font-bold";

  return (
    <AppShell title="Bosh panel">
      <LoadError queries={[q]} />
      <p className="mb-4 text-sm text-muted-foreground">Bugun, {fmtDate(new Date())} · 1 $ = {fmtUZS(rate)}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent label="Bugungi savdo" value={fmtUZS(tSum)} hint={`${realToday.length} ta chek · o'rtacha ${fmtUZS(realToday.length ? tSum / realToday.length : 0)}`} />
        <Stat label="Bugun naqd / karta" value={fmtUZS(sum(todaySales.filter((x) => x.payment !== "card")))} hint={`Karta: ${fmtUZS(sum(todaySales.filter((x) => x.payment === "card")))}`} />
        <Stat label="Shu oy savdo" value={fmtUZS(monthSales)} hint={prevSame ? `O'tgan oyning shu kunigacha: ${ch >= 0 ? "▲" : "▼"} ${Math.abs(ch).toFixed(1)}%` : "O'tgan oy bilan solishtirish yo'q"} />
        {me?.isMgr ? <Stat label="Shu oy yalpi foyda" value={fmtUZS(mGross)} hint={`Marja ${monthSales ? ((mGross / monthSales) * 100).toFixed(1) : 0}%`} /> : <Stat label="Ochiq kassalar" value={`${openSet.size} / ${shops.length}`} />}
        {fin && <Stat label="Umumiy kassa qoldig'i" value={fmtUZS(Number(bal.uzs) + Number(bal.usd) * rate)} hint={`Naqd ${fmtUZS(Number(bal.cash_uzs))} · karta ${fmtUZS(Number(bal.card_uzs))} · ${fmtUSD(Number(bal.usd))}`} />}
        <Stat label="Ombordagi tovar" value={`${fmtNum(units)} dona`} hint="Markaz + filiallar" />
        {me?.isMgr && <Stat label="Tovarlar tannarxi" value={fmtUSD(stockValue)} hint={fmtUZS(stockValue * rate)} />}
        {me?.isMgr && <Stat label="Ochiq kassalar" value={`${openSet.size} / ${shops.length}`} hint="Hozir ishlayotgan filiallar" />}
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <div className={card}>
          <p className={h}>Filiallar bugun</p>
          {shops.length === 0 && <p className="text-sm text-muted-foreground">Filial yo'q.</p>}
          {shops.map((b) => { const v = todaySales.filter((x) => x.branch_id === b.id); return (
            <div key={b.id} className="flex items-center justify-between border-b py-2 text-sm">
              <span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${openSet.has(b.id) ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />{b.name}</span>
              <span className="text-right font-semibold">{fmtUZS(sum(v))}<span className="block text-xs font-normal text-muted-foreground">{v.length} ta chek · {openSet.has(b.id) ? "kassa ochiq" : "yopiq"}</span></span>
            </div>
          ); })}
        </div>
        <div className={card}>
          <p className={h}>Shu oy eng ko'p sotilgan</p>
          {top5.length === 0 && <p className="text-sm text-muted-foreground">Bu oyda sotuv yo'q.</p>}
          {top5.map(([id, v], i) => (
            <div key={id} className="flex justify-between border-b py-2 text-sm"><span>{i + 1}. {pName.get(id) ?? "—"}</span><span className="font-semibold">{fmtNum(v.qty)} dona · {fmtUZS(v.rev)}</span></div>
          ))}
        </div>
        <div className={card}>
          <p className={h}>Tugab borayotgan tovarlar</p>
          {low.length === 0 && <p className="text-sm text-muted-foreground">Hammasi yetarli (3 donadan ko'p).</p>}
          {low.map((x) => (
            <div key={x.branch_id + x.product_id} className="flex justify-between border-b py-2 text-sm"><span>{pName.get(x.product_id) ?? "—"}<span className="block text-xs text-muted-foreground">{bName.get(x.branch_id)}</span></span><span className="font-semibold text-destructive">{fmtNum(Number(x.qty))} dona</span></div>
          ))}
        </div>
      </div>
      <div className={`${card} mt-4`}>
        <p className={h}>Oxirgi sotuvlar</p>
        {all.length === 0 && <p className="text-sm text-muted-foreground">Sotuv yo'q.</p>}
        {[...all].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6).map((x) => (
          <div key={x.id} className="flex justify-between border-b py-2 text-sm"><span>{fmtDateTime(x.created_at)} · {bName.get(x.branch_id) ?? "—"}</span><span className={`font-semibold ${Number(x.total_uzs) < 0 ? "text-destructive" : ""}`}>{Number(x.total_uzs) < 0 ? "Qaytarish " : ""}{fmtUZS(Number(x.total_uzs))} · {x.payment === "card" ? "karta" : "naqd"}</span></div>
        ))}
      </div>
    </AppShell>
  );
}
