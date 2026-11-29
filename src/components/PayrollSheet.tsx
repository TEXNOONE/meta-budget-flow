import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import type React from "react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, CURRENCIES, Pick, Table, errMsg, useBranches, useRate } from "@/components/erp";
import { fmtMoney } from "@/lib/brand";
import { monthRange, payroll, payrollBalance, thisMonth } from "@/lib/erp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function PayrollSheet({ embedded }: { embedded?: boolean }) {
  const me = useMe().data;
  const qc = useQueryClient();
  const branches = useBranches();
  const [month, setMonth] = useState(thisMonth());
  const emps = useQuery({ queryKey: ["employees"], queryFn: async () => (await supabase.from("employees").select("*").order("is_owner", { ascending: false }).order("name")).data ?? [] });
  const ts = useQuery({ queryKey: ["timesheets", month], queryFn: async () => (await supabase.from("timesheets").select("*").eq("month", month)).data ?? [] });
  const rate = useRate().data ?? 12800;
  const { startDate, endDate } = monthRange(month);
  const paid = useQuery({ queryKey: ["cash_docs", "payouts", month], queryFn: async () => (await supabase.from("cash_docs").select("employee_id, kind, currency, amount").eq("category", "ish haqi").not("employee_id", "is", null).gte("date", startDate).lt("date", endDate)).data ?? [] });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", position: "", branch: "", rate: "", currency: "UZS" });
  const [edit, setEdit] = useState<Record<string, { days: string; bonus: string; deduction: string }>>({});
  const canWrite = me?.role === "owner" || me?.role === "accountant";
  const addEmp = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Ismini kiriting");
      const { error } = await supabase.from("employees").insert({ name: f.name.trim(), position: f.position || null, branch_id: f.branch || null, daily_rate: Number(f.rate || 0), currency: f.currency });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); setOpen(false); toast.success("Xodim qo'shildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const saveTs = useMutation({
    mutationFn: async (empId: string) => {
      const v = edit[empId]; if (!v) return;
      const row = { days_worked: Number(v.days || 0), bonus: Number(v.bonus || 0), deduction: Number(v.deduction || 0) };
      const ex = (ts.data ?? []).find((t) => t.employee_id === empId);
      const { error } = ex ? await supabase.from("timesheets").update(row).eq("id", ex.id) : await supabase.from("timesheets").insert({ ...row, employee_id: empId, month });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["timesheets"] }); toast.success("Tabel saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const delEmp = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("employees").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const rows = emps.data ?? [];
  const totals: Record<string, number> = {};
  return (
    <Shell embedded={embedded} actions={<>
      <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
      <span className="text-xs text-muted-foreground">Xodimlar «Xodimlar va rollar» bo'limidan avtomatik qo'shiladi</span>
    </>}>
      <p className="mb-4 text-sm text-muted-foreground">Kassadan «ish haqi» kategoriyasida xodimga berilgan pul shu oyning «Berilgan» ustuniga avtomatik yoziladi. Qoldiq musbat bo'lsa — xodim haqdor, manfiy bo'lsa — xodim qarzdor.</p>
      <Table head={["Xodim", "Filial", "Kunlik stavka", "Ishlagan kun", "Bonus / KPI", "Ushlanma", "Hisoblangan", "Berilgan", "Qoldiq", ""]} empty={rows.length === 0}>
        {rows.map((e) => {
          const t = (ts.data ?? []).find((x) => x.employee_id === e.id);
          const v = edit[e.id] ?? { days: String(t?.days_worked ?? ""), bonus: String(t?.bonus ?? ""), deduction: String(t?.deduction ?? "") };
          const sum = payroll(Number(e.daily_rate), Number(v.days || 0), Number(v.bonus || 0), Number(v.deduction || 0));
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
              <td className="p-3">{fmtMoney(Number(e.daily_rate), e.currency)}</td>
              <td className="p-3"><Input disabled={!canWrite} type="number" className="h-8 w-20" value={v.days} onChange={(x) => set("days", x.target.value)} /></td>
              <td className="p-3"><Input disabled={!canWrite} type="number" className="h-8 w-28" value={v.bonus} onChange={(x) => set("bonus", x.target.value)} /></td>
              <td className="p-3"><Input disabled={!canWrite} type="number" className="h-8 w-28" value={v.deduction} onChange={(x) => set("deduction", x.target.value)} /></td>
              <td className="p-3 font-semibold">{fmtMoney(sum, e.currency)}</td>
              <td className="p-3">{fmtMoney(given, e.currency)}</td>
              <td className={`p-3 font-semibold ${bal < 0 ? "text-destructive" : ""}`}>{fmtMoney(bal, e.currency)}<p className="text-xs font-normal text-muted-foreground">{bal > 0 ? "haqdor" : bal < 0 ? "qarzdor" : "hisob-kitob yopiq"}</p></td>
              <td className="p-3 whitespace-nowrap">
                {canWrite && edit[e.id] && <Button size="sm" variant="ink" onClick={() => saveTs.mutate(e.id)}>Saqlash</Button>}
                {me?.isOwner && !e.is_owner && <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && delEmp.mutate(e.id)}><Trash2 /></Button>}
              </td>
            </tr>
          );
        })}
      </Table>
      <p className="mt-4 text-right font-semibold">Jami oylik fondi: {Object.entries(totals).map(([c, v]) => fmtMoney(v, c)).join(" + ") || "—"}</p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi xodim</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label>Ism familiya</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Lavozim</Label><Input value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></div>
            <div><Label>Filial</Label><BranchPick value={f.branch} onChange={(v) => setF({ ...f, branch: v })} className="w-full" /></div>
            <div><Label>Kunlik stavka</Label><Input type="number" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>
            <div><Label>Valyuta</Label><Pick value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={CURRENCIES} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={addEmp.isPending} onClick={() => addEmp.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.payroll} /></div>
    </Shell>
  );
}

function Shell({ embedded, actions, children }: { embedded?: boolean | undefined; actions: React.ReactNode; children: React.ReactNode }) {
  if (embedded) return <><div className="mb-4 flex flex-wrap items-center gap-3">{actions}</div>{children}</>;
  return <AppShell title="Ish haqi tabeli" roles={["owner", "seo", "accountant"]} actions={actions}>{children}</AppShell>;
}
