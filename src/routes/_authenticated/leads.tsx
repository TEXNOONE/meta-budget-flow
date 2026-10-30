import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Plus, Trash2, Phone } from "lucide-react";
import { toast } from "sonner";
import { useActiveClient } from "@/lib/account";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { importMetaLeads } from "@/lib/meta.functions";
import { useMetaStatus } from "@/hooks/use-ad-account";
import { LEAD_STATUSES, statusLabel, fmtMoney, type LeadStatus } from "@/lib/brand";
import { stageLabel } from "@/lib/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/leads")({
  head: () => ({ meta: [{ title: "Lidlar oqimi — Targetly" }] }),
  component: Leads,
});

function Leads() {
  const qc = useQueryClient();
  const [activeClient] = useActiveClient();
  const meta = useMetaStatus();
  const importFn = useServerFn(importMetaLeads);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", campaign: "", client_id: "" });

  const leads = useQuery({
    queryKey: ["leads"],
    queryFn: async () => (await supabase.from("leads").select("*, clients(name)").order("created_at", { ascending: false })).data ?? [],
  });
  const clients = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const deals = useQuery({ queryKey: ["deals"], queryFn: async () => (await supabase.from("deals").select("*, leads(name), clients(name)").order("created_at", { ascending: false })).data ?? [] });

  const refresh = () => { qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["leads-summary"] }); };
  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: LeadStatus }) => { const { error } = await supabase.from("leads").update({ status }).eq("id", id); if (error) throw error; },
    onSuccess: refresh,
  });
  const setClient = useMutation({
    mutationFn: async ({ id, client_id }: { id: string; client_id: string | null }) => { const { error } = await supabase.from("leads").update({ client_id }).eq("id", id); if (error) throw error; },
    onSuccess: refresh,
  });
  const del = useMutation({ mutationFn: async (id: string) => { await supabase.from("leads").delete().eq("id", id); }, onSuccess: refresh });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("leads").insert({ name: form.name, phone: form.phone || null, campaign: form.campaign || null, client_id: form.client_id || null });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setOpen(false); setForm({ name: "", phone: "", campaign: "", client_id: "" }); toast.success("Lid qo'shildi"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const imp = useMutation({
    mutationFn: () => importFn(),
    onSuccess: (r) => { refresh(); toast.success(`${r.imported} ta lid tekshirildi`); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (leads.data ?? []).filter((l) => (!activeClient || l.client_id === activeClient) && (filter === "all" || l.status === filter) && (!search || `${l.name} ${l.phone ?? ""} ${l.campaign ?? ""}`.toLowerCase().includes(search.toLowerCase())));

  return (
    <AppShell
      title="Lidlar oqimi"
      actions={
        <>
          {meta.data?.connected && <Button variant="outline" onClick={() => imp.mutate()} disabled={imp.isPending}><Download /> {imp.isPending ? "Olinmoqda…" : "Meta'dan olish"}</Button>}
          <Button variant="hero" onClick={() => setOpen(true)}><Plus /> Lid qo'shish</Button>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {[{ value: "all", label: "Hammasi" }, ...LEAD_STATUSES].map((s) => {
          const n = s.value === "all" ? leads.data?.length : leads.data?.filter((l) => l.status === s.value).length;
          return (
            <button key={s.value} onClick={() => setFilter(s.value)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${filter === s.value ? "bg-ink text-ink-foreground" : "bg-card border"}`}>
              {s.label} <span className="opacity-60">{n ?? 0}</span>
            </button>
          );
        })}
        <Input placeholder="Qidirish…" value={search} onChange={(e) => setSearch(e.target.value)} className="ml-auto w-56 bg-card" />
      </div>
      <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Lid</th><th className="p-3">Kampaniya</th><th className="p-3">Mijoz</th><th className="p-3">Holat</th><th className="p-3">Sana</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-muted-foreground">Lidlar hali yo'q</td></tr>}
            {rows.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="p-3">
                  <p className="font-semibold">{l.name}</p>
                  {l.phone && <a href={`tel:${l.phone}`} className="flex items-center gap-1 text-xs text-primary"><Phone className="size-3" />{l.phone}</a>}
                </td>
                <td className="p-3 text-xs">{l.campaign ?? "—"}<p className="text-muted-foreground">{l.source === "meta" ? "Meta" : "Qo'lda"}</p></td>
                <td className="p-3">
                  <Select value={l.client_id ?? "none"} onValueChange={(v) => setClient.mutate({ id: l.id, client_id: v === "none" ? null : v })}>
                    <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">—</SelectItem>
                      {clients.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </td>
                <td className="p-3">
                  <Select value={l.status} onValueChange={(v) => setStatus.mutate({ id: l.id, status: v as LeadStatus })}>
                    <SelectTrigger className="h-8 w-36"><SelectValue>{statusLabel(l.status)}</SelectValue></SelectTrigger>
                    <SelectContent>{LEAD_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                  </Select>
                  {(() => { const d = deals.data?.find((x) => x.lead_id === l.id); return d ? <p className="mt-1 text-xs text-muted-foreground">Bitim: {stageLabel(d.stage)} · {fmtMoney(Number(d.value), d.currency)}</p> : null; })()}
                </td>
                <td className="p-3 text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString("uz-UZ")}</td>
                <td className="p-3"><Button size="icon" variant="ghost" onClick={() => del.mutate(l.id)}><Trash2 /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi lid</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Ism</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Telefon</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+998" /></div>
            <div><Label>Kampaniya</Label><Input value={form.campaign} onChange={(e) => setForm({ ...form, campaign: e.target.value })} /></div>
            <div><Label>Mijoz</Label>
              <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
                <SelectContent>{clients.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button variant="hero" disabled={!form.name || add.isPending} onClick={() => add.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
