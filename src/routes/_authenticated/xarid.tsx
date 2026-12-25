import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Pick, Table, errMsg, useRate } from "@/components/erp";
import { PurchaseForm, PurchaseView, type PurchaseRow } from "@/components/PurchaseDialogs";
import { fmtMoney } from "@/lib/brand";
import { PAY_LABEL, STATUS_LABEL, payState, tashkentToday, type PayState } from "@/lib/purchase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/xarid")({
  head: () => ({ meta: [{ title: "Xarid — MTG" }, { name: "description", content: "Ta'minotchidan tovar xaridi markaziy omborga." }] }),
  validateSearch: (s: Record<string, unknown>): { doc?: string; supplier?: string } => ({ ...(typeof s["doc"] === "string" ? { doc: s["doc"] } : {}), ...(typeof s["supplier"] === "string" ? { supplier: s["supplier"] } : {}) }),
  component: Page,
});

const STATUS_CLS: Record<string, string> = { draft: "bg-amber-100 text-amber-900", posted: "bg-emerald-100 text-emerald-900", cancelled: "bg-muted text-muted-foreground" };
const PAY_CLS: Record<PayState, string> = { none: "bg-red-100 text-red-900", part: "bg-amber-100 text-amber-900", full: "bg-emerald-100 text-emerald-900" };
const Badge = ({ cls, children }: { cls: string | undefined; children: string }) => <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${cls ?? ""}`}>{children}</span>;
const NO_FILTER = { q: "", supplier: "all", status: "all", pay: "all", from: "", to: "" };

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const rate = useRate().data;
  const suppliers = useQuery({ queryKey: ["supplier-names"], enabled: !!me?.isMgr, queryFn: async () => { const { data, error } = await supabase.rpc("supplier_names"); if (error) throw error; return data; } });
  const list = useQuery({
    queryKey: ["purchases"], enabled: !!me?.isMgr,
    queryFn: async (): Promise<PurchaseRow[]> => {
      const [p, d] = await Promise.all([
        supabase.from("purchases").select("*, purchase_items(product_id, qty, price, products(name, unit))").order("date", { ascending: false }).order("number", { ascending: false }),
        supabase.rpc("purchase_debts"),
      ]);
      if (p.error) throw p.error;
      if (d.error) throw d.error;
      const debt = new Map(d.data.map((x) => [x.purchase_id, Number(x.debt)]));
      return p.data.map((x) => ({ ...x, debt: debt.get(x.id) ?? 0 }));
    },
  });
  const [flt, setFlt] = useState(NO_FILTER);
  // Links from the supplier card: ?doc= opens a document, ?supplier= starts a purchase from that supplier.
  const link = Route.useSearch();
  const [view, setView] = useState<string | null>(link.doc ?? null);
  const [form, setForm] = useState<{ from: PurchaseRow | null; copy: boolean; supplier?: string | undefined } | null>(link.supplier ? { from: null, copy: false, supplier: link.supplier } : null);
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("purchases").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["purchases"] }); toast.success("Buyurtma o'chirildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const sName = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));
  const nameOf = (p: PurchaseRow) => (p.supplier_id && sName.get(p.supplier_id)) || "—";
  const all = list.data ?? [];
  const s = flt.q.trim().toLowerCase();
  const rows = all.filter((p) =>
    (flt.supplier === "all" || p.supplier_id === flt.supplier) && (flt.status === "all" || p.status === flt.status) &&
    (flt.pay === "all" || (p.status === "posted" && payState(Number(p.total), p.debt) === flt.pay)) &&
    (!flt.from || p.date >= flt.from) && (!flt.to || p.date <= flt.to) &&
    (!s || String(p.number) === s.replace("№", "") || nameOf(p).toLowerCase().includes(s) || p.note?.toLowerCase().includes(s) || p.purchase_items.some((i) => i.products?.name.toLowerCase().includes(s))));
  const sums = ["USD", "UZS"].map((c) => { const x = rows.filter((p) => p.status === "posted" && p.currency === c); return { c, n: x.length, total: x.reduce((a, p) => a + Number(p.total), 0), debt: x.reduce((a, p) => a + p.debt, 0) }; }).filter((x) => x.n);
  const opened = all.find((p) => p.id === view && p.status !== "draft");
  const today = tashkentToday();
  return (
    <AppShell title="Xarid" roles={["owner", "seo"]} actions={<Button variant="hero" disabled={!rate} onClick={() => setForm({ from: null, copy: false })}><Plus /> Yangi xarid</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Qidirish" placeholder="Raqam, ta'minotchi, tovar" value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} /></div>
        <Pick className="w-48" value={flt.supplier} onChange={(v) => setFlt({ ...flt, supplier: v })} options={[{ value: "all", label: "Hamma ta'minotchi" }, ...(suppliers.data ?? []).map((x) => ({ value: x.id, label: x.name }))]} />
        <Pick className="w-44" value={flt.status} onChange={(v) => setFlt({ ...flt, status: v })} options={[{ value: "all", label: "Hamma holat" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        <Pick className="w-44" value={flt.pay} onChange={(v) => setFlt({ ...flt, pay: v })} options={[{ value: "all", label: "Hamma to'lov" }, ...Object.entries(PAY_LABEL).map(([value, label]) => ({ value, label }))]} />
        <Input className="w-40" type="date" aria-label="Sanadan" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} />
        <Input className="w-40" type="date" aria-label="Sanagacha" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} />
        {JSON.stringify(flt) !== JSON.stringify(NO_FILTER) && <Button variant="ghost" size="sm" onClick={() => setFlt(NO_FILTER)}>Tozalash</Button>}
      </div>
      {list.isError || suppliers.isError ? (
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Xaridlar yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(list.error ?? suppliers.error)}</p><Button variant="outline" size="sm" onClick={() => { void list.refetch(); void suppliers.refetch(); }}>Qayta urinish</Button></div>
      ) : list.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : (
        <Table head={["№", "Sana", "Ta'minotchi", "Tovarlar", "Summa", "To'langan", "Qarz", "Holat", "To'lov", ""]} empty={rows.length === 0}>
          {rows.map((p) => {
            const posted = p.status === "posted", show = () => (p.status === "draft" ? setForm({ from: p, copy: false }) : setView(p.id));
            const late = p.status === "draft" && p.expected_date && p.expected_date < today;
            return (
              <tr key={p.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={show}>
                <td className="p-3"><button className="font-semibold text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); show(); }}>{p.number}</button></td>
                <td className="whitespace-nowrap p-3 text-xs">{p.date}{p.status === "draft" && p.expected_date && <p className={late ? "font-semibold text-destructive" : "text-muted-foreground"}>{late ? "kechikdi: " : "kutilmoqda: "}{p.expected_date}</p>}</td>
                <td className="p-3 font-semibold">{nameOf(p)}</td>
                <td className="p-3 text-xs">{p.purchase_items[0]?.products?.name}{p.purchase_items.length > 1 && <span className="text-muted-foreground"> va yana {p.purchase_items.length - 1} ta</span>}</td>
                <td className="whitespace-nowrap p-3 font-semibold">{fmtMoney(Number(p.total), p.currency)}</td>
                <td className="whitespace-nowrap p-3">{posted ? fmtMoney(Number(p.total) - p.debt, p.currency) : "—"}</td>
                <td className={`whitespace-nowrap p-3 font-semibold ${p.debt > 0 ? "text-destructive" : "text-muted-foreground"}`}>{posted ? fmtMoney(p.debt, p.currency) : "—"}</td>
                <td className="p-3"><Badge cls={STATUS_CLS[p.status]}>{STATUS_LABEL[p.status] ?? p.status}</Badge></td>
                <td className="p-3">{posted && <Badge cls={PAY_CLS[payState(Number(p.total), p.debt)]}>{PAY_LABEL[payState(Number(p.total), p.debt)]}</Badge>}</td>
                <td className="p-3">{p.status === "draft" && me?.isOwner && <Button size="icon" variant="ghost" aria-label="Buyurtmani o'chirish" onClick={(e) => { e.stopPropagation(); if (confirm(`Buyurtma №${p.number} o'chirilsinmi?`)) del.mutate(p.id); }}><Trash2 /></Button>}</td>
              </tr>
            );
          })}
        </Table>
      )}
      {sums.length > 0 && <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm">{sums.map((x) => <p key={x.c}>Qabul qilingan {x.n} ta: <b>{fmtMoney(x.total, x.c)}</b> · qarz <b className={x.debt > 0 ? "text-destructive" : ""}>{fmtMoney(x.debt, x.c)}</b></p>)}</div>}
      {form && rate && <PurchaseForm key={form.from?.id ?? "new"} from={form.from} copy={form.copy} supplier={form.supplier} suppliers={(suppliers.data ?? []).filter((x) => !x.archived || x.id === form.from?.supplier_id)} rate={rate} history={all} onClose={() => setForm(null)} />}
      {opened && <PurchaseView key={opened.id} p={opened} supplier={nameOf(opened)} isOwner={!!me?.isOwner} onCopy={() => { setView(null); setForm({ from: opened, copy: true }); }} onClose={() => setView(null)} />}
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.purchases} /></div>
    </AppShell>
  );
}
