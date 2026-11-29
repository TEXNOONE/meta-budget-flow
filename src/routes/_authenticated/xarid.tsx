import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { CURRENCIES, LinesEditor, Pick, Table, errMsg, useRate, validLines, type Line } from "@/components/erp";
import { fmtMoney } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/xarid")({
  head: () => ({ meta: [{ title: "Xarid — MTG" }, { name: "description", content: "Ta'minotchidan tovar xaridi markaziy omborga." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const rate = useRate().data ?? 12800;
  const suppliers = useQuery({ queryKey: ["supplier-names"], enabled: !!me?.isMgr, queryFn: async () => (await supabase.rpc("supplier_names")).data ?? [] });
  const list = useQuery({ queryKey: ["purchases"], enabled: !!me?.isMgr, queryFn: async () => (await supabase.from("purchases").select("*, purchase_items(qty, price, products(name))").order("created_at", { ascending: false })).data ?? [] });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ supplier: "", currency: "USD", rate: "", date: new Date().toISOString().slice(0, 10), note: "", paid: "" });
  const [lines, setLines] = useState<Line[]>([{ product_id: "", qty: "", price: "" }]);
  const save = useMutation({
    mutationFn: async () => {
      const items = validLines(lines);
      if (!f.supplier) throw new Error("Ta'minotchini tanlang");
      if (!items.length) throw new Error("Kamida bitta tovar kiriting");
      const { data: p, error } = await supabase.from("purchases").insert({ supplier_id: f.supplier, currency: f.currency, rate: Number(f.rate || rate), date: f.date, note: f.note || null, paid: f.paid === "" ? null : Math.max(0, Number(f.paid)) }).select("id").single();
      if (error) throw error;
      const { error: e2 } = await supabase.from("purchase_items").insert(items.map((l) => ({ purchase_id: p.id, product_id: l.product_id, qty: Number(l.qty), price: Number(l.price || 0) })));
      if (e2) throw e2;
      const { error: e3 } = await supabase.rpc("post_purchase", { _id: p.id });
      if (e3) throw e3;
      notify({ data: { kind: "purchase", id: p.id } }).catch(() => {});
    },
    onSuccess: () => { qc.invalidateQueries(); setOpen(false); setLines([{ product_id: "", qty: "", price: "" }]); toast.success("Xarid markaziy omborga kirim qilindi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("purchases").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchases"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const sName = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));
  const rows = list.data ?? [];
  const total = validLines(lines).reduce((s, l) => s + Number(l.qty) * Number(l.price || 0), 0);
  return (
    <AppShell title="Xarid" roles={["owner", "seo"]} actions={<Button variant="hero" onClick={() => setOpen(true)}><Plus /> Yangi xarid</Button>}>
      <Table head={["Sana", "Ta'minotchi", "Tovarlar", "Summa", "To'langan", "Qarz", "Holat", ""]} empty={rows.length === 0}>
        {rows.map((p) => (
          <tr key={p.id} className="border-t align-top">
            <td className="p-3 text-xs">{p.date}</td>
            <td className="p-3 font-semibold">{(p.supplier_id && sName.get(p.supplier_id)) ?? "—"}</td>
            <td className="p-3 text-xs">{p.purchase_items.map((i, k) => <p key={k}>{i.products?.name} × {Number(i.qty)} — {fmtMoney(Number(i.price), p.currency)}</p>)}</td>
            <td className="p-3 font-semibold">{fmtMoney(Number(p.total), p.currency)}{p.currency === "USD" && <p className="text-xs text-muted-foreground">kurs {Number(p.rate)}</p>}</td>
            <td className="p-3">{fmtMoney(Number(p.paid ?? p.total), p.currency)}</td>
            <td className={`p-3 font-semibold ${Number(p.total) - Number(p.paid ?? p.total) > 0 ? "text-destructive" : "text-muted-foreground"}`}>{fmtMoney(Math.max(0, Number(p.total) - Number(p.paid ?? p.total)), p.currency)}</td>
            <td className="p-3 text-xs">{p.status === "posted" ? "Omborga kirgan" : "Qoralama"}</td>
            <td className="p-3 whitespace-nowrap"><DocPdf kind="purchase" id={p.id} />{me?.isOwner && <Button size="icon" variant="ghost" onClick={() => confirm("Hujjat o'chirilsinmi? (ombor qoldig'i qaytarilmaydi)") && del.mutate(p.id)}><Trash2 /></Button>}</td>
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Yangi xarid hujjati</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Ta'minotchi</Label><Pick value={f.supplier} onChange={(v) => setF({ ...f, supplier: v })} options={(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))} /></div>
              <div><Label>Sana</Label><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
              <div><Label>Valyuta</Label><Pick value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={CURRENCIES} /></div>
              <div><Label>Kurs (1 $ = so'm)</Label><Input type="number" placeholder={String(rate)} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>
            </div>
            <Label>Tovarlar (narx — {f.currency === "USD" ? "$" : "so'm"}da)</Label>
            <LinesEditor lines={lines} setLines={setLines} withPrice priceLabel="Narx" />
            <p className="text-right font-semibold">Jami: {fmtMoney(total, f.currency)}</p>
            <div className="grid grid-cols-2 items-end gap-3">
              <div><Label>To'langan summa ({f.currency === "USD" ? "$" : "so'm"})</Label><Input type="number" min={0} placeholder={`Bo'sh = to'liq (${total})`} value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /></div>
              <p className={`pb-2 text-sm font-semibold ${f.paid !== "" && total - Number(f.paid) > 0 ? "text-destructive" : "text-muted-foreground"}`}>{f.paid !== "" && total - Number(f.paid) > 0 ? `Ta'minotchidan qarz: ${fmtMoney(total - Number(f.paid), f.currency)}` : "To'liq to'lanadi"}</p>
            </div>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Tasdiqlash va omborga kirim</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.purchases} /></div>
    </AppShell>
  );
}
