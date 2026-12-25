import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { ArrowDownUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { Pick, errMsg } from "@/components/erp";
import { fmtMoney, fmtNum, fmtUZS } from "@/lib/brand";
import { ACCOUNTS, ACCOUNT_LABEL, CATEGORIES, accountFields, accountOf, catLabel, type Account } from "@/lib/cash";
import { TRANSFER } from "@/lib/erp";
import { tashkentToday } from "@/lib/purchase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type Doc = {
  id: string; number: number; kind: string; category: string; currency: string; payment: string; amount: number; date: string; created_at: string; note: string | null; party: string | null; created_by: string | null;
  branch_id: string | null; for_branch_id: string | null; supplier_id: string | null; employee_id: string | null; purchase_id: string | null; transfer_id: string | null; receipt_id: string | null; investment_id: string | null;
  who: string; place: string; // names resolved by the page
};
type Opt = { id: string; name: string };
export type CashCtx = {
  isOwner: boolean; isMgr: boolean; branchId: string | null; // branchId set = a branch till user
  suppliers: Opt[]; employees: Opt[]; branches: Opt[]; parties: string[]; balance: Record<Account, number>; rate: number; docs: Doc[];
};
const cur = (a: Account) => (a === "usd" ? "$" : "so'm");
/** Money that belongs to another document: its sum and date are fixed there. */
export const linked = (d: Doc) => !!(d.receipt_id || d.investment_id || d.transfer_id || d.purchase_id);

