import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Stat } from "@/components/AppShell";
import { Table, errMsg } from "@/components/erp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtUZS } from "@/lib/brand";
import { receiptAmount, receiptDifference, tashkentDate } from "@/lib/day-end";
import { getDayEnd, settleDay } from "@/lib/day-end.functions";
import { DocPdf } from "@/components/DocPdf";

type Data = Awaited<ReturnType<typeof getDayEnd>>;
type Draft = { cash: string; card: string; selected: boolean; saved?: boolean };
// A blank field counts as 0 once the other one is filled.
const amounts = (d: Draft) => {
  if (!d.cash.trim() && !d.card.trim()) return null;
  const cash = d.cash.trim() ? receiptAmount(d.cash) : 0, card = d.card.trim() ? receiptAmount(d.card) : 0;
  return cash === null || card === null ? null : { cash, card };
};

export function DaySettlement({ data }: { data: Data }) {
  const qc = useQueryClient();
  const post = useServerFn(settleDay);
  const [date, setDate] = useState(tashkentDate);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const branches = data.branches.filter((b) => !b.is_central);
  const branchNames = new Map(branches.map((b) => [b.id, b.name]));
  const shifts = data.shifts.filter((s) => branchNames.has(s.branch_id));
  const draft = (id: string): Draft => drafts[id] ?? { cash: "", card: "", selected: true };
  const change = (id: string, patch: Partial<Draft>) => setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { cash: "", card: "", selected: true }), ...patch } }));
  const selected = shifts.filter((s) => draft(s.id).selected);
  const totals = selected.reduce((sum, s) => {
    const d = draft(s.id);
    sum.expectedCash += Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out);
    sum.expectedCard += Number(s.card_sales);
    sum.cash += amounts(d)?.cash ?? 0;
    sum.card += amounts(d)?.card ?? 0;
    return sum;
  }, { expectedCash: 0, expectedCard: 0, cash: 0, card: 0 });
  const ready = selected.length > 0 && selected.every((s) => draft(s.id).saved && amounts(draft(s.id)) !== null);
  const difference = receiptDifference(totals.expectedCash, totals.expectedCard, totals.cash, totals.card);
  const settle = useMutation({
    mutationFn: () => {
      const items = selected.map((s) => {
        const a = amounts(draft(s.id));
        if (!a) throw new Error("Haqiqiy naqd va karta summalarini kiriting");
        return { shift_id: s.id, actual_cash: a.cash, actual_card: a.card };
      });
      return post({ data: { date, items } });
    },
    onSuccess: async () => {
      setConfirmOpen(false);
      setDrafts({});
      await qc.invalidateQueries();
      toast.success("Umumiy kun yopildi — qabul qilingan pul depozitga qo'shildi");
    },
    onError: (error) => toast.error(errMsg(error)),
  });

  return <>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <Input aria-label="Umumiy kun yakuni sanasi" type="date" max={tashkentDate()} value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
      <div className="flex items-center gap-2">
        <Button aria-label="Hisobotlarni yangilash" title="Yangilash" size="icon" variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["day-end"] })}><RefreshCw /></Button>
        <Button variant="hero" disabled={settle.isPending} onClick={() => ready ? setConfirmOpen(true) : toast.error("Avval tanlangan har bir filial uchun haqiqiy summani kiritib, «Saqlash»ni bosing")}><CheckCheck /> Umumiy kunni yopish</Button>
      </div>
    </div>
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="Kutilgan jami" value={fmtUZS(totals.expectedCash + totals.expectedCard)} hint={`${selected.length} ta filial hisoboti`} />
      <Stat label="Qabul qilingan naqd" value={fmtUZS(totals.cash)} />
      <Stat label="Qabul qilingan karta" value={fmtUZS(totals.card)} />
      <Stat accent label="Farq" value={selected.some((s) => amounts(draft(s.id))) ? fmtUZS(difference) : "—"} />
    </div>
    <h2 className="mb-3 font-display text-lg font-bold">Filiallardan pul qabul qilish</h2>
    <Table head={["", "Filial / sana", "Kutilgan naqd / karta", "Haqiqiy naqd / karta", "Farq"]} empty={branches.length === 0}>
      {branches.flatMap((b) => {
        const rows = shifts.filter((s) => s.branch_id === b.id);
        if (!rows.length) return [<tr key={b.id} className="border-t"><td className="p-3" /><td className="p-3 font-semibold">{b.name}</td><td className="p-3 text-muted-foreground" colSpan={3}>Qabul qilinmagan yopiq smena yo'q</td></tr>];
        return rows.map((s) => {
          const d = draft(s.id), a = amounts(d);
          const expected = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out);
          const diff = a === null ? null : receiptDifference(expected, Number(s.card_sales), a.cash, a.card);
          const name = `${b.name} ${s.id.slice(0, 8)}`;
          return <tr key={s.id} className={`border-t ${d.selected ? "" : "opacity-60"}`}>
            <td className="p-3"><Checkbox aria-label={`Qabul qilish ${name}`} checked={d.selected} onCheckedChange={(checked) => change(s.id, { selected: checked === true })} /></td>
            <td className="p-3"><p className="font-semibold">{b.name}</p><p className="text-xs text-muted-foreground">{new Date(s.closed_at ?? s.opened_at).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" })}</p><div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><span>{s.sales_count} ta chek</span><DocPdf kind="shift" id={s.id} /></div></td>
            <td className="p-3"><p>{fmtUZS(expected)}</p><p className="mt-2 text-muted-foreground">{fmtUZS(Number(s.card_sales))}</p></td>
            <td className="p-3"><div className="w-32 space-y-2"><Input aria-label={`Haqiqiy naqd ${name}`} type="number" min={0} step="0.01" disabled={!d.selected} placeholder="Naqd" value={d.cash} onChange={(e) => change(s.id, { cash: e.target.value, saved: false })} /><Input aria-label={`Haqiqiy karta ${name}`} type="number" min={0} step="0.01" disabled={!d.selected} placeholder="Karta" value={d.card} onChange={(e) => change(s.id, { card: e.target.value, saved: false })} /><Button size="sm" className="w-full" variant={d.saved ? "outline" : "hero"} disabled={!d.selected || a === null || d.saved} onClick={() => change(s.id, { saved: true })}>{d.saved ? "Saqlandi ✓" : "Saqlash"}</Button></div></td>
            <td className={`p-3 font-semibold ${diff !== null && diff < 0 ? "text-destructive" : "text-foreground"}`}>{diff === null ? "—" : `${diff > 0 ? "+" : ""}${fmtUZS(diff)}`}</td>
          </tr>;
        });
      })}
    </Table>
    <h2 className="mb-3 mt-8 font-display text-lg font-bold">Yopilgan umumiy kunlar</h2>
    <Table head={["Sana", "Filial hisobotlari", "Qabul qilingan naqd", "Qabul qilingan karta", "Farq", ""]} empty={data.closures.length === 0}>
      {data.closures.map((c) => {
        const diff = receiptDifference(Number(c.expected_cash), Number(c.expected_card), Number(c.actual_cash), Number(c.actual_card));
        return <tr key={c.id} className="border-t">
          <td className="p-3">{c.date}</td><td className="p-3">{c.branch_receipts.length}</td>
          <td className="p-3">{fmtUZS(Number(c.actual_cash))}</td><td className="p-3">{fmtUZS(Number(c.actual_card))}</td>
          <td className={`p-3 font-semibold ${diff < 0 ? "text-destructive" : "text-foreground"}`}>{diff > 0 ? "+" : ""}{fmtUZS(diff)}</td>
          <td className="p-3"><Button size="sm" variant="outline" onClick={() => setDetail(c.id)}>Batafsil</Button></td>
        </tr>;
      })}
    </Table>
    <Dialog open={confirmOpen} onOpenChange={(open) => !settle.isPending && setConfirmOpen(open)}>
      <DialogContent><DialogHeader><DialogTitle>Umumiy kunni yopish — {date}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm"><p>{selected.length} ta filial hisoboti</p>
          <p className="flex justify-between"><span>Naqd</span><strong>{fmtUZS(totals.cash)}</strong></p>
          <p className="flex justify-between"><span>Karta</span><strong>{fmtUZS(totals.card)}</strong></p>
          <p className="flex justify-between border-t pt-3"><span>Depozitga tushadi</span><strong>{fmtUZS(totals.cash + totals.card)}</strong></p>
          <p className="flex justify-between"><span>Farq</span><strong>{fmtUZS(difference)}</strong></p>
        </div>
        <DialogFooter><Button variant="outline" disabled={settle.isPending} onClick={() => setConfirmOpen(false)}>Bekor qilish</Button><Button variant="hero" disabled={settle.isPending} onClick={() => settle.mutate()}>{settle.isPending ? "Saqlanmoqda…" : "Tasdiqlash"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={detail !== null} onOpenChange={(open) => !open && setDetail(null)}>
      <DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Qabul qilingan filial pullari</DialogTitle></DialogHeader>
        {data.closures.find((c) => c.id === detail)?.branch_receipts.map((r) => <div key={r.id} className="border-b py-3 text-sm">
          <p className="font-semibold">{branchNames.get(r.branch_id) ?? "Filial"}</p>
          <p className="mt-1">Naqd: {fmtUZS(Number(r.actual_cash))} · Karta: {fmtUZS(Number(r.actual_card))}</p>
          <p className="text-muted-foreground">Farq: {fmtUZS(Number(r.difference))}</p>
        </div>)}
      </DialogContent>
    </Dialog>
  </>;
}