import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { CURRENCIES, Pick, errMsg, useBranches, useProducts, useStock } from "@/components/erp";
import { fmtMoney, fmtNum } from "@/lib/brand";
import { catalog, docProblem, docTotal, lastPrice, supplierProducts, tashkentToday, type DocLine } from "@/lib/purchase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type PurchaseRow = {
  id: string; number: number; date: string; expected_date: string | null; created_at: string; created_by: string | null; currency: string; rate: number; total: number; status: string;
  supplier_id: string | null; note: string | null; paid: number | null; debt: number;
  purchase_items: { product_id: string; qty: number; price: number; products: { name: string; unit: string } | null }[];
};
type Opt = { id: string; name: string };
const curLabel = (c: string) => (c === "USD" ? "$" : "so'm");

/** New order / edit order. `from` = edited order, or a source document when `copy` is set. */
export function PurchaseForm({ from, copy, supplier, suppliers, rate, history, onClose }: { from: PurchaseRow | null; copy: boolean; supplier?: string | undefined; suppliers: Opt[]; rate: number; history: PurchaseRow[]; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const products = useProducts();
  const central = (useBranches().data ?? []).find((b) => b.is_central)?.id ?? "";
  const stock = new Map((useStock(central).data ?? []).map((s) => [s.product_id, Number(s.qty)]));
  const editId = from && !copy ? from.id : null;
  const [f, setF] = useState({ supplier: from?.supplier_id ?? supplier ?? "", currency: from?.currency ?? "USD", rate: String(editId && from ? Number(from.rate) : rate), date: tashkentToday(), expected: (editId && from?.expected_date) || "", note: (editId && from?.note) || "", paid: "" });
  const [lines, setLines] = useState<DocLine[]>(() => (from?.purchase_items ?? []).map((i) => ({ product_id: i.product_id, qty: String(Number(i.qty)), price: String(Number(i.price)) })));
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p])), [products.data]);
  const mine = useMemo(() => supplierProducts(history, f.supplier), [history, f.supplier]);
  const active = useMemo(() => (products.data ?? []).filter((p) => !p.archived), [products.data]);
  const [tab, setTab] = useState<"mine" | "all" | null>(null); // null = the supplier's products when there are any
  const onlyMine = (tab ?? (mine.size ? "mine" : "all")) === "mine";
  const shown = useMemo(() => catalog(active, mine, q, onlyMine), [active, mine, q, onlyMine]);
  const qtyOf = new Map(lines.map((l) => [l.product_id, l.qty]));
  const add = (id: string) => {
    const at = lines.findIndex((l) => l.product_id === id);
    setLines(at >= 0 ? lines.map((l, i) => (i === at ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l)) : [...lines, { product_id: id, qty: "1", price: String(lastPrice(history, id, f.currency, f.supplier) ?? "") }]);
    setQ("");
  };
  const upd = (i: number, k: "qty" | "price", v: string) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const total = docTotal(lines);
  const debt = f.paid === "" ? 0 : total - Number(f.paid);
  const nameOf = (id: string) => byId.get(id)?.name ?? "Tovar";

  const save = useMutation({
    mutationFn: async (receive: boolean) => {
      const bad = docProblem({ supplier: f.supplier, rate: Number(f.rate), lines }, nameOf);
      if (bad) throw new Error(bad);
      if (receive && debt < 0) throw new Error("To'lov hujjat summasidan katta");
      const { data, error } = await supabase.rpc("save_purchase", {
        _id: editId, _receive: receive, _paid: f.paid === "" ? null : Number(f.paid),
        _doc: { supplier_id: f.supplier, currency: f.currency, rate: Number(f.rate), date: f.date, expected_date: f.expected, note: f.note },
        _items: lines.map((l) => ({ product_id: l.product_id, qty: Number(l.qty), price: Number(l.price) })),
      });
      if (error) throw error;
      if (receive) notify({ data: { kind: "purchase", id: data } }).catch(() => {});
      return receive;
    },
    onSuccess: (receive) => { qc.invalidateQueries(); toast.success(receive ? "Tovar markaziy omborga kirim qilindi" : "Buyurtma saqlandi. Tovar kelganda \"Qabul qilish\"ni bosing"); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{editId && from ? `Buyurtma №${from.number}` : "Yangi xarid"}</DialogTitle>
          <DialogDescription>Tovar hali kelmagan bo'lsa buyurtma qilib saqlang, kelgan bo'lsa omborga qabul qiling.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label>Ta'minotchi</Label><Pick value={f.supplier} onChange={(v) => { setF({ ...f, supplier: v }); setTab(null); }} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} /></div>
            <div><Label htmlFor="p-date">Hujjat sanasi</Label><Input id="p-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div><Label htmlFor="p-exp">Kutilayotgan sana</Label><Input id="p-exp" type="date" value={f.expected} onChange={(e) => setF({ ...f, expected: e.target.value })} /></div>
            <div><Label>Valyuta</Label><Pick value={f.currency} onChange={(v) => { setF({ ...f, currency: v, paid: "" }); if (lines.length) { setLines(lines.map((l) => ({ ...l, price: "" }))); toast.info("Valyuta o'zgardi: narxlarni qayta kiriting"); } }} options={CURRENCIES} /></div>
            <div><Label htmlFor="p-rate">Kurs (1 $ = so'm)</Label><Input id="p-rate" type="number" min={0} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>
            <div><Label htmlFor="p-note">Izoh</Label><Input id="p-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          </div>

          <div className="rounded-xl border">
            <div className="flex flex-wrap items-center gap-2 border-b p-2">
              <div className="relative min-w-52 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" aria-label="Tovar qidirish" placeholder="Tovar qo'shish: nomi, artikul yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const hit = active.find((p) => p.barcode === q.trim()) ?? (q.trim() ? shown[0] : undefined); if (hit) add(hit.id); } }} />
              </div>
              {([["mine", `Shu ta'minotchi tovarlari (${mine.size})`], ["all", `Hamma tovar (${active.length})`]] as const).map(([k, l]) => (
                <Button key={k} type="button" size="sm" variant={!q.trim() && onlyMine === (k === "mine") ? "default" : "outline"} disabled={k === "mine" && !f.supplier} onClick={() => { setTab(k); setQ(""); }}>{l}</Button>
              ))}
            </div>
            <div className="max-h-52 overflow-y-auto" role="group" aria-label="Tovarlar ro'yxati">
              {products.isPending ? <p className="p-4 text-center text-sm text-muted-foreground">Yuklanmoqda…</p> : shown.slice(0, 200).map((p) => {
                const price = lastPrice(history, p.id, f.currency, f.supplier), n = qtyOf.get(p.id);
                return (
                  <button key={p.id} type="button" className={`flex w-full items-center gap-3 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted ${n !== undefined ? "bg-emerald-50" : ""}`} onClick={() => add(p.id)}>
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span>{(p.sku || p.brand) && <span className="block truncate text-xs text-muted-foreground">{[p.sku, p.brand].filter(Boolean).join(" · ")}</span>}</span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">omborda {fmtNum(stock.get(p.id) ?? 0)} {p.unit}{price !== null && <span className="block">oxirgi narx {fmtMoney(price, f.currency)}</span>}</span>
                    {n !== undefined ? <span className="w-14 shrink-0 text-right text-xs font-semibold text-emerald-700">+{n || 0}</span> : <Plus className="ml-10 size-4 shrink-0 text-primary" />}
                  </button>
                );
              })}
              {shown.length > 200 && <p className="p-2 text-center text-xs text-muted-foreground">Yana {shown.length - 200} ta tovar bor, qidiruvdan foydalaning.</p>}
              {products.isSuccess && !shown.length && <p className="p-4 text-center text-sm text-muted-foreground">{q.trim() ? "Bunday tovar topilmadi. Uni avval \"Tovarlar\" bo'limida qo'shing." : onlyMine ? "Bu ta'minotchidan hali tovar olinmagan. \"Hamma tovar\"dan tanlang, keyingi safar shu yerda chiqadi." : "Hali tovar yo'q. Uni \"Tovarlar\" bo'limida qo'shing."}</p>}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2 pl-3">№</th><th className="p-2">Tovar</th><th className="p-2">Omborda</th><th className="p-2">Soni</th><th className="p-2">Narx, {curLabel(f.currency)}</th><th className="p-2 text-right">Summa</th><th /></tr></thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.product_id} className="border-t">
                    <td className="p-2 pl-3 text-muted-foreground">{i + 1}</td>
                    <td className="p-2 font-medium">{nameOf(l.product_id)}</td>
                    <td className="p-2 text-muted-foreground">{fmtNum(stock.get(l.product_id) ?? 0)}</td>
                    <td className="p-2"><Input className="w-24" type="number" min={0} aria-label="Soni" value={l.qty} onChange={(e) => upd(i, "qty", e.target.value)} /></td>
                    <td className="p-2"><Input className="w-28" type="number" min={0} aria-label="Narx" value={l.price} onChange={(e) => upd(i, "price", e.target.value)} /></td>
                    <td className="whitespace-nowrap p-2 text-right font-semibold">{fmtMoney((Number(l.qty) || 0) * (Number(l.price) || 0), f.currency)}</td>
                    <td className="p-1"><Button size="icon" variant="ghost" aria-label="Qatorni o'chirish" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!lines.length && <p className="p-6 text-center text-sm text-muted-foreground">Yuqoridagi ro'yxatdan tovarni bosing.</p>}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-60"><Label htmlFor="p-paid">Qabul paytida to'lov ({curLabel(f.currency)})</Label><Input id="p-paid" type="number" min={0} placeholder="Bo'sh = to'liq to'lanadi" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /></div>
            <div className="text-right"><p className="text-lg font-bold">Jami: {fmtMoney(total, f.currency)}</p>
              {f.paid !== "" && debt !== 0 && <p className="text-sm font-semibold text-destructive">{debt > 0 ? `Qarz qoladi: ${fmtMoney(debt, f.currency)}` : "To'lov jamidan katta"}</p>}</div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>Buyurtma qilib saqlash</Button>
          <Button variant="hero" disabled={save.isPending} onClick={() => save.mutate(true)}>Omborga qabul qilish</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Received or cancelled document: positions, payments and actions. */
export function PurchaseView({ p, supplier, isOwner, onCopy, onClose }: { p: PurchaseRow; supplier: string; isOwner: boolean; onCopy: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const [mode, setMode] = useState<"" | "pay" | "cancel">("");
  const [pay, setPay] = useState({ amount: String(p.debt), date: tashkentToday() });
  const pays = useQuery({ queryKey: ["purchase-payments", p.id], queryFn: async () => { const { data, error } = await supabase.from("cash_docs").select("id, date, kind, amount, currency, supplier_id").eq("purchase_id", p.id).order("created_at"); if (error) throw error; return data; } });
  const done = (msg: string) => { qc.invalidateQueries(); toast.success(msg); onClose(); };
  const savePay = useMutation({
    mutationFn: async () => {
      const amount = Number(pay.amount);
      if (!(amount > 0)) throw new Error("Summani kiriting");
      if (amount > p.debt + 0.005) throw new Error(`Qarzdan ko'p: qarz ${fmtMoney(p.debt, p.currency)}`);
      const { data, error } = await supabase.from("cash_docs").insert({ kind: "out", category: "xarid", currency: p.currency, amount, date: pay.date, supplier_id: p.supplier_id, purchase_id: p.id, note: `Xarid №${p.number} uchun to'lov — ${supplier}` }).select("id").single();
      if (error) throw error;
      notify({ data: { kind: "cash_doc", id: data.id } }).catch(() => {});
    },
    onSuccess: () => done("To'lov saqlandi"), onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: async (refund: boolean) => { const { error } = await supabase.rpc("cancel_purchase", { _id: p.id, _refund: refund }); if (error) throw error; },
    onSuccess: () => done("Xarid bekor qilindi, tovar ombordan chiqarildi"), onError: (e) => toast.error(errMsg(e)),
  });
  const posted = p.status === "posted";
  // Money tied to this document; general supplier payments stay on the supplier's account when it is cancelled.
  const own = Number(p.paid ?? p.total) + (pays.data ?? []).filter((d) => d.supplier_id).reduce((a, d) => a + (d.kind === "out" ? 1 : -1) * Number(d.amount), 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Xarid №{p.number} — {supplier}</DialogTitle>
          <DialogDescription>{p.date} · kurs {fmtNum(Number(p.rate))} · {posted ? "Omborga qabul qilingan" : "Bekor qilingan"}{p.note ? ` · ${p.note}` : ""}</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2 pl-3">№</th><th className="p-2">Tovar</th><th className="p-2 text-right">Soni</th><th className="p-2 text-right">Narx</th><th className="p-2 pr-3 text-right">Summa</th></tr></thead>
            <tbody>{p.purchase_items.map((i, k) => <tr key={k} className="border-t"><td className="p-2 pl-3 text-muted-foreground">{k + 1}</td><td className="p-2 font-medium">{i.products?.name}</td><td className="p-2 text-right">{fmtNum(Number(i.qty))} {i.products?.unit}</td><td className="p-2 text-right">{fmtMoney(Number(i.price), p.currency)}</td><td className="p-2 pr-3 text-right font-semibold">{fmtMoney(Number(i.qty) * Number(i.price), p.currency)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap justify-between gap-4 text-sm">
          <div className="space-y-1"><p className="font-semibold">Shu hujjat to'lovlari</p>
            {pays.isError ? <p className="text-destructive">To'lovlar yuklanmadi</p> : pays.data?.length ? pays.data.map((d) => <p key={d.id} className="text-muted-foreground">{d.date}: {d.kind === "in" ? "qaytdi " : ""}{fmtMoney(Number(d.amount), d.currency)}</p>) : <p className="text-muted-foreground">Hujjatga bog'langan to'lov yo'q</p>}</div>
          <div className="text-right"><p className="text-lg font-bold">Jami: {fmtMoney(Number(p.total), p.currency)}</p>{posted && <><p>To'langan: {fmtMoney(Number(p.total) - p.debt, p.currency)}</p><p className={p.debt > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}>Qarz: {fmtMoney(p.debt, p.currency)}</p></>}</div>
        </div>
        {mode === "pay" && (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
            <div><Label htmlFor="v-sum">Summa ({curLabel(p.currency)})</Label><Input id="v-sum" type="number" min={0} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
            <div><Label htmlFor="v-date">Sana</Label><Input id="v-date" type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></div>
            <Button variant="hero" disabled={savePay.isPending} onClick={() => savePay.mutate()}>To'lovni saqlash</Button>
          </div>
        )}
        {mode === "cancel" && (
          <div className="space-y-3 rounded-xl border border-destructive/40 p-3 text-sm">
            <p><b>Tovarlar markaziy ombordan chiqariladi.</b> {own > 0 ? `Shu hujjatga to'langan ${fmtMoney(own, p.currency)} nima bo'ldi?` : "Shu hujjatga alohida pul to'lanmagan."}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={cancel.isPending || !pays.isSuccess} onClick={() => cancel.mutate(true)}>{own > 0 ? "Pul kassaga qaytdi" : "Ha, bekor qilish"}</Button>
              {own > 0 && <Button variant="outline" disabled={cancel.isPending || !pays.isSuccess} onClick={() => cancel.mutate(false)}>Pul ta'minotchida qoldi</Button>}
              <Button variant="ghost" onClick={() => setMode("")}>Yo'q, qolsin</Button>
            </div>
          </div>
        )}
        <DialogFooter className="items-center gap-2">
          <DocPdf kind="purchase" id={p.id} />
          <Button variant="outline" onClick={onCopy}>Nusxa olish</Button>
          {posted && isOwner && <Button variant="outline" onClick={() => setMode(mode === "cancel" ? "" : "cancel")}>Bekor qilish</Button>}
          {posted && p.debt > 0 && p.supplier_id && <Button variant="hero" onClick={() => setMode(mode === "pay" ? "" : "pay")}>To'lov qilish</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
