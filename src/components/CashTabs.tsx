import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { notifyEvent } from "@/lib/telegram.functions";
import { Pick, Table, errMsg } from "@/components/erp";
import { CashForm, type CashCtx, type Doc } from "@/components/CashDialogs";
import { fmtMoney, fmtNum, fmtUZS } from "@/lib/brand";
import { ACCOUNT_LABEL, accountOf, addMonths, cashFlow, catLabel } from "@/lib/cash";
import { tashkentToday } from "@/lib/purchase";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const Failed = ({ e, retry }: { e: unknown; retry: () => void }) => <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(e)}</p><Button variant="outline" size="sm" onClick={retry}>Qayta urinish</Button></div>;
const MONTHS = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const mLabel = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

export function FlowTab({ ctx, central }: { ctx: CashCtx; central: Doc[] }) {
  const [mode, setMode] = useState<"ALL" | "UZS" | "USD">("ALL");
  const [end, setEnd] = useState(tashkentToday().slice(0, 7));
  const months = [...Array(6)].map((_, i) => addMonths(end, i - 5));
  const f = cashFlow(central, months, mode, ctx.rate);
  const money = (n: number) => (Math.abs(n) < 0.005 ? "—" : fmtNum(mode === "USD" ? Math.round(n * 100) / 100 : Math.round(n)));
  const row = (label: string, v: number[], cls = "") => <tr key={label} className={`border-t ${cls}`}><td className="sticky left-0 bg-card p-3">{label}</td>{v.map((x, i) => <td key={i} className="whitespace-nowrap p-3 text-right">{money(x)}</td>)}</tr>;
  const sum = (rs: { v: number[] }[]) => months.map((_, i) => rs.reduce((a, r) => a + (r.v[i] ?? 0), 0));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Pick className="w-56" value={mode} onChange={(v) => setMode(v as typeof mode)} options={[{ value: "ALL", label: "Hammasi, so'mda" }, { value: "UZS", label: "Faqat so'm hisoblari" }, { value: "USD", label: "Faqat dollar hisobi" }]} />
        <Button size="icon" variant="outline" aria-label="Oldingi oylar" onClick={() => setEnd(addMonths(end, -1))}><ChevronLeft /></Button><Button size="icon" variant="outline" aria-label="Keyingi oylar" disabled={end >= tashkentToday().slice(0, 7)} onClick={() => setEnd(addMonths(end, 1))}><ChevronRight /></Button>
        <p className="text-xs text-muted-foreground">Markaziy hisob. {mode === "ALL" && `Dollar bugungi kursda: ${fmtUZS(ctx.rate)}`}</p>
      </div>
      <Table head={[mode === "USD" ? "Dollarda" : "So'mda", ...months.map((m) => <span key={m} className="block text-right">{mLabel(m)}</span>)]}>
        {row("Oy boshida", f.opening, "font-semibold")}
        {row("Kirim", sum(f.in), "bg-emerald-50 font-semibold text-emerald-800")}{f.in.map((r) => row(`· ${catLabel(r.cat, "in")}`, r.v, "text-muted-foreground"))}
        {row("Chiqim", sum(f.out), "bg-red-50 font-semibold text-red-800")}{f.out.map((r) => row(`· ${catLabel(r.cat, "out")} `, r.v, "text-muted-foreground"))}
        {f.move.some((x) => Math.abs(x) >= 0.005) && row("Ko'chirish va ayirboshlash", f.move)}
        {row("Oy oxirida", f.closing, "bg-muted/60 font-bold")}
      </Table>
    </div>
  );
}

type Plan = Tables<"cash_plans">;
export const usePlans = (enabled: boolean) => useQuery({ queryKey: ["cash-plans"], enabled, queryFn: async () => { const { data, error } = await supabase.from("cash_plans").select("*").is("done_at", null).order("due_date"); if (error) throw error; return data; } });

