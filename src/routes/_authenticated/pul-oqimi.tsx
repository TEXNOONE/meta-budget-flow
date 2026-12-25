import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { FinancialLoadError } from "@/components/FinancialLoadError";
import { ArrowLeftRight, Download, Minus, Plus, Search } from "lucide-react";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { CashForm, CashView, TransferForm, sumText, type CashCtx, type Doc } from "@/components/CashDialogs";
import { FlowTab, LogTab, PlansTab, usePlans } from "@/components/CashTabs";
import { Pick, Table, allRows, errMsg, useBranches, useRate } from "@/components/erp";
import { fmtMoney, fmtUSD, fmtUZS } from "@/lib/brand";
import { ACCOUNTS, ACCOUNT_LABEL, accountOf, catLabel, periodRange, toCsv, totals, type Period } from "@/lib/cash";
import { TRANSFER } from "@/lib/erp";
import { depositQuery } from "@/lib/deposit";
import { tashkentToday } from "@/lib/purchase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/pul-oqimi")({
  head: () => ({ meta: [{ title: "Pul oqimi — MTG" }, { name: "description", content: "Kirim, chiqim, ko'chirish va rejadagi to'lovlar." }] }),
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(depositQuery); },
  component: Page,
  errorComponent: FinancialLoadError,
  notFoundComponent: () => <p>Pul oqimi hisoboti topilmadi.</p>,
});

const PAGE = 100;
const NO_FILTER = { q: "", kind: "all", category: "all", account: "all", place: "all", period: "all" as Period, from: "", to: "" };
const timeOf = (d: Doc) => { const t = new Date(new Date(d.created_at).getTime() + 5 * 3600e3).toISOString(); return t.slice(0, 10) === d.date ? t.slice(11, 16) : ""; };

