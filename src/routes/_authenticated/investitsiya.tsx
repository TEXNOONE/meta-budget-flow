import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { FinancialLoadError } from "@/components/FinancialLoadError";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { LoadError, Panel, Table, allRows, errMsg, useRate } from "@/components/erp";
import { tashkentToday } from "@/lib/purchase";
import { toUSD } from "@/lib/erp";
import { depositQuery } from "@/lib/deposit";
import { fmtMoney, fmtUSD, fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/investitsiya")({
  head: () => ({ meta: [{ title: "Investitsiya va depozit — MTG" }, { name: "description", content: "Ishga kiritilgan kapital, aylanmadagi depozit va sarflar." }, { property: "og:title", content: "Investitsiya va depozit — MTG" }, { property: "og:description", content: "Kiritilgan sarmoya va haqiqiy depozit alohida hisobda." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(depositQuery); },
  component: Page,
  errorComponent: FinancialLoadError,
  notFoundComponent: () => <p>Investitsiya hisoboti topilmadi.</p>,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const rate = useRate().data ?? 12800;
  const deposit = useSuspenseQuery(depositQuery);
  const list = useQuery({ queryKey: ["investments"], queryFn: () => allRows((a, b) => supabase.from("investments").select("*").eq("kind", "in").order("date", { ascending: false }).order("id").range(a, b)) });
  const spends = useQuery({ queryKey: ["cash_docs", "inv-spend"], queryFn: () => allRows((a, b) => supabase.from("cash_docs").select("*").eq("kind", "out").eq("category", "investitsiya").order("date", { ascending: false }).order("number").range(a, b)) });
  const [f, setF] = useState({ amount: "", note: "", date: tashkentToday() });
  const add = useMutation({
    mutationFn: async () => { const a = Number(f.amount); if (!(a > 0)) throw new Error("Summani kiriting"); const { error } = await supabase.from("investments").insert({ kind: "in", amount_usd: a, note: f.note || null, date: f.date }); if (error) throw error; },
    onSuccess: () => { setF({ ...f, amount: "", note: "" }); qc.invalidateQueries(); toast.success("Saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("investments").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries(),
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = list.data ?? [];
  const invested = rows.reduce((s, r) => s + Number(r.amount_usd), 0);
  const spent = (spends.data ?? []).reduce((s, d) => s + toUSD(Number(d.amount), d.currency, rate), 0);
  return (
    <AppShell title="Investitsiya va depozit" roles={["owner", "seo"]}>
      <LoadError queries={[list, spends]} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat accent label="Kiritilgan investitsiya" value={fmtUSD(invested)} />
        <Stat label="Jihoz va boshqa sarflar" value={fmtUSD(spent)} />
        <Stat label="Depozit (so'm)" value={fmtUZS(Number(deposit.data?.uzs ?? 0))} />
        <Stat label="Depozit ($)" value={fmtUSD(Number(deposit.data?.usd ?? 0))} />
      </div>
      <Panel title="Sarmoya kiritish">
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
            <td className="p-3">{me?.isOwner && <Button size="icon" variant="ghost" onClick={() => confirm("Sarmoya o'chirilsinmi? Shu summa depozitdan ham ayiriladi.") && del.mutate(r.id)}><Trash2 /></Button>}</td>
          </tr>
        ))}
      </Table></div>
      <div className="mt-6"><h2 className="mb-3 font-display text-lg font-bold">Depozitdan sarflar</h2><Table head={["Sana", "Summa", "Izoh"]} empty={(spends.data ?? []).length === 0}>
        {(spends.data ?? []).map((d) => (
          <tr key={d.id} className="border-t"><td className="p-3 text-xs">{d.date}</td><td className="p-3 font-semibold">{fmtMoney(Number(d.amount), d.currency)}</td><td className="p-3 text-xs text-muted-foreground">{d.note ?? "—"}</td></tr>
        ))}
      </Table></div>
    </AppShell>
  );
}
