import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, LayoutGrid, List, Pencil } from "lucide-react";
import { toast } from "sonner";
import { AssigneeSelect } from "@/components/AssigneeSelect";
import { useActiveClient } from "@/lib/account";
import { AppShell, Stat } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney } from "@/lib/brand";
import { DEAL_STAGES, stageLabel, dealStats, type DealStage } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/savdo")({
  head: () => ({ meta: [{ title: "Savdo — Targetly" }] }),
  component: Savdo,
});

type Form = { id?: string; title: string; lead_id: string; client_id: string; value: string; currency: string; stage: DealStage; expected_close_date: string; assigned_to: string; notes: string };
const empty: Form = { title: "", lead_id: "", client_id: "", value: "", currency: "USD", stage: "new", expected_close_date: "", assigned_to: "", notes: "" };

function Savdo() {
  const qc = useQueryClient();
  const [activeClient] = useActiveClient();
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [over, setOver] = useState<string | null>(null);

  const deals = useQuery({
    queryKey: ["deals"],
    queryFn: async () => {
      const { data, error } = await supabase.from("deals").select("*, leads(name), clients(name)").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const leads = useQuery({ queryKey: ["leads-min"], queryFn: async () => (await supabase.from("leads").select("id,name").order("created_at", { ascending: false })).data ?? [] });
  const clients = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const refresh = () => qc.invalidateQueries({ queryKey: ["deals"] });

  const save = useMutation({
    mutationFn: async () => {
      const value = Number(form.value || 0);
      if (!form.title.trim()) throw new Error("Bitim nomini kiriting");
      if (!Number.isFinite(value) || value < 0) throw new Error("Qiymat noto'g'ri");
      if (!/^[A-Z]{3}$/.test(form.currency)) throw new Error("Valyuta 3 harfli bo'lsin (masalan USD)");
      const row = {
        title: form.title.trim(), lead_id: form.lead_id || null, client_id: form.client_id || null, value, currency: form.currency,
        stage: form.stage, expected_close_date: form.expected_close_date || null, assigned_to: form.assigned_to.trim() || null, notes: form.notes.trim() || null,
      };
      const { error } = form.id ? await supabase.from("deals").update(row).eq("id", form.id) : await supabase.from("deals").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setOpen(false); setForm(empty); toast.success("Bitim saqlandi"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const move = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: DealStage }) => { const { error } = await supabase.from("deals").update({ stage }).eq("id", id); if (error) throw error; },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("deals").delete().eq("id", id); if (error) throw error; },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (deals.data ?? []).filter((d) => !activeClient || d.client_id === activeClient);
  const stats = dealStats(rows, leads.data?.length ?? 0);
  type Row = (typeof rows)[number];
  const edit = (d: Row) => {
    setForm({ id: d.id, title: d.title, lead_id: d.lead_id ?? "", client_id: d.client_id ?? "", value: String(d.value), currency: d.currency, stage: d.stage, expected_close_date: d.expected_close_date ?? "", assigned_to: d.assigned_to ?? "", notes: d.notes ?? "" });
    setOpen(true);
  };
  const stageSelect = (d: Row, cls: string) => (
    <Select value={d.stage} onValueChange={(v) => move.mutate({ id: d.id, stage: v as DealStage })}>
      <SelectTrigger className={cls}><SelectValue>{stageLabel(d.stage)}</SelectValue></SelectTrigger>
      <SelectContent>{DEAL_STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <AppShell
      title="Savdo"
      actions={
        <>
          <Button variant="outline" onClick={() => setView(view === "kanban" ? "list" : "kanban")}>{view === "kanban" ? <><List /> Ro'yxat</> : <><LayoutGrid /> Kanban</>}</Button>
          <Button variant="hero" onClick={() => { setForm(empty); setOpen(true); }}><Plus /> Bitim qo'shish</Button>
        </>
      }
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Bitimlar qiymati" value={fmtMoney(stats.total)} hint="Barcha bitimlar (to'lov emas)" />
        <Stat label="Yutilgan bitimlar qiymati" value={fmtMoney(stats.wonValue)} hint="Kelishilgan summa, tushum emas" accent />
        <Stat label="Ochiq bitimlar" value={stats.open} />
        <Stat label="Liddan sotuvga" value={`${stats.conversion.toFixed(1)}%`} hint="Yutilgan bitimli lidlar ulushi" />
      </div>

      {deals.isLoading && <p className="text-muted-foreground">Yuklanmoqda…</p>}
      {deals.isError && <div className="rounded-2xl border bg-card p-6 text-destructive">Bitimlarni yuklab bo'lmadi: {(deals.error as Error).message}</div>}
      {deals.isSuccess && rows.length === 0 && <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-muted-foreground">Hali bitimlar yo'q. Birinchisini qo'shing.</div>}

      {rows.length > 0 && view === "kanban" && (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {DEAL_STAGES.map((s) => {
            const col = rows.filter((d) => d.stage === s.value);
            return (
              <div key={s.value} onDragOver={(e) => { e.preventDefault(); setOver(s.value); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); const d = rows.find((x) => x.id === id); if (d && d.stage !== s.value) move.mutate({ id, stage: s.value }); }} className={`w-72 shrink-0 rounded-2xl bg-muted p-3 transition ${over === s.value ? "ring-2 ring-primary" : ""}`}>
                <div className="mb-3 flex items-center justify-between px-1">
                  <p className="text-sm font-bold">{s.label} <span className="opacity-60">{col.length}</span></p>
                  <p className="text-xs text-muted-foreground">{fmtMoney(col.reduce((a, d) => a + Number(d.value), 0))}</p>
                </div>
                <div className="space-y-2">
                  {col.map((d) => (
                    <div key={d.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", d.id)} className="cursor-grab rounded-xl border bg-card p-3 shadow-card active:cursor-grabbing">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold">{d.title}</p>
                        <button onClick={() => edit(d)} className="text-muted-foreground hover:text-foreground" aria-label="Tahrirlash"><Pencil className="size-3.5" /></button>
                      </div>
                      <p className="font-display text-lg font-bold">{fmtMoney(Number(d.value), d.currency)}</p>
                      <p className="text-xs text-muted-foreground">{d.leads?.name ?? d.clients?.name ?? "—"}{d.expected_close_date && ` · ${d.expected_close_date}`}</p>
                      {stageSelect(d, "mt-2 h-8 w-full")}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {rows.length > 0 && view === "list" && (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="p-3">Bitim</th><th className="p-3">Lid / Mijoz</th><th className="p-3">Qiymat</th><th className="p-3">Bosqich</th><th className="p-3">Yopilish sanasi</th><th className="p-3">Mas'ul</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="border-t">
                  <td className="p-3 font-semibold">{d.title}</td>
                  <td className="p-3 text-xs">{d.leads?.name ?? "—"}<p className="text-muted-foreground">{d.clients?.name ?? "—"}</p></td>
                  <td className="p-3 font-semibold">{fmtMoney(Number(d.value), d.currency)}</td>
                  <td className="p-3">{stageSelect(d, "h-8 w-40")}</td>
                  <td className="p-3 text-xs text-muted-foreground">{d.expected_close_date ?? "—"}</td>
                  <td className="p-3 text-xs">{d.assigned_to ?? "—"}</td>
                  <td className="p-3 whitespace-nowrap">
                    <Button size="icon" variant="ghost" onClick={() => edit(d)}><Pencil /></Button>
                    <Button size="icon" variant="ghost" onClick={() => del.mutate(d.id)}><Trash2 /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form.id ? "Bitimni tahrirlash" : "Yangi bitim"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Bitim nomi</Label><Input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Lid</Label>
                <Select value={form.lead_id || "none"} onValueChange={(v) => setForm({ ...form, lead_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">—</SelectItem>{leads.data?.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Mijoz</Label>
                <Select value={form.client_id || "none"} onValueChange={(v) => setForm({ ...form, client_id: v === "none" ? "" : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">—</SelectItem>{clients.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Label>Qiymat</Label><Input type="number" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></div>
              <div><Label>Valyuta</Label><Input value={form.currency} maxLength={3} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Bosqich</Label>
                <Select value={form.stage} onValueChange={(v) => setForm({ ...form, stage: v as DealStage })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{DEAL_STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Yopilish sanasi</Label><Input type="date" value={form.expected_close_date} onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })} /></div>
            </div>
            <div><Label>Mas'ul</Label><AssigneeSelect value={form.assigned_to} onChange={(v) => setForm({ ...form, assigned_to: v })} /></div>
            <div><Label>Izoh</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={!form.title.trim() || save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
