import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Banknote, CheckCircle2, CreditCard, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { cashHints, loadPrinter, printHtml, receiptHtml, savePrinter, type PrinterSettings, type Receipt } from "@/lib/pos";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Reads a saved sale back and prints it, so the paper always matches the books. */
export async function printSale(id: string) {
  const { data: s, error } = await supabase.from("sales").select("number, total_uzs, discount_uzs, cash_given, cashier_name, payment, created_at, return_of, branches(name, address, phone), sale_items(qty, price_uzs, list_price, products(name, unit))").eq("id", id).single();
  if (error) throw error;
  let returnOf: number | null = null;
  if (s.return_of) { const o = await supabase.from("sales").select("number").eq("id", s.return_of).single(); if (o.error) throw o.error; returnOf = o.data.number; }
  const back = returnOf !== null;
  const r: Receipt = {
    branch: { name: s.branches?.name ?? "", address: s.branches?.address ?? null, phone: s.branches?.phone ?? null }, number: s.number, date: s.created_at, cashier: s.cashier_name, payment: s.payment, returnOf,
    items: s.sale_items.map((i) => ({ name: i.products?.name ?? "", unit: i.products?.unit ?? "", qty: Number(i.qty), price: Number(i.price_uzs), list: Number(back ? i.price_uzs : (i.list_price ?? i.price_uzs)) })),
    total: Number(s.total_uzs), discount: Number(s.discount_uzs), given: s.cash_given === null ? null : Number(s.cash_given),
  };
  await printHtml(receiptHtml(r, loadPrinter()));
}
export function usePrintSale() { return useMutation({ mutationFn: printSale, onError: (e) => toast.error(`Chek chiqmadi: ${errMsg(e)}`) }); }

export function PayDialog({ payment, total, busy, onPay, onClose }: { payment: "cash" | "card"; total: number; busy: boolean; onPay: (given: number | null) => void; onClose: () => void }) {
  const [given, setGiven] = useState("");
  const g = given === "" ? total : Number(given), short = payment === "cash" && !(g >= total);
  const pay = () => { if (!busy && !short) onPay(payment === "cash" && given !== "" ? g : null); };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="grid-cols-1 sm:max-w-md">
        <DialogHeader><DialogTitle>{payment === "cash" ? "Naqd to'lov" : "Karta bilan to'lov"}</DialogTitle><DialogDescription>{payment === "cash" ? "Mijoz bergan pulni kiriting, qaytim o'zi chiqadi." : "Avval terminaldan pulni yeching, o'tgach tasdiqlang."}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); pay(); }}>
          <div className="rounded-2xl bg-ink p-4 text-center text-ink-foreground"><p className="text-sm opacity-70">To'lash kerak</p><p className="font-display text-4xl font-bold">{fmtUZS(total)}</p></div>
          {payment === "cash" && <>
            <div><Label htmlFor="given">Mijoz berdi (so'm)</Label><Input id="given" autoFocus type="number" min={0} inputMode="numeric" className="h-14 text-center text-2xl font-bold" placeholder={String(total)} value={given} onChange={(e) => setGiven(e.target.value)} /></div>
            <div className="flex flex-wrap gap-2">{cashHints(total).map((v) => <Button key={v} type="button" variant={g === v && given !== "" ? "default" : "outline"} className="flex-1" onClick={() => setGiven(String(v))}>{v === total ? "Aynan" : fmtNum(v)}</Button>)}</div>
            <div className={`flex items-center justify-between rounded-2xl p-4 ${short ? "bg-red-100 text-red-900" : "bg-emerald-100 text-emerald-900"}`}><span className="font-semibold">{short ? "Yetmayapti" : "Qaytim"}</span><span className="font-display text-3xl font-bold">{fmtUZS(Math.abs((g || 0) - total))}</span></div>
          </>}
          <Button type="submit" variant="hero" className="h-14 w-full text-lg" autoFocus={payment === "card"} disabled={busy || short}>{busy ? "Saqlanmoqda…" : payment === "cash" ? "Sotish" : "Pul o'tdi, sotish"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type DoneSale = { id: string; total: number; payment: "cash" | "card"; given: number | null };
export function DoneDialog({ s, onClose }: { s: DoneSale; onClose: () => void }) {
  const print = usePrintSale();
  const first = useRef(true);
  const { mutate } = print;
  useEffect(() => { if (first.current) { first.current = false; if (loadPrinter().auto) mutate(s.id); } }, [mutate, s.id]);
  const change = s.given !== null ? s.given - s.total : 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 text-center sm:max-w-md">
        <DialogHeader><CheckCircle2 className="mx-auto size-14 text-emerald-600" /><DialogTitle className="text-center text-2xl">Sotildi</DialogTitle><DialogDescription className="flex items-center justify-center gap-2 text-base">{s.payment === "cash" ? <Banknote className="size-4" /> : <CreditCard className="size-4" />}{fmtUZS(s.total)}</DialogDescription></DialogHeader>
        {change > 0 && <div className="rounded-2xl bg-emerald-100 p-4 text-emerald-900"><p className="text-sm">Qaytim bering</p><p className="font-display text-4xl font-bold">{fmtUZS(change)}</p></div>}
        <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="h-12" disabled={print.isPending} onClick={() => print.mutate(s.id)}><Printer /> Chekni chiqarish</Button><Button variant="hero" className="h-12" autoFocus onClick={onClose}>Yangi sotuv</Button></div>
      </DialogContent>
    </Dialog>
  );
}

export function PrinterDialog({ branch, onClose }: { branch: { name: string; address: string | null; phone: string | null }; onClose: () => void }) {
  const [s, setS] = useState<PrinterSettings>(loadPrinter);
  const test = useMutation({
    mutationFn: () => printHtml(receiptHtml({ branch, number: 0, date: new Date().toISOString(), cashier: "Sinov", payment: "cash", returnOf: null, items: [{ name: "Sinov tovari", unit: "dona", qty: 2, price: 10000, list: 10000 }], total: 20000, discount: 0, given: 50000 }, s)),
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>Chek printeri</DialogTitle><DialogDescription>Sozlama faqat shu qurilmada saqlanadi.</DialogDescription></DialogHeader>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><Checkbox checked={s.auto} onCheckedChange={(v) => setS({ ...s, auto: v === true })} />Sotuvdan keyin chek o'zi chiqsin</label>
        <div><Label>Qog'oz eni</Label><div className="mt-1 flex gap-2">{([80, 58] as const).map((w) => <Button key={w} variant={s.width === w ? "default" : "outline"} className="flex-1" onClick={() => setS({ ...s, width: w })}>{w} mm</Button>)}</div></div>
        <div><Label htmlFor="pr-foot">Chek pastidagi yozuv</Label><Input id="pr-foot" maxLength={120} value={s.footer} onChange={(e) => setS({ ...s, footer: e.target.value })} /></div>
        <div className="rounded-xl border p-3 text-sm"><p><b>Filial:</b> {branch.name}</p><p><b>Manzil:</b> {branch.address || "kiritilmagan"}</p><p><b>Telefon:</b> {branch.phone || "kiritilmagan"}</p><p className="mt-1 text-xs text-muted-foreground">Bular "Filiallar" bo'limidan olinadi.</p></div>
        <DialogFooter className="gap-2"><Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}><Printer /> Sinov cheki</Button><Button variant="hero" onClick={() => { savePrinter(s); toast.success("Saqlandi"); onClose(); }}>Saqlash</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
