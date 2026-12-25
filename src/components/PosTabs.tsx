import { useState } from "react";
import { Printer } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyShiftClosed } from "@/lib/telegram.functions";
import { supabase } from "@/integrations/supabase/client";
import { Stat } from "@/components/AppShell";
import { Panel, Table, allRows, errMsg } from "@/components/erp";
import { printSale, usePrintSale } from "@/components/PosPay";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { loadPrinter } from "@/lib/pos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const COLS = "id,number,total_uzs,discount_uzs,payment,created_at,return_of,cashier_name,sale_items(product_id,qty,price_uzs,products(name,unit))";
const timeOf = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
type SaleRow = { id: string; number: number; discount_uzs: number; cashier_name: string | null; total_uzs: number; payment: string; created_at: string; return_of: string | null; sale_items: { product_id: string; qty: number; price_uzs: number; products: { name: string; unit: string | null } | null }[] };

/** Latest receipts, or one receipt by its number however old, together with everything returned from them. */
function useSales(branch: string, number: number | null) {
  return useQuery({
    queryKey: ["pos-sales", branch, number],
    queryFn: async () => {
      let q = supabase.from("sales").select(COLS).eq("branch_id", branch);
      q = number ? q.eq("number", number) : q.order("created_at", { ascending: false }).limit(150);
      const { data, error } = await q;
      if (error) throw error;
      const rows = data as unknown as SaleRow[], ids = rows.filter((s) => !s.return_of).map((s) => s.id);
      const back = ids.length ? await supabase.from("sales").select("return_of,sale_items(product_id,qty)").in("return_of", ids) : { data: [], error: null };
      if (back.error) throw back.error;
      const returned = new Map<string, Map<string, number>>();
      for (const s of back.data ?? []) if (s.return_of) {
        const m = returned.get(s.return_of) ?? new Map<string, number>();
        for (const i of s.sale_items) m.set(i.product_id, (m.get(i.product_id) ?? 0) + Number(i.qty));
        returned.set(s.return_of, m);
      }
      return { rows, returned };
    },
  });
}

