import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { notifyEvent } from "@/lib/telegram.functions";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { LoadError, Panel, errMsg } from "@/components/erp";
import { fmtDateTime, fmtNum, fmtUZS } from "@/lib/brand";
import { orderCode } from "@/lib/shop-format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/onlayn-zakaz")({
  head: () => ({ meta: [{ title: "Onlayn zakaz — MTG" }, { name: "description", content: "Zinnur onlayn do'konidan kelgan buyurtmalar." }] }),
  component: Page,
});

type Status = "new" | "confirmed" | "delivered" | "cancelled";
type Order = {
  id: string; number: number; status: Status; delivery: "delivery" | "pickup"; region: string | null; district: string | null; address: string | null; phone2: string | null; note: string | null; total_uzs: number; created_at: string;
  customers: { name: string; phone: string } | null;
  web_order_items: { qty: number; price_uzs: number; products: { name: string } | null }[];
};
const TABS: { v: Status | "all"; label: string }[] = [
  { v: "new", label: "Yangi" }, { v: "confirmed", label: "Tasdiqlangan" }, { v: "delivered", label: "Topshirilgan" }, { v: "cancelled", label: "Bekor qilingan" }, { v: "all", label: "Hammasi" },
];
const LABEL: Record<Status, string> = { new: "Yangi", confirmed: "Tasdiqlangan", delivered: "Topshirilgan", cancelled: "Bekor qilingan" };
const when = (iso: string) => fmtDateTime(iso);

function Page() {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const [tab, setTab] = useState<Status | "all">("new");
  const [find, setFind] = useState("");
  const list = useQuery({
    queryKey: ["web-orders"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("web_orders")
        .select("id,number,status,delivery,region,district,address,phone2,note,total_uzs,created_at,customers(name,phone),web_order_items(qty,price_uzs,products(name))").order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return (data ?? []) as Order[];
    },
  });
  const done = (msg: string) => { qc.invalidateQueries({ queryKey: ["web-orders"] }); qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["dash"] }); qc.invalidateQueries({ queryKey: ["shift"] }); toast.success(msg); };
  const confirmO = useMutation({
    mutationFn: async (id: string) => { const { data, error } = await (supabase as any).rpc("confirm_web_order", { _id: id }); if (error) throw error; return data as string; },
    onSuccess: (saleId) => { if (saleId) notify({ data: { kind: "sale", id: saleId } }).catch(() => {}); done("Buyurtma tasdiqlandi, tovar ombordan chiqarildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const deliver = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).rpc("deliver_web_order", { _id: id }); if (error) throw error; },
    onSuccess: () => done("Buyurtma topshirildi, pul kassaga yozildi"), onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).rpc("cancel_web_order", { _id: id }); if (error) throw error; },
    onSuccess: () => done("Buyurtma bekor qilindi"), onError: (e) => toast.error(errMsg(e)),
  });
  const all = list.data ?? [];
  const needle = find.trim().toLowerCase().replace(/^zn-?0*/, "");
  const byFind = (o: Order) => !needle || String(o.number).includes(needle) || (o.customers?.phone ?? "").replace(/\D/g, "").includes(needle.replace(/\D/g, "") || "\u0000") || (o.customers?.name ?? "").toLowerCase().includes(needle);
  const shown = (needle ? all : tab === "all" ? all : all.filter((o) => o.status === tab)).filter(byFind);
  const count = (s: Status) => all.filter((o) => o.status === s).length;
  const busy = confirmO.isPending || deliver.isPending || cancel.isPending;

  return (
    <AppShell title="Onlayn zakaz" roles={["owner", "seo", "cashier", "branch_manager"]}>
      <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Raqam (ZN-00012), telefon yoki ism bo'yicha qidirish" className="mb-3 h-10 w-full max-w-md rounded-xl border bg-card px-3 text-sm" />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.v} onClick={() => setTab(t.v)} className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${tab === t.v ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
            {t.label}{t.v !== "all" && count(t.v) > 0 ? ` (${count(t.v)})` : ""}
          </button>
        ))}
      </div>
      <LoadError queries={[list]} />
      {list.isError && !list.data ? null : list.isLoading ? <p className="text-muted-foreground">Yuklanmoqda…</p> : !shown.length ? <p className="text-muted-foreground">Buyurtmalar yo'q.</p> : (
        <div className="grid gap-4">
          {shown.map((o) => (
            <Panel key={o.id} title={`${orderCode(o.number)} · ${o.customers?.name ?? "Mijoz"}`} actions={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">{LABEL[o.status]}</span>}>
              <p className="text-sm text-muted-foreground">{when(o.created_at)} · {o.customers?.phone ?? ""}{o.phone2 ? ` · qo'shimcha: ${o.phone2}` : ""}</p>
              <p className="mt-1 text-sm">{o.delivery === "delivery" ? `🚚 Yetkazish: ${[o.region, o.district, o.address].filter(Boolean).join(", ")}` : "🏬 Do'kondan olib ketadi"}{o.note ? ` · 💬 ${o.note}` : ""}</p>
              <ul className="mt-3 divide-y text-sm">
                {o.web_order_items.map((i, k) => <li key={k} className="flex justify-between gap-3 py-1.5"><span>{i.products?.name ?? "Tovar"} × {fmtNum(Number(i.qty))}</span><span>{fmtUZS(Number(i.qty) * Number(i.price_uzs))}</span></li>)}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-xl font-bold">{fmtUZS(Number(o.total_uzs))} <span className="text-xs font-normal text-muted-foreground">naqd</span></p>
                <div className="flex gap-2">
                  {o.status === "new" && <>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (confirm(`${orderCode(o.number)} buyurtmani bekor qilasizmi?`)) cancel.mutate(o.id); }}>Bekor qilish</Button>
                    <Button variant="hero" size="sm" disabled={busy} onClick={() => confirmO.mutate(o.id)}>Tasdiqlash</Button>
                  </>}
                  {o.status === "confirmed" && <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (confirm(`${orderCode(o.number)} bekor qilinsinmi? Tovar omborga qaytadi, savdo o'chiriladi.`)) cancel.mutate(o.id); }}>Bekor qilish</Button>}
                  {o.status === "confirmed" && <Button variant="hero" size="sm" disabled={busy} onClick={() => { if (confirm(`${fmtUZS(Number(o.total_uzs))} naqd pul olindimi? Shu summa ochiq kassaga yoziladi.`)) deliver.mutate(o.id); }}>Topshirildi, pul olindi</Button>}
                </div>
              </div>
              {o.status === "confirmed" && <p className="mt-2 text-xs text-muted-foreground">Tovar ombordan chiqarilgan. Mijoz pulni berganda «Topshirildi»ni bosing: pul ochiq kassaga yoziladi. Mijoz olmasa «Bekor qilish»: tovar omborga qaytadi.</p>}
            </Panel>
          ))}
        </div>
      )}
    </AppShell>
  );
}