function PayPlan({ p, who, onClose }: { p: Plan; who: string; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const [f, setF] = useState({ amount: String(p.amount), date: tashkentToday() });
  const pay = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc("pay_plan", { _id: p.id, _amount: Number(f.amount), _date: f.date }); if (error) throw error; notify({ data: { kind: "cash_doc", id: data } }).catch(() => {}); },
    onSuccess: () => { void qc.invalidateQueries(); toast.success("Hisobga yozildi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="grid-cols-1 sm:max-w-md">
      <DialogHeader><DialogTitle>{catLabel(p.category, p.kind)}{who && ` — ${who}`}</DialogTitle><DialogDescription>{ACCOUNT_LABEL[accountOf(p)]} hisobidan yoziladi{p.repeat === "month" && ". Keyingi oyga o'zi ko'chadi"}.</DialogDescription></DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="pp-sum">Summa ({p.currency === "USD" ? "$" : "so'm"})</Label><Input id="pp-sum" type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div><div><Label htmlFor="pp-date">Sana</Label><Input id="pp-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div></div>
      <DialogFooter><Button variant="hero" disabled={pay.isPending} onClick={() => pay.mutate()}>{p.kind === "in" ? "Pul keldi" : "To'landi"}</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function PlansTab({ ctx }: { ctx: CashCtx }) {
  const qc = useQueryClient();
  const q = usePlans(true);
  const [add, setAdd] = useState<"in" | "out" | null>(null);
  const [pay, setPay] = useState<Plan | null>(null);
  const del = useMutation({ mutationFn: async (id: string) => { const { error } = await supabase.from("cash_plans").delete().eq("id", id); if (error) throw error; }, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["cash-plans"] }); toast.success("Reja o'chirildi"); }, onError: (e) => toast.error(errMsg(e)) });
  if (q.isError) return <Failed e={q.error} retry={() => void q.refetch()} />;
  const today = tashkentToday(), soon = new Date(new Date(`${today}T00:00:00Z`).getTime() + 30 * 864e5).toISOString().slice(0, 10), rows = q.data ?? [];
  const who = (p: Plan) => ctx.suppliers.find((s) => s.id === p.supplier_id)?.name ?? ctx.employees.find((s) => s.id === p.employee_id)?.name ?? p.party ?? "";
  const uzs = (k: string) => rows.filter((p) => p.kind === k && p.due_date <= soon).reduce((a, p) => a + Number(p.amount) * (p.currency === "USD" ? ctx.rate : 1), 0);
  const have = ctx.balance.cash + ctx.balance.card + ctx.balance.usd * ctx.rate, need = uzs("out"), wait = uzs("in"), left = have + wait - need;
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2"><Button variant="hero" onClick={() => setAdd("out")}><Plus /> To'lov rejasi</Button><Button variant="outline" onClick={() => setAdd("in")}><Plus /> Kutilayotgan kirim</Button></div>
      {rows.length > 0 && <div className="mb-4 grid gap-3 text-sm sm:grid-cols-4">{([["Hozir hisobda", have, ""], ["30 kunda keladi", wait, "text-emerald-700"], ["30 kunda to'lanadi", need, "text-destructive"], ["30 kundan keyin", left, left < 0 ? "text-destructive" : ""]] as const).map(([l, v, c]) => <div key={l} className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">{l}</p><p className={`text-lg font-bold ${c}`}>{fmtUZS(v)}</p></div>)}</div>}
      {left < 0 && rows.length > 0 && <p className="mb-4 rounded-xl bg-red-100 p-3 text-sm text-red-900">Rejadagi to'lovlarga pul yetmaydi: {fmtUZS(-left)} kam.</p>}
      {q.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : <Table head={["Muddati", "Turi", "Kim", "Summa", "Hisob", "Takror", ""]} empty={!rows.length}>
        {rows.map((p) => { const late = p.due_date < today; return (
          <tr key={p.id} className="border-t">
            <td className="whitespace-nowrap p-3"><b className={late ? "text-destructive" : ""}>{p.due_date}</b><p className={`text-xs ${late ? "text-destructive" : "text-muted-foreground"}`}>{late ? "kechikdi" : p.due_date === today ? "bugun" : "kutilmoqda"}</p></td>
            <td className="p-3">{catLabel(p.category, p.kind)}{p.note && <p className="text-xs text-muted-foreground">{p.note}</p>}</td><td className="p-3">{who(p) || "—"}</td>
            <td className={`whitespace-nowrap p-3 font-semibold ${p.kind === "in" ? "text-emerald-700" : ""}`}>{p.kind === "in" ? "+" : "−"}{fmtMoney(Number(p.amount), p.currency)}</td>
            <td className="p-3 text-xs">{ACCOUNT_LABEL[accountOf(p)]}</td><td className="p-3 text-xs">{p.repeat === "month" ? "har oy" : "bir marta"}</td>
            <td className="whitespace-nowrap p-3 text-right"><Button size="sm" onClick={() => setPay(p)}>{p.kind === "in" ? "Keldi" : "To'lash"}</Button><Button size="icon" variant="ghost" aria-label="Rejani o'chirish" onClick={() => confirm("Reja o'chirilsinmi?") && del.mutate(p.id)}><Trash2 /></Button></td>
          </tr>); })}
      </Table>}
      {add && <CashForm plan kind={add} ctx={ctx} onClose={() => setAdd(null)} />}
      {pay && <PayPlan p={pay} who={who(pay)} onClose={() => setPay(null)} />}
    </div>
  );
}

type Old = { kind?: string; category?: string; currency?: string; payment?: string; amount?: number; date?: string; note?: string | null; party?: string | null };
export function LogTab({ people }: { people: Map<string, string> }) {
  const q = useQuery({ queryKey: ["cash-log"], queryFn: async () => { const { data, error } = await supabase.from("cash_docs_log").select("*").order("id", { ascending: false }).limit(200); if (error) throw error; return data; } });
  if (q.isError) return <Failed e={q.error} retry={() => void q.refetch()} />;
  const text = (o: Old) => `${o.kind === "in" ? "+" : "−"}${fmtMoney(Number(o.amount ?? 0), o.currency)} · ${catLabel(o.category ?? "", o.kind ?? "")} · ${o.date}${o.party ? ` · ${o.party}` : ""}${o.note ? ` · ${o.note}` : ""}`;
  return q.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : (
    <Table head={["Qachon", "Kim", "Hujjat", "Nima bo'ldi"]} empty={!q.data.length}>
      {q.data.map((l) => <tr key={l.id} className="border-t align-top"><td className="whitespace-nowrap p-3 text-xs">{new Date(l.at).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" })}</td><td className="p-3 text-sm">{people.get(l.by_user ?? "") ?? "—"}</td><td className="p-3 font-semibold">№{l.number}</td>
        <td className="p-3 text-sm">{l.action === "delete" ? <><b className="text-destructive">O'chirildi:</b> {text(l.old as Old)}</> : <><b>O'zgardi:</b> <span className="text-muted-foreground line-through">{text(l.old as Old)}</span><br />{text((l.new ?? {}) as Old)}</>}</td></tr>)}
    </Table>
  );
}
