import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Check, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { AssigneeSelect } from "@/components/AssigneeSelect";
import { useActiveClient } from "@/lib/account";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { TASK_PRIORITIES, TASK_STATUSES, priorityLabel, type TaskPriority } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/vazifalar")({
  head: () => ({ meta: [{ title: "Vazifalar — Targetly" }] }),
  component: Vazifalar,
});

const empty = { title: "", description: "", due_at: "", priority: "medium" as TaskPriority, assigned_to: "", lead_id: "", client_id: "", deal_id: "" };
const DUE_FILTERS = [
  { value: "all", label: "Barcha muddatlar" },
  { value: "overdue", label: "Muddati o'tgan" },
  { value: "today", label: "Bugun" },
  { value: "week", label: "7 kun ichida" },
  { value: "none", label: "Muddatsiz" },
] as const;

function Vazifalar() {
  const qc = useQueryClient();
  const [activeClient] = useActiveClient();
  const [status, setStatus] = useState<string>("pending");
  const [due, setDue] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);

  const tasks = useQuery({
    queryKey: ["tasks"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("*, leads(name), clients(name), deals(title)").order("due_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data;
    },
  });
  const leads = useQuery({ queryKey: ["leads-min"], queryFn: async () => (await supabase.from("leads").select("id,name").order("created_at", { ascending: false })).data ?? [] });
  const clients = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const deals = useQuery({ queryKey: ["deals-min"], queryFn: async () => (await supabase.from("deals").select("id,title").order("created_at", { ascending: false })).data ?? [] });
  const refresh = () => qc.invalidateQueries({ queryKey: ["tasks"] });

  const add = useMutation({
    mutationFn: async () => {
      if (!form.title.trim()) throw new Error("Vazifa nomini kiriting");
      const { error } = await supabase.from("tasks").insert({
        title: form.title.trim(), description: form.description.trim() || null, due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        priority: form.priority, assigned_to: form.assigned_to.trim() || null, lead_id: form.lead_id || null, client_id: form.client_id || null, deal_id: form.deal_id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setOpen(false); setForm(empty); toast.success("Vazifa qo'shildi"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => { const { error } = await supabase.from("tasks").update({ status: done ? "done" : "pending" }).eq("id", id); if (error) throw error; },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("tasks").delete().eq("id", id); if (error) throw error; },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(startToday.getTime() + 86400000);
  const week = new Date(startToday.getTime() + 7 * 86400000);
  const rows = (tasks.data ?? []).filter((t) => {
    if (activeClient && t.client_id !== activeClient) return false;
    if (status !== "all" && t.status !== status) return false;
    const d = t.due_at ? new Date(t.due_at) : null;
    if (due === "none") return !d;
    if (due === "overdue") return !!d && d < now && t.status !== "done";
    if (due === "today") return !!d && d >= startToday && d < endToday;
    if (due === "week") return !!d && d >= startToday && d < week;
    return true;
  });

  const relSelect = (label: string, key: "lead_id" | "client_id" | "deal_id", items: { id: string; name: string }[]) => (
    <div><Label>{label}</Label>
      <Select value={form[key] || "none"} onValueChange={(v) => setForm({ ...form, [key]: v === "none" ? "" : v })}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="none">—</SelectItem>{items.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <AppShell title="Vazifalar" actions={<Button variant="hero" onClick={() => setOpen(true)}><Plus /> Vazifa qo'shish</Button>}>
      <div className="mb-4 flex flex-wrap gap-2">
        {[{ value: "all", label: "Hammasi" }, ...TASK_STATUSES].map((s) => (
          <button key={s.value} onClick={() => setStatus(s.value)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${status === s.value ? "bg-ink text-ink-foreground" : "bg-card border"}`}>{s.label}</button>
        ))}
        <Select value={due} onValueChange={setDue}>
          <SelectTrigger className="ml-auto w-48 bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>{DUE_FILTERS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {tasks.isLoading && <p className="text-muted-foreground">Yuklanmoqda…</p>}
      {tasks.isError && <div className="rounded-2xl border bg-card p-6 text-destructive">Vazifalarni yuklab bo'lmadi: {(tasks.error as Error).message}</div>}
      {tasks.isSuccess && (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="p-3">Vazifa</th><th className="p-3">Bog'liq</th><th className="p-3">Muddat</th><th className="p-3">Ustuvorlik</th><th className="p-3">Mas'ul</th><th /></tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">Vazifalar yo'q</td></tr>}
              {rows.map((t) => {
                const overdue = t.due_at && new Date(t.due_at) < now && t.status !== "done";
                return (
                  <tr key={t.id} className="border-t">
                    <td className="p-3">
                      <p className={`font-semibold ${t.status === "done" ? "line-through opacity-60" : ""}`}>{t.title}</p>
                      {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                    </td>
                    <td className="p-3 text-xs">{[t.leads?.name, t.clients?.name, t.deals?.title].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={`p-3 text-xs ${overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{t.due_at ? new Date(t.due_at).toLocaleString("uz-UZ") : "—"}</td>
                    <td className="p-3 text-xs">{priorityLabel(t.priority)}</td>
                    <td className="p-3 text-xs">{t.assigned_to ?? "—"}</td>
                    <td className="p-3 whitespace-nowrap">
                      <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: t.id, done: t.status !== "done" })}>
                        {t.status === "done" ? <><RotateCcw /> Kutilmoqda</> : <><Check /> Bajarildi</>}
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => del.mutate(t.id)}><Trash2 /></Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi vazifa</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Vazifa</Label><Input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><Label>Tavsif</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Muddat</Label><Input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} /></div>
              <div><Label>Ustuvorlik</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v as TaskPriority })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TASK_PRIORITIES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Mas'ul</Label><AssigneeSelect value={form.assigned_to} onChange={(v) => setForm({ ...form, assigned_to: v })} /></div>
            <div className="grid grid-cols-3 gap-3">
              {relSelect("Lid", "lead_id", leads.data ?? [])}
              {relSelect("Mijoz", "client_id", clients.data ?? [])}
              {relSelect("Bitim", "deal_id", (deals.data ?? []).map((d) => ({ id: d.id, name: d.title })))}
            </div>
          </div>
          <DialogFooter><Button variant="hero" disabled={!form.title.trim() || add.isPending} onClick={() => add.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