function Page() {
  const me = useMe().data;
  const isBranch = me?.role === "cashier" || me?.role === "branch_manager", isMgr = !!me?.isMgr;
  const rate = useRate().data ?? 0;
  const branches = useBranches().data;
  const deposit = useSuspenseQuery(depositQuery).data;
  const docsQ = useQuery({ queryKey: ["cash_docs"], enabled: !!me, queryFn: () => allRows((a, b) => supabase.from("cash_docs").select("*, purchases(supplier_id)").order("date", { ascending: false }).order("number", { ascending: false }).range(a, b)) });
  const emps = useQuery({ queryKey: ["employees", "names"], enabled: !!me && !isBranch, queryFn: async () => { const { data, error } = await supabase.from("employees").select("id,name").order("is_owner", { ascending: false }).order("name"); if (error) throw error; return data; } }).data;
  const sups = useQuery({ queryKey: ["supplier-names"], enabled: isMgr, queryFn: async () => { const { data, error } = await supabase.rpc("supplier_names"); if (error) throw error; return data; } }).data;
  const people = useQuery({ queryKey: ["people"], enabled: isMgr, queryFn: async () => new Map(((await supabase.from("profiles").select("id, full_name, email")).data ?? []).map((p) => [p.id, p.full_name || p.email || ""])) }).data;
  const plans = usePlans(!!me && !isBranch).data ?? [];
  const [tab, setTab] = useState<"docs" | "flow" | "plans" | "log">("docs");
  const [flt, setFlt] = useState(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const [form, setForm] = useState<{ kind: "in" | "out"; id?: string } | null>(null);
  const [move, setMove] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const filter = (x: Partial<typeof flt>) => { setFlt({ ...flt, ...x }); setLimit(PAGE); };

  const centralId = (branches ?? []).find((b) => b.is_central)?.id ?? null;
  const docs = useMemo<Doc[]>(() => {
    const sup = new Map((sups ?? []).map((x) => [x.id, x.name])), emp = new Map((emps ?? []).map((x) => [x.id, x.name])), br = new Map((branches ?? []).map((x) => [x.id, x.name]));
    return (docsQ.data ?? []).map(({ purchases, ...d }) => ({ ...d, amount: Number(d.amount), who: sup.get(d.supplier_id ?? purchases?.supplier_id ?? "") || (d.employee_id && emp.get(d.employee_id)) || d.party || "", place: br.get(d.branch_id ?? d.for_branch_id ?? "") ?? "" }));
  }, [docsQ.data, sups, emps, branches]);
  const ctx: CashCtx = {
    isOwner: !!me?.isOwner, isMgr, branchId: isBranch ? (me?.branchId ?? "") : null, rate, docs,
    suppliers: (sups ?? []).filter((s) => !s.archived), employees: emps ?? [], branches: branches ?? [], parties: [...new Set(docs.map((d) => d.party).filter((p): p is string => !!p))].sort(),
    balance: { cash: Number(deposit.cash_uzs), card: Number(deposit.card_uzs), usd: Number(deposit.usd) },
  };
  const range = flt.period === "custom" ? { from: flt.from, to: flt.to } : periodRange(flt.period, tashkentToday());
  const s = flt.q.trim().toLowerCase();
  const rows = docs.filter((d) =>
    (flt.kind === "all" || (flt.kind === "move" ? d.category === TRANSFER : d.kind === flt.kind && d.category !== TRANSFER)) && (flt.category === "all" || d.category === flt.category) && (flt.account === "all" || (accountOf(d) === flt.account && (!d.branch_id || d.branch_id === centralId))) &&
    (flt.place === "all" || (d.branch_id ?? d.for_branch_id) === flt.place) && (!range.from || d.date >= range.from) && (!range.to || d.date <= range.to) &&
    (!s || String(d.number) === s.replace("№", "") || [d.who, d.note, d.category, catLabel(d.category, d.kind), String(d.amount)].some((v) => v?.toLowerCase().includes(s))));
  const t = totals(rows), overdue = plans.filter((p) => p.due_date <= tashkentToday()).length;
  const cats = [...new Set(docs.map((d) => d.category))].sort();
  const hisob = (d: Doc) => (d.branch_id && d.branch_id !== centralId ? `${d.place} kassasi` : ACCOUNT_LABEL[accountOf(d)]);
  const exportCsv = () => {
    const csv = toCsv([["№", "Sana", "Turi", "Kategoriya", "Kim", "Hisob", "Valyuta", "Kirim", "Chiqim", "Filial", "Izoh"], ...rows.map((d) => [d.number, d.date, d.category === TRANSFER ? "Ko'chirish" : d.kind === "in" ? "Kirim" : "Chiqim", catLabel(d.category, d.kind), d.who, hisob(d), d.currency, d.kind === "in" ? d.amount : null, d.kind === "out" ? d.amount : null, d.place, d.note])]);
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.href = url; a.download = `Pul_oqimi_${tashkentToday()}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const opened = docs.find((d) => d.id === view), edited = docs.find((d) => d.id === form?.id);
  const tabs = [["docs", "To'lovlar"], ...(isBranch ? [] : [["flow", "Oylar bo'yicha"], ["plans", "Rejadagi to'lovlar"]]), ...(isMgr ? [["log", "O'zgarishlar tarixi"]] : [])] as [typeof tab, string][];
  return (
    <AppShell title="Pul oqimi" roles={["owner", "seo", "accountant", "branch_manager", "cashier"]} actions={<div className="flex flex-wrap gap-2">
      <Button variant="hero" disabled={!docsQ.isSuccess} onClick={() => setForm({ kind: "in" })}><Plus /> Kirim</Button><Button variant="ink" disabled={!docsQ.isSuccess} onClick={() => setForm({ kind: "out" })}><Minus /> Chiqim</Button>
      {!isBranch && <Button variant="outline" disabled={!docsQ.isSuccess} onClick={() => setMove(true)}><ArrowLeftRight /> Ko'chirish / ayirboshlash</Button>}</div>}>
      {!isBranch && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Naqd so'm" value={fmtUZS(ctx.balance.cash)} /><Stat label="Karta so'm" value={fmtUZS(ctx.balance.card)} /><Stat label="Dollar" value={fmtUSD(ctx.balance.usd)} hint={rate ? `≈ ${fmtUZS(ctx.balance.usd * rate)}` : undefined} />
          <Stat accent label="Markaziy hisobda jami" value={fmtUZS(ctx.balance.cash + ctx.balance.card + ctx.balance.usd * rate)} hint={`kurs ${fmtUZS(rate)}`} />
        </div>
      )}
      {(ctx.balance.cash < -0.005 || ctx.balance.card < -0.005 || ctx.balance.usd < -0.005) && !isBranch && <p className="mb-4 rounded-xl bg-red-100 p-3 text-sm text-red-900">Hisob minusda: biror kirim yozilmagan yoki pul boshqa hisobdan chiqqan. Kerak bo'lsa, "Ko'chirish" bilan to'g'rilang.</p>}
      {tabs.length > 1 && <div className="mb-4 flex gap-1 overflow-x-auto border-b">{tabs.map(([k, l]) => <button key={k} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`} onClick={() => setTab(k)}>{l}{k === "plans" && overdue > 0 && <span className="ml-1.5 rounded-full bg-destructive px-1.5 py-0.5 text-xs text-white">{overdue}</span>}</button>)}</div>}
      {docsQ.isError ? (
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Pul hujjatlari yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(docsQ.error)}</p><Button variant="outline" size="sm" onClick={() => void docsQ.refetch()}>Qayta urinish</Button></div>
      ) : !docsQ.isSuccess ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p>
        : tab === "flow" ? <FlowTab ctx={ctx} central={docs.filter((d) => !d.branch_id || d.branch_id === centralId)} /> : tab === "plans" ? <PlansTab ctx={ctx} /> : tab === "log" ? <LogTab people={people ?? new Map()} /> : <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Qidirish" placeholder="Raqam, kim, izoh, summa" value={flt.q} onChange={(e) => filter({ q: e.target.value })} /></div>
            <Pick className="w-36" value={flt.period} onChange={(v) => filter({ period: v as Period })} options={[{ value: "all", label: "Hamma vaqt" }, { value: "today", label: "Bugun" }, { value: "month", label: "Shu oy" }, { value: "prev", label: "O'tgan oy" }, { value: "custom", label: "Sana tanlash" }]} />
            {flt.period === "custom" && <><Input className="w-40" type="date" aria-label="Sanadan" value={flt.from} onChange={(e) => filter({ from: e.target.value })} /><Input className="w-40" type="date" aria-label="Sanagacha" value={flt.to} onChange={(e) => filter({ to: e.target.value })} /></>}
            <Pick className="w-36" value={flt.kind} onChange={(kind) => filter({ kind })} options={[{ value: "all", label: "Hammasi" }, { value: "in", label: "Kirim" }, { value: "out", label: "Chiqim" }, ...(isBranch ? [] : [{ value: "move", label: "Ko'chirish" }])]} />
            <Pick className="w-44" value={flt.category} onChange={(category) => filter({ category })} options={[{ value: "all", label: "Hamma turi" }, ...cats.map((c) => ({ value: c, label: c === "xarid" ? "ta'minotchi" : c }))]} />
            {!isBranch && <><Pick className="w-36" value={flt.account} onChange={(account) => filter({ account })} options={[{ value: "all", label: "Hamma hisob" }, ...ACCOUNTS]} /><Pick className="w-40" value={flt.place} onChange={(place) => filter({ place })} options={[{ value: "all", label: "Hamma filial" }, ...(branches ?? []).map((b) => ({ value: b.id, label: b.name }))]} /></>}
            {JSON.stringify(flt) !== JSON.stringify(NO_FILTER) && <Button variant="ghost" size="sm" onClick={() => filter(NO_FILTER)}>Tozalash</Button>}
            <Button variant="outline" size="sm" className="ml-auto" disabled={!rows.length} onClick={exportCsv}><Download /> Excel</Button>
          </div>
          <Table head={["№", "Vaqt", "Turi", "Kim", "Hisob", <span key="i" className="block text-right">Kirim</span>, <span key="o" className="block text-right">Chiqim</span>, "Izoh"]} empty={!rows.length}>
            {rows.slice(0, limit).map((d) => (
              <tr key={d.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setView(d.id)}>
                <td className="p-3"><button className="font-semibold text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setView(d.id); }}>{d.number}</button></td>
                <td className="whitespace-nowrap p-3 text-xs">{d.date} {timeOf(d)}</td>
                <td className="p-3 text-sm">{catLabel(d.category, d.kind)}{d.place && !(d.branch_id && d.branch_id !== centralId) && <p className="text-xs text-muted-foreground">{d.place}</p>}</td>
                <td className="p-3 font-medium">{d.who || "—"}</td><td className="whitespace-nowrap p-3 text-xs">{hisob(d)}</td>
                <td className="whitespace-nowrap p-3 text-right font-semibold text-emerald-700">{d.kind === "in" && fmtMoney(d.amount, d.currency)}</td><td className="whitespace-nowrap p-3 text-right font-semibold">{d.kind === "out" && fmtMoney(d.amount, d.currency)}</td>
                <td className="max-w-56 truncate p-3 text-xs text-muted-foreground">{d.note ?? ""}</td>
              </tr>
            ))}
            {rows.length > 0 && <tr className="border-t bg-muted/60 font-bold"><td className="p-3" colSpan={5}>Jami: {rows.length} ta hujjat{rows.some((d) => d.category === TRANSFER) && <span className="text-xs font-normal text-muted-foreground"> (ko'chirishlar qo'shilmagan)</span>}</td><td className="p-3 text-right text-emerald-700">{sumText(t.in)}</td><td className="p-3 text-right">{sumText(t.out)}</td><td /></tr>}
          </Table>
          {rows.length > limit && <Button className="mt-3" variant="outline" size="sm" onClick={() => setLimit(limit + PAGE)}>Yana ko'rsatish ({rows.length - limit})</Button>}
        </>}
      {form && (!form.id || edited) && <CashForm key={form.id ?? form.kind} kind={form.kind} {...(edited ? { doc: edited } : {})} ctx={ctx} onClose={() => setForm(null)} />}
      {move && <TransferForm ctx={ctx} onClose={() => setMove(false)} />}
      {opened && !form && <CashView key={opened.id} d={opened} ctx={ctx} onEdit={() => { setView(null); setForm({ kind: opened.kind === "in" ? "in" : "out", id: opened.id }); }} onClose={() => setView(null)} />}
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.cash} /></div>
    </AppShell>
  );
}
