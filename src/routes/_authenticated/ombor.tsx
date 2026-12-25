import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, LinesEditor, LoadError, Table, allRows, errMsg, rowsOf, useBranches, useStock, validLines, type Line } from "@/components/erp";
import { fmtNum } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/ombor")({
  head: () => ({ meta: [{ title: "Markaziy ombor — MTG" }, { name: "description", content: "Markaziy ombor qoldiqlari va filiallarga jo'natish." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const branches = useBranches();
  const central = (branches.data ?? []).find((b) => b.is_central);
  const stock = useStock(central?.id ?? "");
  const canSend = me?.isMgr || me?.role === "warehouse";
  const transfers = useQuery({ queryKey: ["transfers"], queryFn: async () => rowsOf(await supabase.from("transfers").select("*, transfer_items(qty, products(name))").order("created_at", { ascending: false }).limit(50)) });
  const arrivals = useQuery({ queryKey: ["arrivals"], queryFn: () => allRows((a, b) => supabase.from("purchase_items").select("product_id, purchases!inner(date, status)").eq("purchases.status", "posted").order("id").range(a, b)) });
  const lastIn = new Map<string, string>();
  for (const a of arrivals.data ?? []) { const d = a.purchases?.date; if (d && (!lastIn.get(a.product_id) || d > lastIn.get(a.product_id)!)) lastIn.set(a.product_id, d); }
  const ageBadge = (pid: string) => {
    const d = lastIn.get(pid);
    if (!d) return <span className="text-xs text-muted-foreground">—</span>;
    const days = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 864e5));
    const c = days <= 20 ? "bg-emerald-100 text-emerald-700" : days <= 40 ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-700";
    return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{days} kun</span>;
  };
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([{ product_id: "", qty: "", price: "" }]);
  const send = useMutation({
    mutationFn: async () => {
      const items = validLines(lines);
      if (lines.some((l) => l.product_id && !(Number(l.qty) > 0))) throw new Error("Tanlangan tovarning sonini kiriting yoki qatorni o'chiring");
      const want = new Map<string, number>();
      for (const l of items) want.set(l.product_id, (want.get(l.product_id) ?? 0) + Number(l.qty));
      for (const [id, n] of want) { const s = (stock.data ?? []).find((x) => x.product_id === id), have = Number(s?.qty ?? 0); if (stock.data && n > have) throw new Error(s ? `"${s.products?.name}" yetarli emas: omborda ${fmtNum(have)} ${s.products?.unit ?? "dona"} bor` : "Tanlangan tovar markaziy omborda yo'q"); }
      if (!central) throw new Error("Markaziy ombor topilmadi");
      if (!to) throw new Error("Filialni tanlang");
      if (!items.length) throw new Error("Tovar kiriting");
      const { data: tid, error } = await supabase.rpc("make_transfer", { _from: central.id, _to: to, _items: items.map((l) => ({ product_id: l.product_id, qty: Number(l.qty) })), _note: note || "" });
      if (error) throw error;
      if (tid) notify({ data: { kind: "transfer", id: tid } }).catch(() => {});
    },
    onSuccess: () => { qc.invalidateQueries(); setOpen(false); setTo(""); setNote(""); setLines([{ product_id: "", qty: "", price: "" }]); toast.success("Filialga jo'natildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const rows = (stock.data ?? []).filter((s) => Number(s.qty) !== 0);
  return (
    <AppShell title="Markaziy ombor" actions={canSend && <Button variant="hero" onClick={() => setOpen(true)}><Send /> Filialga jo'natish</Button>}>
      <LoadError queries={[branches, stock, transfers, arrivals]} />
      <Tabs defaultValue="stock">
        <TabsList className="mb-4"><TabsTrigger value="stock">Ombor qoldig'i</TabsTrigger><TabsTrigger value="history">Jo'natmalar tarixi</TabsTrigger></TabsList>
        <TabsContent value="stock">
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <Stat label="Tovar turlari" value={fmtNum(rows.length)} />
            <Stat accent label="Omborda jami tovar" value={fmtNum(rows.reduce((a, s) => a + Number(s.qty), 0))} hint="barcha tovarlar soni" />
          </div>
          <Table head={["Tovar", "Artikul", "Qolgan soni", "Omborda"]} empty={rows.length === 0}>
            {rows.map((s) => <tr key={s.product_id} className="border-t"><td className="p-3 font-semibold">{s.products?.name}</td><td className="p-3 text-xs">{s.products?.sku ?? "—"}</td><td className="p-3">{fmtNum(Number(s.qty))} {s.products?.unit}</td><td className="p-3">{ageBadge(s.product_id)}</td></tr>)}
          </Table>
        </TabsContent>
        <TabsContent value="history">
          <div className="space-y-2">
            {(transfers.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Hali jo'natma yo'q.</p>}
            {(transfers.data ?? []).map((t) => (
              <div key={t.id} className="rounded-xl border p-3 text-sm">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold">{bName.get(t.from_branch)} → {bName.get(t.to_branch)} <span className="text-xs font-normal text-muted-foreground">{t.date}</span></p><DocPdf kind="transfer" id={t.id} /></div>
                <p className="text-xs text-muted-foreground">{t.transfer_items.map((i) => `${i.products?.name} × ${Number(i.qty)}`).join(", ")}</p>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Filialga jo'natish</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Qaysi filialga</Label><BranchPick noCentral value={to} onChange={setTo} className="w-full" /></div>
            <LinesEditor lines={lines} setLines={setLines} />
            <div><Label>Izoh</Label><Input value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={send.isPending} onClick={() => send.mutate()}>Jo'natish</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.stock} /></div>
    </AppShell>
  );
}
