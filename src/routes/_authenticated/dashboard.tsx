import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fmtNum, fmtUSD, fmtUZS } from "@/lib/brand";
import { cashBalance, monthRange, thisMonth } from "@/lib/erp";
import { useRate } from "@/components/erp";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Bosh panel — MTG" }, { name: "description", content: "MTG korxona holati: kassa, sotuv va ombor." }] }),
  component: Dashboard,
});

function Dashboard() {
  const me = useMe().data;
  const rate = useRate().data ?? 12800;
  const today = new Date().toISOString().slice(0, 10);
  const { start } = monthRange(thisMonth());
  const q = useQuery({
    queryKey: ["dash", me?.role],
    enabled: !!me?.role,
    queryFn: async () => {
      const [sales, docs, stock, costs] = await Promise.all([
        supabase.from("sales").select("total_uzs, payment, created_at"),
        supabase.from("cash_docs").select("kind, currency, amount"),
        supabase.from("stock").select("qty, product_id, branch_id"),
        me?.isMgr ? supabase.from("product_costs").select("product_id, cost_usd") : Promise.resolve({ data: [] as { product_id: string; cost_usd: number }[] }),
      ]);
      return { sales: sales.data ?? [], docs: docs.data ?? [], stock: stock.data ?? [], costs: costs.data ?? [] };
    },
  });
  const d = q.data;
  const salesAll = (d?.sales ?? []).reduce((s, x) => s + Number(x.total_uzs), 0);
  const todaySales = (d?.sales ?? []).filter((x) => x.created_at.slice(0, 10) === today);
  const monthSales = (d?.sales ?? []).filter((x) => x.created_at >= start).reduce((s, x) => s + Number(x.total_uzs), 0);
  const bal = cashBalance(salesAll, d?.docs ?? []);
  const costMap = new Map((d?.costs ?? []).map((c) => [c.product_id, Number(c.cost_usd)]));
  const stockValue = (d?.stock ?? []).reduce((s, x) => s + Number(x.qty) * (costMap.get(x.product_id) ?? 0), 0);
  const units = (d?.stock ?? []).reduce((s, x) => s + Number(x.qty), 0);

  return (
    <AppShell title="Bosh panel">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent label="Bugungi sotuv" value={fmtUZS(todaySales.reduce((s, x) => s + Number(x.total_uzs), 0))} hint={`${todaySales.length} ta chek`} />
        <Stat label="Shu oy sotuv" value={fmtUZS(monthSales)} />
        {(me?.isMgr || me?.role === "accountant") && <Stat label="Umumiy kassa (so'm)" value={fmtUZS(bal.uzs)} />}
        {(me?.isMgr || me?.role === "accountant") && <Stat label="Umumiy kassa ($)" value={fmtUSD(bal.usd)} />}
        <Stat label="Ombordagi tovar" value={`${fmtNum(units)} birlik`} />
        {me?.isMgr && <Stat label="Ombor qiymati (tannarx)" value={fmtUSD(stockValue)} hint={fmtUZS(stockValue * rate)} />}
        <Stat label="Dollar kursi" value={fmtUZS(rate)} hint="1 $ uchun" />
      </div>
    </AppShell>
  );
}