export function CashForm({ kind, doc, plan, ctx, onClose }: { kind: "in" | "out"; doc?: Doc; plan?: boolean; ctx: CashCtx; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const today = tashkentToday();
  const [f, setF] = useState({
    account: (doc ? accountOf(doc) : "cash") as Account, amount: doc ? String(doc.amount) : "", date: doc?.date ?? today, category: doc?.category ?? (kind === "in" ? "savdo tushumi" : "xarajat"),
    supplier: doc?.supplier_id ?? "", employee: doc?.employee_id ?? "", party: doc?.party ?? "", place: doc?.for_branch_id ?? "none", note: doc?.note ?? "", repeat: "none",
  });
  const [asked, setAsked] = useState(false);
  const set = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setAsked(false); };
  const till = !!ctx.branchId, amount = Number(f.amount);
  const cats = (CATEGORIES[kind] as readonly string[]).filter((c) => (c !== "xarid" || ctx.isMgr) && !(till && ["ish haqi", "xarid", "investitsiya"].includes(c)));
  const options = [...cats, ...(cats.includes(f.category) ? [] : [f.category])].map((c) => ({ value: c, label: catLabel(c, kind) }));
  const isSup = f.category === "xarid", isEmp = f.category === "ish haqi";
  const { currency, payment } = accountFields(f.account);
  const free = ctx.balance[f.account] + (doc && doc.kind === "out" && accountOf(doc) === f.account ? doc.amount : 0);
  const minus = !plan && !till && kind === "out" && amount > free + 0.005;
  const twin = !plan && !doc && amount > 0 ? ctx.docs.find((d) => d.kind === kind && d.category === f.category && d.currency === currency && d.amount === amount && d.date === f.date) : undefined;
  const save = useMutation({
    mutationFn: async () => {
      if (!(amount > 0)) throw new Error("Summani kiriting");
      if (!f.date) throw new Error("Sanani kiriting");
      if (!plan && f.date > today) throw new Error("Sana kelajakda bo'lmaydi. Keyin to'laydigan bo'lsangiz, \"Rejadagi to'lovlar\"ga kiriting");
      if (isSup && !f.supplier) throw new Error("Ta'minotchini tanlang");
      if (isEmp && !f.employee) throw new Error("Kimga berilganini tanlang");
      if (twin && !asked) { setAsked(true); return null; }
      const row = { kind, category: f.category, currency, payment, amount, supplier_id: isSup ? f.supplier : null, employee_id: isEmp ? f.employee : null, party: isSup || isEmp ? null : f.party.trim() || null, for_branch_id: !till && f.place !== "none" ? f.place : null, note: f.note.trim() || null };
      if (plan) { const { error } = await supabase.from("cash_plans").insert({ ...row, due_date: f.date, repeat: f.repeat, day: Number(f.date.slice(8, 10)) }); if (error) throw error; return "Reja saqlandi"; }
      if (doc) { const { error } = await supabase.from("cash_docs").update({ ...row, date: f.date }).eq("id", doc.id).select("id").single(); if (error) throw error; return "O'zgartirildi"; }
      const { data, error } = await supabase.from("cash_docs").insert({ ...row, date: f.date, branch_id: ctx.branchId }).select("id").single();
      if (error) throw error;
      notify({ data: { kind: "cash_doc", id: data.id } }).catch(() => {});
      return "Saqlandi";
    },
    onSuccess: (msg) => { if (!msg) return; void qc.invalidateQueries(); toast.success(msg); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{doc ? `№${doc.number} ni o'zgartirish` : plan ? (kind === "in" ? "Kutilayotgan kirim" : "Rejadagi to'lov") : kind === "in" ? "Kirim" : "Chiqim"}</DialogTitle>
          <DialogDescription>{plan ? "To'langunicha hisobga ta'sir qilmaydi, muddati kelganda eslatadi." : till ? "Filial kassasidan yoziladi." : "Markaziy hisobdan yoziladi."}</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Turi</Label><Pick className="w-full" value={f.category} onChange={(category) => set({ category })} options={options} /></div>
          {isSup ? <div><Label>Ta'minotchi</Label><Pick className="w-full" value={f.supplier} onChange={(supplier) => set({ supplier })} options={ctx.suppliers.map((s) => ({ value: s.id, label: s.name }))} /></div>
            : isEmp ? <div><Label>Xodim</Label><Pick className="w-full" value={f.employee} onChange={(employee) => set({ employee })} options={ctx.employees.map((s) => ({ value: s.id, label: s.name }))} /></div>
            : <div><Label htmlFor="c-party">{kind === "in" ? "Kimdan" : "Kimga"}</Label><Input id="c-party" list="c-parties" placeholder="Masalan: alif, uzum, soliq" value={f.party} onChange={(e) => set({ party: e.target.value })} /><datalist id="c-parties">{ctx.parties.map((p) => <option key={p} value={p} />)}</datalist></div>}
          {!till && <div><Label>{kind === "in" ? "Qaysi hisobga" : "Qaysi hisobdan"}</Label><Pick className="w-full" value={f.account} onChange={(v) => set({ account: v as Account })} options={ACCOUNTS} /></div>}
          <div><Label htmlFor="c-sum">Summa ({cur(f.account)})</Label><Input id="c-sum" type="number" min={0} inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />{amount >= 1000 && <p className="mt-1 text-xs text-muted-foreground">{fmtMoney(amount, currency)}</p>}</div>
          <div><Label htmlFor="c-date">{plan ? "Muddati" : "Sana"}</Label><Input id="c-date" type="date" max={plan ? undefined : today} value={f.date} onChange={(e) => set({ date: e.target.value })} /></div>
          {plan && <div><Label>Takrorlanishi</Label><Pick className="w-full" value={f.repeat} onChange={(repeat) => set({ repeat })} options={[{ value: "none", label: "Bir marta" }, { value: "month", label: "Har oy shu kuni" }]} /></div>}
          {!till && kind === "out" && <div><Label>Qaysi filial uchun</Label><Pick className="w-full" value={f.place} onChange={(place) => set({ place })} options={[{ value: "none", label: "Umumiy" }, ...ctx.branches.map((b) => ({ value: b.id, label: b.name }))]} /></div>}
          <div className="sm:col-span-2"><Label htmlFor="c-note">Izoh</Label><Input id="c-note" value={f.note} onChange={(e) => set({ note: e.target.value })} /></div>
        </div>
        {minus && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">"{ACCOUNT_LABEL[f.account]}" hisobida {fmtMoney(free, currency)} bor. Saqlansa, minusga tushadi.</p>}
        {asked && twin && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Xuddi shunday hujjat bor: <b>№{twin.number}</b>, {fmtMoney(twin.amount, twin.currency)}. Ikki marta kiritilmayaptimi?</p>}
        <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>{asked ? "Baribir saqlash" : "Saqlash"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Cash <-> card, or so'm <-> dollar at the rate actually given. */
export function TransferForm({ ctx, onClose }: { ctx: CashCtx; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const [f, setF] = useState({ from: "usd" as Account, to: "cash" as Account, amount: "", rate: String(ctx.rate || ""), date: tashkentToday(), note: "" });
  const amount = Number(f.amount), rate = Number(f.rate), swap = (f.from === "usd") !== (f.to === "usd");
  const got = !swap ? amount : f.from === "usd" ? Math.round(amount * rate) : rate > 0 ? Math.round((amount / rate) * 100) / 100 : 0;
  const save = useMutation({
    mutationFn: async () => {
      if (!(amount > 0)) throw new Error("Summani kiriting");
      if (swap && !(rate > 0)) throw new Error("Kursni kiriting");
      const { data, error } = await supabase.rpc("transfer_money", { _from: f.from, _to: f.to, _out: amount, _in: got, _date: f.date, _note: [swap ? `kurs ${fmtNum(rate)}` : "", f.note.trim()].filter(Boolean).join(", ") });
      if (error) throw error;
      notify({ data: { kind: "cash_doc", id: data } }).catch(() => {});
    },
    onSuccess: () => { void qc.invalidateQueries(); toast.success(swap ? "Ayirboshlandi" : "Ko'chirildi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const pick = (k: "from" | "to", v: Account) => { const o = k === "from" ? "to" : "from"; setF({ ...f, [k]: v, ...(f[o] === v ? { [o]: f[k] } : {}) }); };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Ko'chirish yoki ayirboshlash</DialogTitle><DialogDescription>Kirim ham, chiqim ham hisoblanmaydi: pul o'z hisoblaringiz orasida yuradi.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div className="min-w-0"><Label>Qayerdan</Label><Pick className="w-full" value={f.from} onChange={(v) => pick("from", v as Account)} options={ACCOUNTS} /></div>
          <Button variant="ghost" size="icon" aria-label="Almashtirish" onClick={() => setF({ ...f, from: f.to, to: f.from, amount: "" })}><ArrowDownUp className="rotate-90" /></Button>
          <div className="min-w-0"><Label>Qayerga</Label><Pick className="w-full" value={f.to} onChange={(v) => pick("to", v as Account)} options={ACCOUNTS} /></div>
        </div>
        <p className="text-xs text-muted-foreground">{ACCOUNT_LABEL[f.from]}da {fmtMoney(ctx.balance[f.from], f.from === "usd" ? "USD" : "UZS")} bor</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="t-sum">Beriladigan summa ({cur(f.from)})</Label><Input id="t-sum" type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          {swap && <div><Label htmlFor="t-rate">Ayirboshlash kursi (1 $)</Label><Input id="t-rate" type="number" min={0} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>}
          <div><Label htmlFor="t-date">Sana</Label><Input id="t-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div><Label htmlFor="t-note">Izoh</Label><Input id="t-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        </div>
        {amount > 0 && got > 0 && <p className="rounded-xl bg-muted p-3 text-center text-sm">{ACCOUNT_LABEL[f.to]}ga tushadi: <b className="text-lg">{fmtMoney(got, f.to === "usd" ? "USD" : "UZS")}</b></p>}
        <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>{swap ? "Ayirboshlash" : "Ko'chirish"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CashView({ d, ctx, onEdit, onClose }: { d: Doc; ctx: CashCtx; onEdit: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pair = d.transfer_id ? ctx.docs.find((x) => x.transfer_id === d.transfer_id && x.id !== d.id) : undefined;
  const del = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.from("cash_docs").delete().eq("id", d.id).select("id"); if (error) throw error; if (!data.length) throw new Error("O'chirilmadi: ruxsat yo'q yoki hujjat allaqachon o'chirilgan"); },
    onSuccess: () => { void qc.invalidateQueries(); toast.success("O'chirildi, tarixda saqlandi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const src = d.receipt_id ? "Filial kun yakunidan kelgan. Bu yerda o'zgartirilmaydi." : d.investment_id ? "\"Investitsiya\" bo'limidan kiritilgan. O'sha yerda o'zgartiriladi." : d.transfer_id ? "Ko'chirishning ikkala tomoni birga o'chadi." : d.purchase_id ? "Xarid hujjatiga bog'langan. O'chirilsa, xarid qarzi qayta ochiladi." : "";
  const rows: [string, string][] = [["Sana", d.date], ["Turi", d.category === TRANSFER ? (pair && pair.currency !== d.currency ? "ayirboshlash" : TRANSFER) : catLabel(d.category, d.kind)], [d.kind === "in" ? "Kimdan" : "Kimga", d.who || "—"], ["Hisob", d.branch_id ? `${d.place} kassasi` : ACCOUNT_LABEL[accountOf(d)]], ...(d.for_branch_id ? [["Filial uchun", d.place] as [string, string]] : []), ...(pair ? [["Ikkinchi tomoni", `№${pair.number}: ${ACCOUNT_LABEL[accountOf(pair)]}, ${pair.kind === "in" ? "+" : "−"}${fmtMoney(pair.amount, pair.currency)}`] as [string, string]] : []), ["Izoh", d.note || "—"]];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{d.kind === "in" ? "Kirim" : "Chiqim"} №{d.number}</DialogTitle><DialogDescription className={`text-2xl font-bold ${d.kind === "in" ? "text-emerald-700" : "text-foreground"}`}>{d.kind === "in" ? "+" : "−"}{fmtMoney(d.amount, d.currency)}</DialogDescription></DialogHeader>
        <dl className="divide-y rounded-xl border text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
        {src && <p className="text-xs text-muted-foreground">{src}</p>}
        <DialogFooter className="items-center gap-2">
          <DocPdf kind="cash_doc" id={d.id} />
          {d.purchase_id && ctx.isMgr && <Button variant="outline" onClick={() => navigate({ to: "/xarid", search: { doc: d.purchase_id ?? "" } })}>Xaridni ochish</Button>}
          {ctx.isOwner && !d.receipt_id && !d.investment_id && <Button variant="ghost" className="text-destructive" disabled={del.isPending} onClick={() => confirm(`№${d.number} o'chirilsinmi? Hisob qoldig'i o'zgaradi.`) && del.mutate()}>O'chirish</Button>}
          {ctx.isOwner && !linked(d) && !d.branch_id && <Button variant="hero" onClick={onEdit}>O'zgartirish</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export const sumText = (t: { UZS: number; USD: number }) => [t.UZS || !t.USD ? fmtUZS(t.UZS) : "", t.USD ? fmtMoney(t.USD, "USD") : ""].filter(Boolean).join(" + ");
