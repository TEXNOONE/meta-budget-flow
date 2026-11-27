import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Panel, Table, errMsg, useRate } from "@/components/erp";
import { toUSD } from "@/lib/erp";
import { fmtMoney, fmtUSD } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/investitsiya")({
  head: () => ({ meta: [{ title: "Investitsiya — MTG" }, { name: "description", content: "Ishga kiritilgan sarmoya va jihozlarga sarf." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const rate = useRate().data ?? 12800;
  const list = useQuery({ queryKey: ["investments"], queryFn: async () => (await supabase.from("investments").select("*").eq("kind", "in").order("date", { ascending: false })).data ?? [] });
  const spends = useQuery({ queryKey: ["cash_docs", "inv-spend"], queryFn: async () => (await supabase.from("cash_docs").select("*").eq("kind", "out").eq("category", "investitsiya").order("date", { ascending: false })).data ?? [] });
  const [f, setF] = useState({ amount: "", note: "", date: new Date().toISOString().slice(0, 10) });
  const add = useMutation({
    mutationFn: async () => { const a = Number(f.amount); if (!(a > 0)) throw new Error("Summani kiriting"); const { error } = await supabase.from("investments").insert({ kind: "in", amount_usd: a, note: f.note || null, date: f.date }); if (error) throw error; },
    onSuccess: () => { setF({ ...f, amount: "", note: "" }); qc.invalidateQueries(); toast.success("Saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("investments").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["investments"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = list.data ?? [];
  const invested = rows.reduce((s, r) => s + Number(r.amount_usd), 0);
  const spent = (spends.data ?? []).reduce((s, d) => s + toUSD(Number(d.amount), d.currency, rate), 0);
  return (
    <AppShell title="Investitsiya" roles={["owner", "seo"]}>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat accent label="Kiritilgan investitsiya" value={fmtUSD(invested)} />
        <Stat label="Jihoz va boshqa sarflar" value={fmtUSD(spent)} hint="Pul oqimida «investitsiya» chiqimlari" />
        <Stat label="Qolgan investitsiya" value={fmtUSD(invested - spent)} />
      </div>
      <Panel title="Sarmoya kiritish">
        <p className="mb-3 text-sm text-muted-foreground">Kiritilgan sarmoya umumiy kassaga ($) tushadi. Jihoz va boshqa sarflarni «Pul oqimi» bo'limida «investitsiya» kategoriyasi bilan chiqim qiling.</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <div><Label>Summa ($)</Label><Input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div><Label>Sana</Label><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div><Label>Izoh</Label><Input value={f.note} placeholder="masalan: peshtaxta" onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          <div className="flex items-end"><Button variant="hero" className="w-full" disabled={add.isPending} onClick={() => add.mutate()}>Qo'shish</Button></div>
        </div>
      </Panel>
      <div className="mt-6"><h2 className="mb-3 font-display text-lg font-bold">Kiritilgan sarmoyalar</h2><Table head={["Sana", "Summa", "Izoh", ""]} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id} className="border-t">
            <td className="p-3 text-xs">{r.date}</td>
            <td className="p-3 font-semibold">{fmtUSD(Number(r.amount_usd))}</td>
            <td className="p-3 text-xs text-muted-foreground">{r.note ?? "—"}</td>
            <td className="p-3">{me?.isOwner && <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(r.id)}><Trash2 /></Button>}</td>
          </tr>
        ))}
      </Table></div>
      <div className="mt-6"><h2 className="mb-3 font-display text-lg font-bold">Investitsiyadan chiqimlar (Pul oqimidan)</h2><Table head={["Sana", "Summa", "Izoh"]} empty={(spends.data ?? []).length === 0}>
        {(spends.data ?? []).map((d) => (
          <tr key={d.id} className="border-t"><td className="p-3 text-xs">{d.date}</td><td className="p-3 font-semibold">{fmtMoney(Number(d.amount), d.currency)}</td><td className="p-3 text-xs text-muted-foreground">{d.note ?? "—"}</td></tr>
        ))}
      </Table></div>
    </AppShell>
  );
}
