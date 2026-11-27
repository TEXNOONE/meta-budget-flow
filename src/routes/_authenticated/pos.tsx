import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Panel, errMsg, useOpenShift, useStock } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SalesHistory, ShiftClose } from "@/components/PosTabs";

export const Route = createFileRoute("/_authenticated/pos")({
  head: () => ({ meta: [{ title: "POS kassa — MTG" }, { name: "description", content: "Filialda chakana savdo kassasi." }] }),
  component: Page,
});

type Item = { product_id: string; name: string; price: number; qty: number; max: number };

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const [pick, setPick] = useState("");
  const branch = me?.isMgr ? pick : (me?.branchId ?? "");
  const shift = useOpenShift(branch);
  const stock = useStock(branch);
  const [q, setQ] = useState("");
  const [opening, setOpening] = useState("");
  const [cart, setCart] = useState<Item[]>([]);
  const open = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("open_shift", { _b: branch, _opening: Number(opening || 0) }); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shift"] }); toast.success("Smena ochildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const sell = useMutation({
    mutationFn: async (payment: "cash" | "card") => {
      const { data: saleId, error } = await supabase.rpc("create_sale", { _b: branch, _payment: payment, _items: cart.map((c) => ({ product_id: c.product_id, qty: c.qty, price: c.price })) });
      if (error) throw error;
      if (saleId) notify({ data: { kind: "sale", id: saleId } }).catch(() => {});
    },
    onSuccess: () => { setCart([]); qc.invalidateQueries({ queryKey: ["stock"] }); qc.invalidateQueries({ queryKey: ["dash"] }); qc.invalidateQueries({ queryKey: ["pos-sales"] }); toast.success("Sotuv amalga oshirildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const add = (s: NonNullable<typeof stock.data>[number]) => {
    const max = Number(s.qty);
    setCart((c) => {
      const ex = c.find((x) => x.product_id === s.product_id);
      if (ex) return c.map((x) => (x === ex ? { ...x, qty: Math.min(max, x.qty + 1) } : x));
      return [...c, { product_id: s.product_id, name: s.products?.name ?? "", price: Number(s.products?.sale_price_uzs ?? 0), qty: 1, max }];
    });
  };
  const setQty = (id: string, d: number) => setCart((c) => c.map((x) => (x.product_id === id ? { ...x, qty: Math.max(1, Math.min(x.max, x.qty + d)) } : x)));
  const total = cart.reduce((s, c) => s + c.qty * c.price, 0);
  const items = (stock.data ?? []).filter((s) => Number(s.qty) > 0 && (s.products?.name ?? "").toLowerCase().includes(q.toLowerCase()));

  return (
    <AppShell title="POS kassa" roles={["owner", "seo", "cashier", "branch_manager"]} actions={me?.isMgr && <BranchPick noCentral value={pick} onChange={(v) => { setPick(v); setCart([]); }} />}>
      {!branch ? <p className="text-muted-foreground">{me?.isMgr ? "Filialni tanlang." : "Sizga filial biriktirilmagan."}</p>
        : !shift.data ? (
          <Panel title="Smena yopiq">
            <p className="mb-3 text-sm text-muted-foreground">Sotuvni boshlash uchun smenani oching. Kassadagi boshlang'ich naqd pulni kiriting.</p>
            <div className="flex gap-2"><Input type="number" placeholder="Boshlang'ich naqd (so'm)" value={opening} onChange={(e) => setOpening(e.target.value)} className="w-64" /><Button variant="hero" disabled={open.isPending} onClick={() => open.mutate()}>Smenani ochish</Button></div>
          </Panel>
        ) : (
          <Tabs defaultValue="sale">
          <TabsList className="mb-4">
            <TabsTrigger value="sale">Sotuv</TabsTrigger>
            <TabsTrigger value="history">Sotuvlar tarixi</TabsTrigger>
            <TabsTrigger value="return">Tovar qaytarish</TabsTrigger>
            <TabsTrigger value="close">Kunni yakunlash</TabsTrigger>
          </TabsList>
          <TabsContent value="history"><SalesHistory branch={branch} /></TabsContent>
          <TabsContent value="return"><SalesHistory branch={branch} onlyReturn /></TabsContent>
          <TabsContent value="close"><ShiftClose branch={branch} shift={{ id: shift.data.id, opened_at: shift.data.opened_at, opening_cash: Number(shift.data.opening_cash) }} /></TabsContent>
          <TabsContent value="sale">
          <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
            <div>
              <Input placeholder="Tovar qidirish…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((s) => (
                  <button key={s.product_id} onClick={() => add(s)} className="rounded-xl border bg-card p-4 text-left shadow-card transition hover:ring-2 hover:ring-primary">
                    <p className="font-semibold">{s.products?.name}</p>
                    <p className="font-display text-lg font-bold">{fmtUZS(Number(s.products?.sale_price_uzs ?? 0))}</p>
                    <p className="text-xs text-muted-foreground">Qoldiq: {fmtNum(Number(s.qty))} {s.products?.unit}</p>
                  </button>
                ))}
                {items.length === 0 && <p className="text-muted-foreground">Filialda sotish uchun tovar yo'q.</p>}
              </div>
            </div>
            <Panel title="Chek">
              <div className="space-y-2">
                {cart.length === 0 && <p className="text-sm text-muted-foreground">Tovar tanlang.</p>}
                {cart.map((c) => (
                  <div key={c.product_id} className="flex items-center gap-2 text-sm">
                    <div className="flex-1"><p className="font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{fmtUZS(c.price)}</p></div>
                    <Button size="icon" variant="outline" className="size-7" onClick={() => setQty(c.product_id, -1)}><Minus /></Button>
                    <span className="w-8 text-center">{c.qty}</span>
                    <Button size="icon" variant="outline" className="size-7" onClick={() => setQty(c.product_id, 1)}><Plus /></Button>
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => setCart(cart.filter((x) => x !== c))}><Trash2 /></Button>
                  </div>
                ))}
              </div>
              <div className="mt-4 border-t pt-4">
                <p className="flex justify-between font-display text-2xl font-bold"><span>Jami</span><span>{fmtUZS(total)}</span></p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button variant="hero" disabled={!cart.length || sell.isPending} onClick={() => sell.mutate("cash")}>Naqd</Button>
                  <Button variant="ink" disabled={!cart.length || sell.isPending} onClick={() => sell.mutate("card")}>Karta</Button>
                </div>
              </div>
            </Panel>
          </div>
          </TabsContent>
          </Tabs>
        )}
    </AppShell>
  );
}
