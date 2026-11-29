import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { FinancialLoadError } from "@/components/FinancialLoadError";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, CURRENCIES, Panel, Pick, Table, errMsg, useBranches, useRate } from "@/components/erp";
import { fmtMoney, fmtUSD, fmtUZS } from "@/lib/brand";
import { CASH_CATEGORIES } from "@/lib/erp";
import { depositQuery } from "@/lib/deposit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/pul-oqimi")({
  head: () => ({ meta: [{ title: "Pul oqimi — MTG" }, { name: "description", content: "Kirim, chiqim va markaziy depozitning naqd va karta balansi." }, { property: "og:title", content: "Pul oqimi — MTG" }, { property: "og:description", content: "So'm va dollardagi depozit, kirim hamda chiqimlar." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(depositQuery); },
  component: Page,
  errorComponent: FinancialLoadError,
  notFoundComponent: () => <p>Pul oqimi hisoboti topilmadi.</p>,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const rate = useRate().data ?? 12800;
  const branches = useBranches();
  const isBranch = me?.role === "cashier" || me?.role === "branch_manager";
  const docs = useQuery({ queryKey: ["cash_docs"], queryFn: async () => (await supabase.from("cash_docs").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(500)).data ?? [] });
  const deposit = useSuspenseQuery(depositQuery);
  const emps = useQuery({ queryKey: ["employees"], enabled: !isBranch, queryFn: async () => (await supabase.from("employees").select("id,name").order("is_owner", { ascending: false }).order("name")).data ?? [] });
  const sups = useQuery({ queryKey: ["supplier-names"], enabled: !isBranch, queryFn: async () => (await supabase.rpc("supplier_names")).data ?? [] });
  const [flt, setFlt] = useState({ kind: "", category: "", month: "", from: "", to: "" });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ supplier: "", employee: "", kind: "out", category: "xarajat", currency: "UZS", amount: "", branch: "", date: new Date().toISOString().slice(0, 10), note: "" });
  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(f.amount);
      if (!(amount > 0)) throw new Error("Summani kiriting");
      const pay = f.category === "ish haqi";
      if (pay && !f.employee) throw new Error("Kimga berilganini tanlang");
      const sup = f.category === "xarid" && !isBranch;
      if (sup && f.kind === "out" && !f.supplier) throw new Error("Ta'minotchini tanlang");
      const needPlace = ["ijara", "kommunal"].includes(f.category) && !isBranch;
      if (needPlace && !f.branch) throw new Error("Filial yoki markaziy omborni tanlang");
      const { data: doc, error } = await supabase.from("cash_docs").insert({ employee_id: pay ? f.employee : null, supplier_id: sup && f.supplier ? f.supplier : null, kind: f.kind, category: f.category, currency: f.currency, amount, branch_id: isBranch ? me?.branchId ?? null : needPlace ? f.branch : null, date: f.date, note: f.note || null }).select("id").single();
      if (error) throw error;
      notify({ data: { kind: "cash_doc", id: doc.id } }).catch(() => {});
    },
    onSuccess: () => { qc.invalidateQueries(); setOpen(false); toast.success("Hujjat saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("cash_docs").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cash_docs"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const allRows = docs.data ?? [];
  const rows = allRows.filter((d) => (!flt.kind || d.kind === flt.kind) && (!flt.category || d.category === flt.category) && (!flt.month || d.date.slice(0, 7) === flt.month) && (!flt.from || d.date >= flt.from) && (!flt.to || d.date <= flt.to));
  const catLabel = (c: string) => (c === "investitsiya" ? "depozitdan sarf (jihoz, peshtaxta…)" : c === "xarid" ? "ta'minotchi" : c === "kommunal" ? "kommunal to'lovlar" : c);
  const sName = new Map((sups.data ?? []).map((x) => [x.id, x.name]));
  const bal = deposit.data ?? { uzs: 0, usd: 0, cash_uzs: 0, card_uzs: 0 };
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const totIn = rows.filter((d) => d.kind === "in").reduce((x, d) => x + (d.currency === "USD" ? Number(d.amount) * rate : Number(d.amount)), 0);
  const totOut = rows.filter((d) => d.kind === "out").reduce((x, d) => x + (d.currency === "USD" ? Number(d.amount) * rate : Number(d.amount)), 0);
  return (
    <AppShell title="Pul oqimi" roles={["owner", "seo", "accountant", "branch_manager", "cashier"]} actions={<Button variant="hero" onClick={() => setOpen(true)}><Plus /> Kirim / chiqim</Button>}>
      {!isBranch && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label="Jami kirim" value={fmtUZS(totIn)} hint="Hujjatlar bo'yicha (so'mda)" />
          <Stat label="Jami chiqim" value={fmtUZS(totOut)} hint="Hujjatlar bo'yicha (so'mda)" />
          <Stat accent label="Umumiy kassa qoldig'i" value={fmtUZS(Number(bal.uzs) + Number(bal.usd) * rate)} hint={`${fmtUZS(Number(bal.uzs))} + ${fmtUSD(Number(bal.usd))} · naqd ${fmtUZS(Number(bal.cash_uzs))} · karta ${fmtUZS(Number(bal.card_uzs))}`} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div><Label>Turi</Label><Pick value={flt.kind || "all"} onChange={(v) => setFlt({ ...flt, kind: v === "all" ? "" : v })} options={[{ value: "all", label: "Hammasi" }, { value: "in", label: "Kirim" }, { value: "out", label: "Chiqim" }]} /></div>
        <div><Label>Kategoriya</Label><Pick value={flt.category || "all"} onChange={(v) => setFlt({ ...flt, category: v === "all" ? "" : v })} options={[{ value: "all", label: "Barcha turlar" }, ...CASH_CATEGORIES.map((c) => ({ value: c, label: catLabel(c) }))]} /></div>
        <div><Label>Oy</Label><Input type="month" className="w-40" value={flt.month} onChange={(e) => setFlt({ ...flt, month: e.target.value })} /></div>
        <div><Label>Sanadan</Label><Input type="date" className="w-40" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} /></div>
        <div><Label>Sanagacha</Label><Input type="date" className="w-40" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} /></div>
        <Button variant="ghost" onClick={() => setFlt({ kind: "", category: "", month: "", from: "", to: "" })}>Tozalash</Button>
      </div>
      <Table head={["Sana", "Turi", "Kategoriya", "Summa", "Filial", "Izoh", ""]} empty={rows.length === 0}>
        {rows.map((d) => (
          <tr key={d.id} className="border-t">
            <td className="p-3 text-xs">{d.date}</td>
            <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${d.kind === "in" ? "bg-primary-soft text-primary" : "bg-muted"}`}>{d.kind === "in" ? "Kirim" : "Chiqim"}</span></td>
            <td className="p-3 text-xs">{d.receipt_id ? `Filialdan qabul · ${d.payment === "card" ? "karta" : "naqd"}` : d.category === "investitsiya" ? (d.kind === "in" ? "Investitsiya kiritildi" : "Depozitdan sarf") : catLabel(d.category)}{d.supplier_id && sName.get(d.supplier_id) ? ` · ${sName.get(d.supplier_id)}` : ""}</td>
            <td className="p-3 font-semibold">{d.kind === "in" ? "+" : "−"}{fmtMoney(Number(d.amount), d.currency)}</td>
            <td className="p-3 text-xs">{d.branch_id ? bName.get(d.branch_id) : "Markaz"}</td>
            <td className="p-3 text-xs text-muted-foreground">{d.employee_id && <span className="font-semibold text-foreground">{(emps.data ?? []).find((e) => e.id === d.employee_id)?.name} · </span>}{d.note ?? "—"}</td>
            <td className="p-3 whitespace-nowrap"><DocPdf kind="cash_doc" id={d.id} />{me?.isOwner && !d.receipt_id && <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(d.id)}><Trash2 /></Button>}</td>
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Kirim / chiqim hujjati</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Turi</Label><Pick value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: "in", label: "Kirim" }, { value: "out", label: "Chiqim" }]} /></div>
            <div><Label>Kategoriya</Label><Pick value={f.category} onChange={(v) => setF({ ...f, category: v })} options={CASH_CATEGORIES.filter((c) => !isBranch || (c !== "ish haqi" && c !== "xarid")).map((c) => ({ value: c, label: catLabel(c) }))} /></div>
            {f.category === "ish haqi" && <div className="col-span-2"><Label>Kimga berildi</Label><Pick value={f.employee} onChange={(v) => setF({ ...f, employee: v })} options={(emps.data ?? []).map((e) => ({ value: e.id, label: e.name }))} placeholder="Xodimni tanlang" className="w-full" /></div>}
            <div><Label>Valyuta</Label><Pick value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={CURRENCIES} /></div>
            <div><Label>Summa</Label><Input type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
            <div><Label>Sana</Label><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            {!isBranch && f.category === "xarid" && <div className="col-span-2"><Label>Ta'minotchi</Label><Pick value={f.supplier} onChange={(v) => setF({ ...f, supplier: v })} options={(sups.data ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder="Ta'minotchini tanlang" className="w-full" /></div>}
            {!isBranch && ["ijara", "kommunal"].includes(f.category) && <div><Label>Filial yoki markaziy ombor</Label><BranchPick value={f.branch} onChange={(v) => setF({ ...f, branch: v })} className="w-full" /></div>}
            {!isBranch && <p className="col-span-2 text-xs text-muted-foreground">Hujjat umumiy kassadan yoziladi.</p>}
            <div className="col-span-2"><Label>Izoh</Label><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.cash} /></div>
    </AppShell>
  );
}
