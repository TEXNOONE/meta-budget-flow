import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyShiftClosed } from "@/lib/telegram.functions";
import { supabase } from "@/integrations/supabase/client";
import { Stat } from "@/components/AppShell";
import { Panel, Table, errMsg } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type SaleRow = { id: string; total_uzs: number; payment: string; created_at: string; return_of: string | null; sale_items: { product_id: string; qty: number; price_uzs: number; products: { name: string; unit: string | null } | null }[] };

function useSales(branch: string) {
  return useQuery({
    queryKey: ["pos-sales", branch],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("id,total_uzs,payment,created_at,return_of,sale_items(product_id,qty,price_uzs,products(name,unit))").eq("branch_id", branch).order("created_at", { ascending: false }).limit(150);
      if (error) throw error;
      return (data ?? []) as unknown as SaleRow[];
    },
  });
}

export function SalesHistory({ branch, onlyReturn }: { branch: string; onlyReturn?: boolean }) {
  const sales = useSales(branch);
  const [ret, setRet] = useState<SaleRow | null>(null);
  const [q, setQ] = useState("");
  const all = sales.data ?? [];
  const returned = new Map<string, Map<string, number>>();
  for (const s of all) if (s.return_of) {
    const m = returned.get(s.return_of) ?? new Map<string, number>();
    for (const i of s.sale_items) m.set(i.product_id, (m.get(i.product_id) ?? 0) + Number(i.qty));
    returned.set(s.return_of, m);
  }
  const list = all.filter((s) => (onlyReturn ? !s.return_of : true) && (!q || s.id.startsWith(q.toLowerCase()) || s.sale_items.some((i) => (i.products?.name ?? "").toLowerCase().includes(q.toLowerCase()))));
  return (
    <>
      <Input placeholder={onlyReturn ? "Chek raqami yoki tovar nomi bo'yicha qidirish…" : "Qidirish…"} value={q} onChange={(e) => setQ(e.target.value)} className="mb-3 max-w-md" />
      <Table head={["Vaqt", "Chek", "Tovarlar", "To'lov", "Summa", ""]} empty={list.length === 0}>
        {list.map((s) => (
          <tr key={s.id} className="border-t">
            <td className="p-3 text-xs">{new Date(s.created_at).toLocaleString("uz-UZ")}</td>
            <td className="p-3 font-mono text-xs">#{s.id.slice(0, 8)}{s.return_of && <span className="ml-2 rounded bg-destructive/10 px-1.5 py-0.5 font-sans text-destructive">Qaytarish</span>}</td>
            <td className="p-3 text-xs">{s.sale_items.map((i) => `${i.products?.name} × ${fmtNum(Number(i.qty))}`).join(", ")}</td>
            <td className="p-3">{s.payment === "cash" ? "Naqd" : "Karta"}</td>
            <td className={`p-3 font-semibold ${Number(s.total_uzs) < 0 ? "text-destructive" : ""}`}>{fmtUZS(Number(s.total_uzs))}</td>
            <td className="p-2">{!s.return_of && <Button size="sm" variant="outline" onClick={() => setRet(s)}>Qaytarish</Button>}</td>
          </tr>
        ))}
      </Table>
      {ret && <ReturnDialog sale={ret} done={returned.get(ret.id) ?? new Map()} onClose={() => setRet(null)} />}
    </>
  );
}

function ReturnDialog({ sale, done, onClose }: { sale: SaleRow; done: Map<string, number>; onClose: () => void }) {
  const qc = useQueryClient();
  const lines = sale.sale_items.map((i) => ({ ...i, left: Number(i.qty) - (done.get(i.product_id) ?? 0) }));
  const [qty, setQty] = useState<Record<string, string>>({});
  const total = lines.reduce((a, l) => a + Math.min(l.left, Number(qty[l.product_id] || 0)) * Number(l.price_uzs), 0);
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("return_sale", { _sale: sale.id, _items: lines.map((l) => ({ product_id: l.product_id, qty: Number(qty[l.product_id] || 0) })).filter((x) => x.qty > 0) });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["pos-sales"] }); qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["shift-live"] }); toast.success("Tovar qaytarib olindi"); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Tovarni qaytarib olish — #{sale.id.slice(0, 8)}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {lines.map((l) => (
            <div key={l.product_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <div className="min-w-0"><p className="truncate font-semibold">{l.products?.name}</p><p className="text-xs text-muted-foreground">{fmtUZS(Number(l.price_uzs))} · qaytarish mumkin: {fmtNum(l.left)}</p></div>
              <Input type="number" min={0} max={l.left} disabled={l.left <= 0} className="w-24" value={qty[l.product_id] ?? ""} onChange={(e) => setQty({ ...qty, [l.product_id]: e.target.value })} />
            </div>
          ))}
          <p className="flex justify-between border-t pt-3 font-display text-lg font-bold"><span>Qaytariladigan summa ({sale.payment === "cash" ? "naqd" : "karta"})</span><span>{fmtUZS(total)}</span></p>
          <Button variant="hero" className="w-full" disabled={total <= 0 || m.isPending} onClick={() => m.mutate()}>Qaytarishni tasdiqlash</Button>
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
      const [{ data: s }, { data: d }] = await Promise.all([
        supabase.from("sales").select("total_uzs, payment, return_of").eq("shift_id", shift.id),
        supabase.from("cash_docs").select("amount").eq("branch_id", branch).eq("kind", "out").eq("currency", "UZS").gte("created_at", shift.opened_at),
      ]);
      const rows = s ?? [];
      const sum = (f: (x: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((a, x) => a + Number(x.total_uzs), 0);
      return { cash: sum((x) => x.payment === "cash"), card: sum((x) => x.payment === "card"), returns: -sum((x) => !!x.return_of), out: (d ?? []).reduce((a, x) => a + Number(x.amount), 0), count: rows.filter((x) => !x.return_of).length };
    },
  });
  const close = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("close_shift", { _id: shift.id, _closing: Number(counted || 0) }); if (error) throw error; notify({ data: { shiftId: shift.id } }).catch(() => {}); },
    onSuccess: () => { setCounted(""); qc.invalidateQueries(); toast.success("Kun yakunlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const l = live.data;
  if (!l) return null;
  const expected = Number(shift.opening_cash) + l.cash - l.out;
  return (
    <Panel title="Joriy smena">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Cheklar" value={l.count} />
        <Stat label="Naqd sotuv" value={fmtUZS(l.cash)} />
        <Stat label="Karta sotuv" value={fmtUZS(l.card)} />
        <Stat label="Qaytarishlar" value={fmtUZS(l.returns)} />
        <Stat accent label="Kassada bo'lishi kerak" value={fmtUZS(expected)} hint={`Boshlang'ich ${fmtUZS(Number(shift.opening_cash))}, chiqim ${fmtUZS(l.out)}`} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Input type="number" placeholder="Kassadagi haqiqiy naqd (so'm)" value={counted} onChange={(e) => setCounted(e.target.value)} className="w-72" />
        <Button variant="hero" disabled={close.isPending} onClick={() => confirm("Kun yakunlansinmi?") && close.mutate()}>Kunni yakunlash</Button>
      </div>
    </Panel>
  );
}
