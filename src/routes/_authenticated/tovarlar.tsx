import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Pick, Table, allRows, errMsg, useProducts, useRate } from "@/components/erp";
import { BulkDialog, ProductCard, type Product } from "@/components/ProductDialogs";
import { ProductThumb } from "@/components/ProductImages";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { isStale, priceState, stockState, type PriceType } from "@/lib/product";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/tovarlar")({
  head: () => ({ meta: [{ title: "Tovarlar va narxlar — MTG" }, { name: "description", content: "Tovarlar katalogi, tannarx, sotuv narxi va qoldiq." }] }),
  component: Page,
});

const PAGE = 100;
const STATES = [["all", "Hammasi"], ["noprice", "Narxi yo'q"], ["loss", "Tannarxdan past"], ["stale", "Narxi eskirgan"], ["low", "Kam qolgan"], ["out", "Tugagan"], ["archived", "Arxiv"]] as const;

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const isMgr = !!me?.isMgr, isOwner = !!me?.isOwner;
  const products = useProducts();
  const rateQ = useRate(), rate = rateQ.data ?? 0;
  const costs = useQuery({ queryKey: ["costs"], enabled: isMgr, queryFn: () => allRows((a, b) => supabase.from("product_costs").select("*").order("product_id").range(a, b)) });
  const stock = useQuery({ queryKey: ["stock-all"], queryFn: () => allRows((a, b) => supabase.from("stock").select("product_id, branch_id, qty, branches(name)").order("product_id").order("branch_id").range(a, b)) });
  const [flt, setFlt] = useState({ q: "", group: "all", state: "all" });
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [card, setCard] = useState<string | null>(null); // "new" or a product id
  const [bulk, setBulk] = useState(false);
  const filter = (x: Partial<typeof flt>) => { setFlt({ ...flt, ...x }); setLimit(PAGE); setSel(new Set()); };

  const cost = new Map((costs.data ?? []).map((c) => [c.product_id, c]));
  const held = new Map<string, { name: string; qty: number }[]>();
  for (const s of stock.data ?? []) if (Number(s.qty)) held.set(s.product_id, [...(held.get(s.product_id) ?? []), { name: s.branches?.name ?? "—", qty: Number(s.qty) }]);
  const all: Product[] = (products.data ?? []).map((p) => {
    const c = cost.get(p.id), byBranch = held.get(p.id) ?? [], costUSD = Number(c?.cost_usd ?? 0);
    return { ...p, archived: !!p.archived, group_name: p.group_name ?? null, min_qty: Number(p.min_qty ?? 0), sale: Number(p.sale_price_uzs), costUSD, costUZS: costUSD * rate, type: (c?.markup_type ?? "fixed") as PriceType, value: Number(c?.markup_value ?? 0), byBranch, qty: byBranch.reduce((a, b) => a + b.qty, 0) };
  });
  const active = all.filter((p) => !p.archived);
  const is = (p: Product, s: string) => s === "noprice" ? !(p.sale > 0) : s === "loss" ? priceState(p.sale, p.type, p.value, p.costUZS) === "loss" : s === "stale" ? isStale(p.sale, p.type, p.value, p.costUZS) : s === "low" ? stockState(p.qty, p.min_qty) === "low" : s === "out" ? p.qty <= 0 : true;
  const groups = [...new Set(all.map((p) => p.group_name).filter((g): g is string => !!g))].sort();
  const q = flt.q.trim().toLowerCase();
  const rows = (flt.state === "archived" ? all.filter((p) => p.archived) : active.filter((p) => is(p, flt.state))).filter((p) =>
    (flt.group === "all" || (flt.group === "none" ? !p.group_name : p.group_name === flt.group)) && (!q || [p.name, p.brand, p.barcode, p.sku, p.group_name].some((v) => v?.toLowerCase().includes(q))));
  const stale = isOwner ? active.filter((p) => is(p, "stale")) : [];
  const recalc = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("set_product_prices", { _items: stale.map((p) => ({ product_id: p.id, type: p.type, value: p.value })) }); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries(); toast.success("Narxlar bugungi kurs bo'yicha yangilandi"); }, onError: (e) => toast.error(errMsg(e)),
  });
  const failed = [products, stock, rateQ, ...(isMgr ? [costs] : [])].filter((x) => x.isError);
  const loading = products.isPending || stock.isPending || rateQ.isPending || (isMgr && costs.isPending);
  const opened = all.find((p) => p.id === card);
  const picked = rows.filter((p) => sel.has(p.id));
  const sumCost = rows.reduce((a, p) => a + p.qty * p.costUZS, 0), sumSale = rows.reduce((a, p) => a + p.qty * p.sale, 0);
  const count = (s: string) => (s === "archived" ? all.length - active.length : active.filter((p) => is(p, s)).length);
  return (
    <AppShell title="Tovarlar va narxlar" roles={["owner", "seo", "warehouse"]} actions={<Button variant="hero" disabled={loading || failed.length > 0} onClick={() => setCard("new")}><Plus /> Tovar qo'shish</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Qidirish" placeholder="Nomi, brend, shtrix kod, artikul" value={flt.q} onChange={(e) => filter({ q: e.target.value })} /></div>
        {groups.length > 0 && <Pick className="w-48" value={flt.group} onChange={(group) => filter({ group })} options={[{ value: "all", label: "Hamma guruh" }, ...groups.map((g) => ({ value: g, label: g })), { value: "none", label: "Guruhsiz" }]} />}
        {isMgr && rate > 0 && <p className="ml-auto text-sm text-muted-foreground">1 $ = <b className="text-foreground">{fmtUZS(rate)}</b> · <Link to="/hisobot" className="text-primary hover:underline">kursni o'zgartirish</Link></p>}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">{STATES.filter(([k]) => isMgr || !["noprice", "loss", "stale"].includes(k)).map(([k, l]) => <Button key={k} size="sm" variant={flt.state === k ? "default" : "outline"} onClick={() => filter({ state: k })}>{l} ({loading ? "…" : count(k)})</Button>)}</div>
      {!loading && stale.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          <p><b>{stale.length} ta tovarning narxi eskirgan:</b> ustama bo'yicha hozirgi kursda boshqa narx chiqadi.</p>
          <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => filter({ state: "stale", group: "all", q: "" })}>Ko'rish</Button><Button size="sm" disabled={recalc.isPending} onClick={() => confirm(`${stale.length} ta tovarning sotuv narxi 1 $ = ${fmtUZS(rate)} bo'yicha qayta hisoblansinmi?`) && recalc.mutate()}>Qayta hisoblash</Button></div>
        </div>
      )}
      {picked.length > 0 && <div className="mb-3 flex items-center gap-3 rounded-xl border bg-card p-3 text-sm"><b>{picked.length} ta tanlandi</b><Button size="sm" onClick={() => setBulk(true)}>Narx yoki guruh qo'yish</Button><Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Bekor</Button></div>}
      {failed.length > 0 ? (
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Tovarlar yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(failed[0]?.error)}</p><Button variant="outline" size="sm" onClick={() => failed.forEach((x) => void x.refetch())}>Qayta urinish</Button></div>
      ) : loading ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : (
        <Table empty={rows.length === 0} head={[...(isOwner ? [<Checkbox key="all" aria-label="Hammasini tanlash" checked={rows.length > 0 && picked.length === rows.length} onCheckedChange={(v) => setSel(new Set(v ? rows.map((p) => p.id) : []))} />] : []), "", "Tovar", "Guruh", ...(isMgr ? ["Tannarx", "Ustama", "Sotuv narxi", "Foyda"] : []), "Qoldiq"]}>
          {rows.slice(0, limit).map((p) => {
            const st = priceState(p.sale, p.type, p.value, p.costUZS), sk = stockState(p.qty, p.min_qty), profit = p.sale - p.costUZS;
            return (
              <tr key={p.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setCard(p.id)}>
                {isOwner && <td className="p-3" onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`${p.name}ni tanlash`} checked={sel.has(p.id)} onCheckedChange={(v) => { const n = new Set(sel); if (v) n.add(p.id); else n.delete(p.id); setSel(n); }} /></td>}
                <td className="p-2"><ProductThumb path={p.images[0]} /></td>
                <td className="min-w-40 p-3"><button className="text-left font-semibold text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setCard(p.id); }}>{p.name}</button><p className="text-xs text-muted-foreground">{[p.brand, p.sku, p.barcode].filter(Boolean).join(" · ")}</p></td>
                <td className="p-3 text-xs">{p.group_name ?? "—"}</td>
                {isMgr && <>
                  <td className="whitespace-nowrap p-3">{p.costUZS > 0 ? fmtUZS(p.costUZS) : <span className="text-xs text-muted-foreground">xarid yo'q</span>}</td>
                  <td className="whitespace-nowrap p-3 text-xs">{p.type === "fixed" || !(p.value > 0) ? "—" : p.type === "percent" ? `${fmtNum(p.value)}%` : `+${fmtUZS(p.value)}`}</td>
                  <td className="whitespace-nowrap p-3 font-semibold">{p.sale > 0 ? fmtUZS(p.sale) : <span className="text-destructive">Narx yo'q</span>}{isStale(p.sale, p.type, p.value, p.costUZS) && p.sale > 0 && <p className="text-xs font-normal text-amber-800">eskirgan</p>}</td>
                  <td className={`whitespace-nowrap p-3 ${st === "loss" ? "font-semibold text-destructive" : ""}`}>{p.sale > 0 && p.costUZS > 0 ? <>{fmtUZS(profit)}<p className="text-xs">{fmtNum((profit / p.costUZS) * 100)}%</p></> : "—"}</td>
                </>}
                <td className="whitespace-nowrap p-3"><span className={sk === "out" ? "text-muted-foreground" : sk === "low" ? "font-semibold text-destructive" : ""}>{fmtNum(p.qty)} {p.unit}</span>{sk === "low" && <p className="text-xs text-destructive">kam qoldi (eng kami {fmtNum(p.min_qty)})</p>}</td>
              </tr>
            );
          })}
        </Table>
      )}
      {!loading && !failed.length && rows.length > 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">{rows.length > limit ? <Button variant="outline" size="sm" onClick={() => setLimit(limit + PAGE)}>Yana ko'rsatish ({rows.length - limit})</Button> : <span className="text-muted-foreground">{rows.length} ta tovar</span>}{isMgr && <p>Qoldiq tannarxda: <b>{fmtUZS(sumCost)}</b> · sotuv narxida: <b>{fmtUZS(sumSale)}</b></p>}</div>}
      {card && (card === "new" || opened) && <ProductCard key={card} p={opened ?? null} all={all} groups={groups} isOwner={isOwner} isMgr={isMgr} onClose={() => setCard(null)} />}
      {bulk && picked.length > 0 && <BulkDialog items={picked} groups={groups} onDone={() => { setBulk(false); setSel(new Set()); }} onClose={() => setBulk(false)} />}
    </AppShell>
  );
}
