import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Copy } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney, LEAD_STATUSES } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/clients")({
  head: () => ({ meta: [{ title: "Mijozlar va hisobotlar — Targetly" }] }),
  component: Clients,
});

const empty = { name: "", phone: "", niche: "", monthly_budget: "", notes: "" };

function Clients() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const clients = useQuery({ queryKey: ["clients-full"], queryFn: async () => (await supabase.from("clients").select("*").order("created_at", { ascending: false })).data ?? [] });
  const leads = useQuery({ queryKey: ["leads"], queryFn: async () => (await supabase.from("leads").select("*, clients(name)").order("created_at", { ascending: false })).data ?? [] });
  const deals = useQuery({ queryKey: ["deals"], queryFn: async () => (await supabase.from("deals").select("*, leads(name), clients(name)").order("created_at", { ascending: false })).data ?? [] });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["clients-full"] }); qc.invalidateQueries({ queryKey: ["clients"] }); };

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("clients").insert({ name: form.name, phone: form.phone || null, niche: form.niche || null, monthly_budget: Number(form.monthly_budget) || 0, notes: form.notes || null });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setOpen(false); setForm(empty); toast.success("Mijoz qo'shildi"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({ mutationFn: async (id: string) => { await supabase.from("clients").delete().eq("id", id); }, onSuccess: refresh });

  const report = (c: { id: string; name: string; monthly_budget: number }) => {
    const ls = leads.data?.filter((l) => l.client_id === c.id) ?? [];
    const lines = [
      `📊 Hisobot: ${c.name}`,
      `Oylik byudjet: ${fmtMoney(c.monthly_budget)}`,
      `Jami lidlar: ${ls.length}`,
      ...LEAD_STATUSES.map((s) => `• ${s.label}: ${ls.filter((l) => l.status === s.value).length}`),
      ls.length ? `Taxminiy CPL: ${fmtMoney(c.monthly_budget / ls.length)}` : "",
    ].filter(Boolean);
    navigator.clipboard.writeText(lines.join("\n"));
    toast.success("Hisobot nusxalandi — mijozga yuboring");
  };

  return (
    <AppShell title="Mijozlar va hisobotlar" actions={<Button variant="hero" onClick={() => setOpen(true)}><Plus /> Mijoz qo'shish</Button>}>
      {clients.data?.length === 0 && <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-muted-foreground">Hali mijozlar yo'q. Birinchisini qo'shing.</div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {clients.data?.map((c) => {
          const ls = leads.data?.filter((l) => l.client_id === c.id) ?? [];
          const won = ls.filter((l) => l.status === "won").length;
          return (
            <div key={c.id} className="rounded-2xl border bg-card p-6 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-xl font-bold">{c.name}</h3>
                  <p className="text-sm text-muted-foreground">{c.niche ?? "—"} {c.phone && `· ${c.phone}`}</p>
                </div>
                <Button size="icon" variant="ghost" onClick={() => del.mutate(c.id)}><Trash2 /></Button>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center">
                <div><p className="font-display text-lg font-bold">{fmtMoney(Number(c.monthly_budget))}</p><p className="text-xs text-muted-foreground">Oylik byudjet</p></div>
                <div><p className="font-display text-lg font-bold">{ls.length}</p><p className="text-xs text-muted-foreground">Lidlar</p></div>
                <div><p className="font-display text-lg font-bold text-primary">{won}</p><p className="text-xs text-muted-foreground">Sotuv</p></div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">CPL: {ls.length ? fmtMoney(Number(c.monthly_budget) / ls.length) : "—"}</p>
              {(() => { const ds = deals.data?.filter((d) => d.client_id === c.id) ?? []; if (!ds.length) return null; const won = ds.filter((d) => d.stage === "won").reduce((a, d) => a + Number(d.value), 0); return <p className="mt-1 text-xs text-muted-foreground">Bitimlar: {ds.length} · Yutilgan bitimlar qiymati: {fmtMoney(won)}</p>; })()}
              {c.notes && <p className="mt-2 text-sm">{c.notes}</p>}
              <Button variant="ink" className="mt-4 w-full" onClick={() => report({ id: c.id, name: c.name, monthly_budget: Number(c.monthly_budget) })}><Copy /> Hisobotni nusxalash</Button>
            </div>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi mijoz</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nomi</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Telefon</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label>Soha</Label><Input value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} /></div>
            </div>
            <div><Label>Oylik byudjet (USD)</Label><Input type="number" value={form.monthly_budget} onChange={(e) => setForm({ ...form, monthly_budget: e.target.value })} /></div>
            <div><Label>Izoh</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={!form.name || add.isPending} onClick={() => add.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
