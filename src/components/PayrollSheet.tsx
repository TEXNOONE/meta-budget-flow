import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import type React from "react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { LoadError, Table, allRows, errMsg, rowsOf, useBranches, useRate } from "@/components/erp";
import { fmtMoney } from "@/lib/brand";
import { monthRange, payroll, payrollBalance, thisMonth } from "@/lib/erp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Draft = { rate: string; days: string; bonus: string; deduction: string };
const daysIn = (m: string) => { const [y = 2026, mo = 1] = m.split("-").map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };

export function PayrollSheet({ embedded }: { embedded?: boolean }) {
  const me = useMe().data;
  const qc = useQueryClient();
  const branches = useBranches();
  const [month, setMonth] = useState(thisMonth());
  const emps = useQuery({ queryKey: ["employees"], queryFn: async () => rowsOf(await supabase.from("employees").select("*").order("is_owner", { ascending: false }).order("name")) });
  const ts = useQuery({ queryKey: ["timesheets", month], queryFn: async () => rowsOf(await supabase.from("timesheets").select("*").eq("month", month)) });
  const rate = useRate().data ?? 12800;
  const { startDate, endDate } = monthRange(month);
  const paid = useQuery({ queryKey: ["cash_docs", "payouts", month], queryFn: () => allRows((a, b) => supabase.from("cash_docs").select("employee_id, kind, currency, amount").eq("category", "ish haqi").not("employee_id", "is", null).gte("date", startDate).lt("date", endDate).order("number").range(a, b)) });
  const [edit, setEdit] = useState<Record<string, Draft>>({});
  const canWrite = me?.role === "owner" || me?.role === "accountant";
  const pickMonth = (m: string) => { if (!m) return; if (Object.keys(edit).length && !confirm("Saqlanmagan o'zgarishlar bor. Boshqa oyga o'tilsinmi?")) return; setEdit({}); setMonth(m); };
  const saveTs = useMutation({
    mutationFn: async (empId: string) => {
      const v = edit[empId], e = (emps.data ?? []).find((x) => x.id === empId); if (!v || !e) return;
      const n = { rate: Number(v.rate || 0), days: Number(v.days || 0), bonus: Number(v.bonus || 0), deduction: Number(v.deduction || 0) };
      if (Object.values(n).some((x) => !(x >= 0) || !Number.isFinite(x))) throw new Error("Son noto'g'ri: manfiy bo'lmasin");
      if (n.days > daysIn(month)) throw new Error(`Bu oyda ${daysIn(month)} kun bor`);
      const ex = (ts.data ?? []).find((t) => t.employee_id === empId);
      const rateChanged = me?.isOwner && n.rate !== Number(ex?.daily_rate ?? e.daily_rate);
      // The rate for the future changes only from the current month on; an old month keeps its own.
      if (rateChanged && month >= thisMonth()) { const { error } = await supabase.from("employees").update({ daily_rate: n.rate }).eq("id", empId).select("id").single(); if (error) throw error; }
      const row = { days_worked: n.days, bonus: n.bonus, deduction: n.deduction, ...(rateChanged ? { daily_rate: n.rate } : {}) };
      const { error } = ex ? await supabase.from("timesheets").update(row).eq("id", ex.id).select("id").single() : await supabase.from("timesheets").insert({ ...row, employee_id: empId, month });
      if (error) throw error;
    },
    onSuccess: async (_r, id) => { await Promise.all([qc.invalidateQueries({ queryKey: ["timesheets"] }), qc.invalidateQueries({ queryKey: ["employees"] }), qc.invalidateQueries({ queryKey: ["report-all"] })]); setEdit(({ [id]: _x, ...rest }) => rest); toast.success("Tabel saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const archive = useMutation({
    mutationFn: async (x: { id: string; archived: boolean }) => { const { error } = await supabase.from("employees").update({ archived: x.archived }).eq("id", x.id).select("id").single(); if (error) throw error; },
    onSuccess: (_r, x) => { qc.invalidateQueries({ queryKey: ["employees"] }); toast.success(x.archived ? "Arxivga olindi. Eski oylardagi ish haqi saqlanib qoldi" : "Qaytarildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const [old, setOld] = useState(false);
  const busyIds = new Set([...(ts.data ?? []), ...(paid.data ?? [])].map((x) => x.employee_id));
  // Former staff stay visible in the months they worked or were paid in.
  const rows = (emps.data ?? []).filter((e) => !e.archived || old || busyIds.has(e.id));
  const totals: Record<string, number> = {};
  return (
    <Shell embedded={embedded} actions={<>
      <Input type="month" value={month} onChange={(e) => pickMonth(e.target.value)} className="w-44" />
      <span className="text-xs text-muted-foreground">Xodimlar «Xodimlar va rollar» bo'limidan avtomatik qo'shiladi</span>
      {(emps.data ?? []).some((e) => e.archived) && <Button size="sm" variant="outline" onClick={() => setOld(!old)}>{old ? "Arxivni yashirish" : "Arxivdagilar"}</Button>}
    </>}>
      <p className="mb-4 text-sm text-muted-foreground">Kassadan «ish haqi» kategoriyasida xodimga berilgan pul shu oyning «Berilgan» ustuniga avtomatik yoziladi. Qoldiq musbat bo'lsa — xodim haqdor, manfiy bo'lsa — xodim qarzdor.</p>
      <LoadError queries={[emps, ts, paid]} />
      <Table head={["Xodim", "Filial", "Kunlik stavka", "Ishlagan kun", "Bonus / KPI", "Ushlanma", "Hisoblangan", "Berilgan", "Qoldiq", ""]} empty={rows.length === 0}>
        {rows.map((e) => {
          const t = (ts.data ?? []).find((x) => x.employee_id === e.id);
          const v = edit[e.id] ?? { rate: String(t?.daily_rate ?? e.daily_rate ?? ""), days: String(t?.days_worked ?? ""), bonus: String(t?.bonus ?? ""), deduction: String(t?.deduction ?? "") };
          const sum = payroll(Number(v.rate || 0), Number(v.days || 0), Number(v.bonus || 0), Number(v.deduction || 0));
          totals[e.currency] = (totals[e.currency] ?? 0) + sum;
          const given = (paid.data ?? []).filter((d) => d.employee_id === e.id).reduce((a, d) => {
            const v2 = Number(d.amount) * (d.kind === "out" ? 1 : -1);
            return a + (d.currency === e.currency ? v2 : e.currency === "USD" ? v2 / rate : v2 * rate);
          }, 0);
          const bal = payrollBalance(sum, given);
          const set = (k: keyof typeof v, val: string) => setEdit({ ...edit, [e.id]: { ...v, [k]: val } });
          return (
            <tr key={e.id} className="border-t">
              <td className="p-3"><p className="font-semibold">{e.name}</p><p className={`text-xs ${e.is_owner ? "font-semibold text-primary" : "text-muted-foreground"}`}>{e.position ?? ""}</p></td>
              <td className="p-3 text-xs">{e.branch_id ? bName.get(e.branch_id) : "—"}</td>
              <td className="p-3">{me?.isOwner ? <Input type="number" min={0} aria-label={`${e.name}: kunlik stavka`} className="h-8 w-28" value={v.rate} onChange={(x) => set("rate", x.target.value)} /> : fmtMoney(Number(v.rate || 0), e.currency)}{Number(v.rate || 0) === 0 && <p className="mt-1 text-xs text-destructive">Stavka kiritilmagan</p>}</td>
              <td className="p-3"><Input disabled={!canWrite} type="number" min={0} className="h-8 w-20" aria-label={`${e.name}: ishlagan kun`} value={v.days} onChange={(x) => set("days", x.target.value)} /></td>
              <td className="p-3"><Input disabled={!canWrite} type="number" min={0} className="h-8 w-28" aria-label={`${e.name}: bonus`} value={v.bonus} onChange={(x) => set("bonus", x.target.value)} /></td>
              <td className="p-3"><Input disabled={!canWrite} type="number" min={0} className="h-8 w-28" aria-label={`${e.name}: ushlanma`} value={v.deduction} onChange={(x) => set("deduction", x.target.value)} /></td>
              <td className="p-3 font-semibold">{fmtMoney(sum, e.currency)}</td>
              <td className="p-3">{fmtMoney(given, e.currency)}</td>
              <td className={`p-3 font-semibold ${bal < 0 ? "text-destructive" : ""}`}>{fmtMoney(bal, e.currency)}<p className="text-xs font-normal text-muted-foreground">{bal > 0 ? "haqdor" : bal < 0 ? "qarzdor" : "hisob-kitob yopiq"}</p></td>
              <td className="p-3 whitespace-nowrap">
                {canWrite && edit[e.id] && <Button size="sm" variant="ink" disabled={saveTs.isPending} onClick={() => saveTs.mutate(e.id)}>Saqlash</Button>}
                {me?.isOwner && !e.is_owner && (e.archived ? <Button size="sm" variant="ghost" onClick={() => archive.mutate({ id: e.id, archived: false })}>Qaytarish</Button> : <Button size="icon" variant="ghost" aria-label={`${e.name}: arxivga olish`} title="Arxivga olish" onClick={() => confirm(`${e.name} arxivga olinsinmi? Eski oylardagi ish haqi saqlanadi.`) && archive.mutate({ id: e.id, archived: true })}><Archive /></Button>)}
              </td>
            </tr>
          );
        })}
      </Table>
      <p className="mt-4 text-right font-semibold">Jami oylik fondi: {Object.entries(totals).map(([c, v]) => fmtMoney(v, c)).join(" + ") || "—"}</p>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.payroll} /></div>
    </Shell>
  );
}

function Shell({ embedded, actions, children }: { embedded?: boolean | undefined; actions: React.ReactNode; children: React.ReactNode }) {
  if (embedded) return <><div className="mb-4 flex flex-wrap items-center gap-3">{actions}</div>{children}</>;
  return <AppShell title="Ish haqi tabeli" roles={["owner", "seo", "accountant"]} actions={actions}>{children}</AppShell>;
}