export function SalesHistory({ branch, onlyReturn }: { branch: string; onlyReturn?: boolean }) {
  const [q, setQ] = useState("");
  const t = q.trim().replace(/^[#№]\s*/, ""), number = /^\d{1,12}$/.test(t) ? Number(t) : null;
  const sales = useSales(branch, number);
  const print = usePrintSale();
  const [ret, setRet] = useState<SaleRow | null>(null);
  const returned = sales.data?.returned ?? new Map<string, Map<string, number>>();
  const left = (s: SaleRow) => s.sale_items.reduce((a, i) => a + Number(i.qty), 0) - [...(returned.get(s.id)?.values() ?? [])].reduce((a, n) => a + n, 0);
  const list = (sales.data?.rows ?? []).filter((s) => (onlyReturn ? !s.return_of && left(s) > 0 : true) && (number !== null || !t || s.sale_items.some((i) => (i.products?.name ?? "").toLowerCase().includes(t.toLowerCase()))));
  return (
    <>
      <Input placeholder="Chek raqami yoki tovar nomi" aria-label="Chek qidirish" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3 h-11 max-w-md" />
      {onlyReturn && <p className="mb-3 text-sm text-muted-foreground">Mijozning chekidagi raqamni yozing, eski chek ham topiladi.</p>}
      {sales.isError ? <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="mb-3 text-destructive">Cheklar yuklanmadi: {errMsg(sales.error)}</p><Button size="sm" variant="outline" onClick={() => void sales.refetch()}>Qayta urinish</Button></div>
        : sales.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : <Table head={["Chek", "Vaqt", "Tovarlar", "To'lov", "Summa", ""]} empty={list.length === 0}>
        {list.map((s) => (
          <tr key={s.id} className="border-t">
            <td className="p-3 font-semibold">№{s.number}{s.return_of && <span className="ml-2 rounded bg-destructive/10 px-1.5 py-0.5 text-xs text-destructive">Qaytarish</span>}{!s.return_of && returned.has(s.id) && <p className="text-xs font-normal text-destructive">{left(s) > 0 ? "qisman qaytarilgan" : "qaytarilgan"}</p>}</td>
            <td className="whitespace-nowrap p-3 text-xs">{timeOf(s.created_at)}{s.cashier_name && <p className="text-muted-foreground">{s.cashier_name}</p>}</td>
            <td className="p-3 text-xs">{s.sale_items.map((i) => `${i.products?.name} × ${fmtNum(Number(i.qty))}`).join(", ")}</td>
            <td className="p-3">{s.payment === "cash" ? "Naqd" : "Karta"}</td>
            <td className={`whitespace-nowrap p-3 font-semibold ${Number(s.total_uzs) < 0 ? "text-destructive" : ""}`}>{fmtUZS(Number(s.total_uzs))}{Number(s.discount_uzs) > 0 && <p className="text-xs font-normal text-muted-foreground">chegirma {fmtUZS(Number(s.discount_uzs))}</p>}</td>
            <td className="whitespace-nowrap p-2 text-right"><Button size="icon" variant="ghost" aria-label={`Chek ${s.number}ni chiqarish`} disabled={print.isPending} onClick={() => print.mutate(s.id)}><Printer /></Button>{!s.return_of && left(s) > 0 && <Button size="sm" variant="outline" onClick={() => setRet(s)}>Qaytarish</Button>}</td>
          </tr>
        ))}
      </Table>}
      {ret && <ReturnDialog sale={ret} done={returned.get(ret.id) ?? new Map()} onClose={() => setRet(null)} />}
    </>
  );
}

function ReturnDialog({ sale, done, onClose }: { sale: SaleRow; done: Map<string, number>; onClose: () => void }) {
  const qc = useQueryClient();
  const lines = sale.sale_items.map((i) => ({ ...i, left: Number(i.qty) - (done.get(i.product_id) ?? 0) }));
  const [qty, setQty] = useState<Record<string, string>>({});
  const over = lines.some((l) => Number(qty[l.product_id] || 0) > l.left || Number(qty[l.product_id] || 0) < 0);
  const total = Math.round(lines.reduce((a, l) => a + Number(qty[l.product_id] || 0) * Number(l.price_uzs), 0));
  const m = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("return_sale", { _sale: sale.id, _items: lines.map((l) => ({ product_id: l.product_id, qty: Number(qty[l.product_id] || 0) })).filter((x) => x.qty > 0) });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => { if (loadPrinter().auto) printSale(id).catch((e) => toast.error(`Chek chiqmadi: ${errMsg(e)}`)); qc.invalidateQueries({ queryKey: ["pos-sales"] }); qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["shift-live"] }); toast.success("Tovar qaytarib olindi"); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Tovarni qaytarib olish — chek №{sale.number}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Button size="sm" variant="outline" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.product_id, String(l.left)])))}>Hammasini qaytarish</Button>
          {lines.map((l) => (
            <div key={l.product_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <div className="min-w-0"><p className="truncate font-semibold">{l.products?.name}</p><p className="text-xs text-muted-foreground">{fmtUZS(Number(l.price_uzs))} · qaytarish mumkin: {fmtNum(l.left)}</p></div>
              <Input type="number" min={0} max={l.left} disabled={l.left <= 0} className="w-24" value={qty[l.product_id] ?? ""} onChange={(e) => setQty({ ...qty, [l.product_id]: e.target.value })} />
            </div>
          ))}
          <p className="flex justify-between border-t pt-3 font-display text-lg font-bold"><span>Qaytariladigan summa ({sale.payment === "cash" ? "naqd" : "karta"})</span><span>{fmtUZS(total)}</span></p>
          {over && <p className="text-sm text-destructive">Soni qaytarish mumkin bo'lganidan ko'p.</p>}
          <Button variant="hero" className="w-full" disabled={total <= 0 || over || m.isPending} onClick={() => m.mutate()}>Qaytarishni tasdiqlash</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ShiftClose({ branch, shift }: { branch: string; shift: { id: string; opened_at: string; opening_cash: number } }) {
  const qc = useQueryClient();
  const [counted, setCounted] = useState("");
  const notify = useServerFn(notifyShiftClosed);
  const live = useQuery({
    queryKey: ["shift-live", shift.id],
    queryFn: async () => {
      const [rows, docs] = await Promise.all([
        allRows((a, b) => supabase.from("sales").select("total_uzs, payment, return_of").eq("shift_id", shift.id).order("id").range(a, b)),
        allRows((a, b) => supabase.from("cash_docs").select("amount, kind").eq("branch_id", branch).eq("currency", "UZS").eq("payment", "cash").gte("created_at", shift.opened_at).order("id").range(a, b)),
      ]);
      const sum = (f: (x: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((a, x) => a + Number(x.total_uzs), 0);
      const till = (k: string) => docs.filter((d) => d.kind === k).reduce((a, d) => a + Number(d.amount), 0);
      return { cash: sum((x) => x.payment === "cash"), card: sum((x) => x.payment === "card"), returns: -sum((x) => !!x.return_of), out: till("out"), in: till("in"), count: rows.filter((x) => !x.return_of).length };
    },
  });
  const close = useMutation({
    mutationFn: async () => { if (counted.trim() === "" || !(Number(counted) >= 0)) throw new Error("Kassadagi haqiqiy naqd pulni sanab kiriting"); const { error } = await supabase.rpc("close_shift", { _id: shift.id, _closing: Number(counted) }); if (error) throw error; notify({ data: { shiftId: shift.id } }).catch(() => {}); },
    onSuccess: () => { setCounted(""); qc.invalidateQueries(); toast.success("Kun yakunlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const l = live.data;
  if (live.isError) return <Panel title="Joriy smena"><p className="mb-3 text-sm text-destructive">Yuklanmadi: {errMsg(live.error)}</p><Button size="sm" variant="outline" onClick={() => void live.refetch()}>Qayta urinish</Button></Panel>;
  if (!l) return <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p>;
  const expected = Number(shift.opening_cash) + l.cash + l.in - l.out, diff = counted.trim() === "" ? null : Number(counted) - expected;
  return (
    <Panel title="Joriy smena">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Cheklar" value={l.count} />
        <Stat label="Naqd sotuv" value={fmtUZS(l.cash)} />
        <Stat label="Karta sotuv" value={fmtUZS(l.card)} />
        <Stat label="Qaytarishlar" value={fmtUZS(l.returns)} />
        <Stat accent label="Kassada bo'lishi kerak" value={fmtUZS(expected)} hint={`Boshlang'ich ${fmtUZS(Number(shift.opening_cash))}${l.in ? `, kirim ${fmtUZS(l.in)}` : ""}, chiqim ${fmtUZS(l.out)}`} />
      </div>
      <div className="mt-5 max-w-md space-y-3">
        <div><label htmlFor="counted" className="text-sm font-semibold">Kassadagi naqdni sanab yozing (so'm)</label><Input id="counted" type="number" min={0} inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value)} className="mt-1 h-14 text-center text-2xl font-bold" /></div>
        {diff !== null && <p className={`rounded-xl p-3 text-center font-semibold ${diff === 0 ? "bg-emerald-100 text-emerald-900" : diff < 0 ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>{diff === 0 ? "To'g'ri keldi" : `${diff < 0 ? "Kam" : "Ortiqcha"}: ${fmtUZS(Math.abs(diff))}`}</p>}
        <Button variant="hero" className="h-12 w-full" disabled={close.isPending || counted.trim() === ""} onClick={() => confirm(diff ? `Kassada ${fmtUZS(Math.abs(diff))} ${diff < 0 ? "kam" : "ortiqcha"}. Shunday yakunlansinmi?` : "Kun yakunlansinmi?") && close.mutate()}>Kunni yakunlash</Button>
      </div>
    </Panel>
  );
}
