import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Banknote, Camera, CreditCard, Minus, PauseCircle, Plus, Printer, Search, ShoppingCart, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { AppShell, useMe } from "@/components/AppShell";
import { BarcodeCamera } from "@/components/BarcodeCamera";
import { DoneDialog, PayDialog, PrinterDialog, type DoneSale } from "@/components/PosPay";
import { SalesHistory, ShiftClose } from "@/components/PosTabs";
import { useImageUrls } from "@/components/ProductImages";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Panel, errMsg, useBranches, useOpenShift, useStock } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { byCode } from "@/lib/inventory";
import { addToCart, cartGross, lineSum, setCartQty, type CartLine } from "@/lib/pos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/pos")({
  head: () => ({ meta: [{ title: "POS kassa — MTG" }, { name: "description", content: "Filialda chakana savdo kassasi." }] }),
  component: Page,
});

const store = {
  get<T>(k: string, d: T): T { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const hhmm = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Page() {
  const me = useMe().data;
  const branches = useBranches();
  const shops = (branches.data ?? []).filter((b) => !b.is_central);
  const [pick, setPick] = useState(() => store.get<string>("mtg-pos-branch", ""));
  const branchId = !me ? "" : me.isMgr ? (shops.some((b) => b.id === pick) ? pick : shops.length === 1 ? (shops[0]?.id ?? "") : "") : (me.branchId ?? "");
  const branch = (branches.data ?? []).find((b) => b.id === branchId);
  const choose = (v: string) => { setPick(v); store.set("mtg-pos-branch", v); };
  return (
    <AppShell title={branch ? `POS kassa — ${branch.name}` : "POS kassa"} roles={["owner", "seo", "cashier", "branch_manager"]} actions={me?.isMgr && shops.length > 1 && <BranchPick noCentral value={branchId} onChange={choose} />}>
      {branches.isError ? <Fail e={branches.error} retry={() => void branches.refetch()} /> : !me || branches.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p>
        : branch ? <Till key={branch.id} branch={branch} canDiscount={me.isMgr || me.role === "branch_manager"} />
        : !me.isMgr ? <p className="rounded-2xl border bg-card p-6 text-muted-foreground">Sizga filial biriktirilmagan. Rahbarga ayting.</p>
        : <div><p className="mb-3 font-semibold">Qaysi filialda sotamiz?</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{shops.map((b) => <button key={b.id} className="flex items-center gap-3 rounded-2xl border bg-card p-5 text-left text-lg font-bold shadow-card transition hover:ring-2 hover:ring-primary" onClick={() => choose(b.id)}><Store className="text-primary" />{b.name}</button>)}</div>{!shops.length && <p className="text-muted-foreground">Avval "Filiallar" bo'limida filial qo'shing.</p>}</div>}
    </AppShell>
  );
}

const Fail = ({ e, retry }: { e: unknown; retry: () => void }) => <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Kassa yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(e)}</p><Button variant="outline" size="sm" onClick={retry}>Qayta urinish</Button></div>;

function Till({ branch, canDiscount }: { branch: { id: string; name: string; address: string | null; phone: string | null }; canDiscount: boolean }) {
  const qc = useQueryClient();
  const shift = useOpenShift(branch.id);
  const [opening, setOpening] = useState("");
  const [printer, setPrinter] = useState(false);
  const open = useMutation({
    mutationFn: async () => { if (opening.trim() === "" || !(Number(opening) >= 0)) throw new Error("Kassadagi naqd pulni kiriting. Pul bo'lmasa, 0 yozing"); const { error } = await supabase.rpc("open_shift", { _b: branch.id, _opening: Number(opening) }); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["shift"] }); toast.success("Smena ochildi"); }, onError: (e) => toast.error(errMsg(e)),
  });
  if (shift.isError) return <Fail e={shift.error} retry={() => void shift.refetch()} />;
  if (shift.isPending) return <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p>;
  if (!shift.data) return (
    <div className="mx-auto max-w-md"><Panel title="Smena yopiq">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); open.mutate(); }}>
        <p className="text-sm text-muted-foreground">Sotishni boshlash uchun kassadagi naqd pulni sanab kiriting.</p>
        <div><Label htmlFor="opening">Kassadagi naqd pul (so'm)</Label><Input id="opening" autoFocus type="number" min={0} inputMode="numeric" className="h-14 text-center text-2xl font-bold" placeholder="0" value={opening} onChange={(e) => setOpening(e.target.value)} /></div>
        <Button type="submit" variant="hero" className="h-12 w-full" disabled={open.isPending}>Smenani ochish</Button>
      </form>
    </Panel></div>
  );
  return (
    <Tabs defaultValue="sale">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="sale">Sotuv</TabsTrigger><TabsTrigger value="history">Cheklar</TabsTrigger><TabsTrigger value="return">Tovar qaytarish</TabsTrigger><TabsTrigger value="close">Kunni yakunlash</TabsTrigger></TabsList>
        <div className="flex items-center gap-3 text-sm"><span className="text-muted-foreground"><span className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500" />Smena ochiq: {hhmm(shift.data.opened_at)}</span><Button size="sm" variant="outline" onClick={() => setPrinter(true)}><Printer /> Printer</Button></div>
      </div>
      {/* Stays mounted, so looking at old receipts does not lose the current one. */}
      <TabsContent value="sale" forceMount className="data-[state=inactive]:hidden"><SaleTab branchId={branch.id} canDiscount={canDiscount} /></TabsContent>
      <TabsContent value="history"><SalesHistory branch={branch.id} /></TabsContent>
      <TabsContent value="return"><SalesHistory branch={branch.id} onlyReturn /></TabsContent>
      <TabsContent value="close"><ShiftClose branch={branch.id} shift={{ id: shift.data.id, opened_at: shift.data.opened_at, opening_cash: Number(shift.data.opening_cash) }} /></TabsContent>
      {printer && <PrinterDialog branch={branch} onClose={() => setPrinter(false)} />}
    </Tabs>
  );
}

type Held = { at: string; cart: CartLine[] };
function SaleTab({ branchId, canDiscount }: { branchId: string; canDiscount: boolean }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const stock = useStock(branchId);
  const cartKey = `mtg-pos-cart-${branchId}`, heldKey = `mtg-pos-held-${branchId}`;
  const [saved, setSaved] = useState<CartLine[]>(() => store.get(cartKey, []));
  const [held, setHeld] = useState<Held[]>(() => store.get(heldKey, []));
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [cam, setCam] = useState(false);
  const [disc, setDisc] = useState("");
  const [pay, setPay] = useState<"cash" | "card" | null>(null);
  const [done, setDone] = useState<DoneSale | null>(null);
  const search = useRef<HTMLInputElement>(null);
  // One key per attempt: if the answer is lost and the cashier presses again, the server returns the same sale.
  const attempt = useRef({ sig: "", key: "" });
  useEffect(() => store.set(cartKey, saved), [cartKey, saved]);
  useEffect(() => store.set(heldKey, held), [heldKey, held]);

  const goods = useMemo(() => (stock.data ?? []).filter((s) => Number(s.qty) > 0 && s.products).map((s) => ({ id: s.product_id, qty: Number(s.qty), name: s.products?.name ?? "", unit: s.products?.unit ?? "", price: Number(s.products?.sale_price_uzs ?? 0), sku: s.products?.sku ?? null, barcode: s.products?.barcode ?? null, brand: s.products?.brand ?? null, group: s.products?.group_name ?? null, image: s.products?.images?.[0] })).sort((a, b) => a.name.localeCompare(b.name)), [stock.data]);
  // Prices and stock are always today's, even in a receipt left open since yesterday.
  const cart = useMemo(() => (stock.data ? saved.flatMap((l) => { const g = goods.find((x) => x.id === l.product_id); return g ? [{ ...l, name: g.name, unit: g.unit, price: g.price, max: g.qty, qty: Math.min(l.qty, g.qty) }] : []; }) : saved), [saved, goods, stock.data]);
  const setCart = (f: (c: CartLine[]) => CartLine[]) => setSaved(f(cart));
  const groups = [...new Set(goods.map((g) => g.group).filter((g): g is string => !!g))].sort();
  const s = q.trim().toLowerCase();
  const shown = goods.filter((g) => (s ? [g.name, g.brand, g.sku, g.barcode].some((v) => v?.toLowerCase().includes(s)) : !group || g.group === group)).slice(0, 120);
  const imgs = useImageUrls(shown.map((g) => g.image).filter((i): i is string => !!i)).data ?? {};
  const gross = cartGross(cart), discount = canDiscount && cart.length ? Math.round(Number(disc) || 0) : 0, total = gross - discount;
  const badDisc = discount < 0 || (cart.length > 0 && discount >= gross);

  const add = (g: (typeof goods)[number]) => {
    if (!(g.price > 0)) { toast.error(`"${g.name}" narxi qo'yilmagan. Rahbar "Tovarlar va narxlar"da narx qo'yishi kerak`); return; }
    if ((cart.find((l) => l.product_id === g.id)?.qty ?? 0) >= g.qty) { toast.error(`"${g.name}": filialda faqat ${fmtNum(g.qty)} ${g.unit} bor`); return; }
    setCart((c) => addToCart(c, { product_id: g.id, name: g.name, unit: g.unit, price: g.price, max: g.qty }));
  };
  const scan = (code: string) => { const g = byCode(goods, code); if (g) add(g); else toast.error(`Bu filialda bunday kodli tovar yo'q: ${code}`); };
  const clear = () => { setSaved([]); setDisc(""); setPay(null); };
  const sell = useMutation({
    mutationFn: async (v: { payment: "cash" | "card"; given: number | null }) => {
      const items = cart.map((c) => ({ product_id: c.product_id, qty: c.qty, price: c.price })), sig = JSON.stringify([items, discount, v]);
      if (attempt.current.sig !== sig) attempt.current = { sig, key: crypto.randomUUID() };
      const { data, error } = await supabase.rpc("pos_sale", { _b: branchId, _payment: v.payment, _items: items, _discount: discount, _given: v.given, _key: attempt.current.key });
      if (error) throw error;
      notify({ data: { kind: "sale", id: data } }).catch(() => {});
      return { id: data, total, ...v };
    },
    onSuccess: (r) => { attempt.current = { sig: "", key: "" }; clear(); setCam(false); setDone(r); for (const k of ["stock", "stock-all", "dash", "pos-sales", "shift-live"]) void qc.invalidateQueries({ queryKey: [k] }); },
    onError: (e) => { void stock.refetch(); setPay(null); toast.error(errMsg(e)); },
  });
  if (stock.isError) return <Fail e={stock.error} retry={() => void stock.refetch()} />;
  if (stock.isPending) return <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p>;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <div className="mb-3 flex gap-2">
          <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input ref={search} autoFocus className="h-12 pl-10 text-base" aria-label="Skaner yoki qidiruv" placeholder="Skanerlang yoki nomini yozing" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
              if (e.key !== "Enter" || !s) return;
              e.preventDefault();
              if (byCode(goods, q) || /^\d{6,14}$/.test(s)) { scan(q); setQ(""); } else if (shown.length === 1 && shown[0]) { add(shown[0]); setQ(""); }
            }} /></div>
          <Button variant={cam ? "default" : "outline"} className="h-12" onClick={() => setCam(!cam)}><Camera /><span className="hidden sm:inline">{cam ? "Yopish" : "Kamera"}</span></Button>
        </div>
        {cam && <div className="mb-3"><BarcodeCamera onCode={scan} /></div>}
        {groups.length > 0 && !s && <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{["", ...groups].map((g) => <Button key={g} size="sm" className="shrink-0" variant={group === g ? "default" : "outline"} onClick={() => setGroup(g)}>{g || "Hammasi"}</Button>)}</div>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((g) => { const n = cart.find((l) => l.product_id === g.id)?.qty, url = g.image ? imgs[g.image] : undefined; return (
            <button key={g.id} onClick={() => add(g)} className={`relative flex flex-col overflow-hidden rounded-2xl border bg-card text-left shadow-card transition hover:ring-2 hover:ring-primary ${n ? "ring-2 ring-primary" : ""}`}>
              {url && <img src={url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />}
              {n && <span className="absolute right-2 top-2 grid min-w-7 place-items-center rounded-full bg-primary px-2 py-0.5 text-sm font-bold text-primary-foreground">{fmtNum(n)}</span>}
              <span className="flex flex-1 flex-col p-3"><span className="line-clamp-2 font-semibold leading-tight">{g.name}</span><span className={`mt-auto pt-2 font-display text-lg font-bold ${g.price > 0 ? "" : "text-destructive"}`}>{g.price > 0 ? fmtUZS(g.price) : "Narx yo'q"}</span><span className="text-xs text-muted-foreground">Qoldiq: {fmtNum(g.qty)} {g.unit}</span></span>
            </button>); })}
        </div>
        {!shown.length && <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">{s ? "Bunday tovar topilmadi." : goods.length ? "Bu guruhda tovar yo'q." : "Filialda tovar yo'q. Avval markaziy ombordan jo'natish kerak."}</p>}
      </div>

      <div className="h-fit rounded-2xl border bg-card p-4 shadow-card lg:sticky lg:top-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-display text-lg font-bold"><ShoppingCart className="size-5" /> Chek</h2>
          {cart.length > 0 && <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => { setHeld([...held, { at: new Date().toISOString(), cart }]); clear(); toast.success("Chek kutishga qo'yildi"); }}><PauseCircle /> Kutsin</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm("Chek tozalansinmi?") && clear()}>Tozalash</Button></div>}</div>
        {held.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{held.map((h, i) => <Button key={h.at} size="sm" variant="outline" onClick={() => { const rest = held.filter((_, k) => k !== i); setHeld(cart.length ? [...rest, { at: new Date().toISOString(), cart }] : rest); setSaved(h.cart); setDisc(""); }}>Kutmoqda: {fmtUZS(cartGross(h.cart))}</Button>)}</div>}
        {!cart.length && <p className="py-8 text-center text-sm text-muted-foreground">Tovarni bosing yoki skanerlang.</p>}
        <div className="max-h-[42vh] divide-y overflow-y-auto">
          {cart.map((c) => (
            <div key={c.product_id} className="py-2.5">
              <div className="flex justify-between gap-2"><p className="font-semibold leading-tight">{c.name}</p><p className="shrink-0 font-bold">{fmtUZS(lineSum(c))}</p></div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <Button size="icon" variant="outline" className="size-9" aria-label={`${c.name}: kamaytirish`} onClick={() => setCart((x) => setCartQty(x, c.product_id, c.qty - 1))}><Minus /></Button>
                <Qty line={c} onSet={(n) => setCart((x) => setCartQty(x, c.product_id, n))} />
                <Button size="icon" variant="outline" className="size-9" aria-label={`${c.name}: oshirish`} disabled={c.qty >= c.max} onClick={() => setCart((x) => setCartQty(x, c.product_id, c.qty + 1))}><Plus /></Button>
                <span className="text-xs text-muted-foreground">x {fmtNum(c.price)}</span>
                <Button size="icon" variant="ghost" className="ml-auto size-9" aria-label={`${c.name}: o'chirish`} onClick={() => setCart((x) => x.filter((l) => l.product_id !== c.product_id))}><Trash2 /></Button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-3 border-t pt-3">
          {canDiscount && cart.length > 0 && <div className="flex items-center gap-2"><Label htmlFor="disc" className="shrink-0">Chegirma, so'm</Label><Input id="disc" type="number" min={0} inputMode="numeric" className="h-9" placeholder="0" value={disc} onChange={(e) => setDisc(e.target.value)} />{[5, 10].map((p) => <Button key={p} size="sm" variant="outline" onClick={() => setDisc(String(Math.round((gross * p) / 100)))}>{p}%</Button>)}</div>}
          {discount > 0 && <p className="flex justify-between text-sm text-muted-foreground"><span>Chegirmasiz</span><span className="line-through">{fmtUZS(gross)}</span></p>}
          {badDisc && <p className="text-sm text-destructive">Chegirma chek summasidan kam bo'lishi kerak.</p>}
          <p className="flex items-baseline justify-between font-display font-bold"><span className="text-lg">Jami</span><span className="text-3xl">{fmtUZS(total)}</span></p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="hero" className="h-14 text-lg" disabled={!cart.length || badDisc || sell.isPending} onClick={() => setPay("cash")}><Banknote /> Naqd</Button>
            <Button variant="ink" className="h-14 text-lg" disabled={!cart.length || badDisc || sell.isPending} onClick={() => setPay("card")}><CreditCard /> Karta</Button>
          </div>
        </div>
      </div>
      {pay && <PayDialog payment={pay} total={total} busy={sell.isPending} onPay={(given) => sell.mutate({ payment: pay, given })} onClose={() => setPay(null)} />}
      {done && <DoneDialog key={done.id} s={done} onClose={() => { setDone(null); setTimeout(() => search.current?.focus(), 50); }} />}
    </div>
  );
}

function Qty({ line, onSet }: { line: CartLine; onSet: (n: number) => void }) {
  const [t, setT] = useState<string | null>(null);
  const commit = () => { if (t === null) return; const n = Number(t); setT(null); if (!(n > 0)) return; if (n > line.max) toast.error(`Filialda faqat ${fmtNum(line.max)} ${line.unit} bor`); onSet(n); };
  return <Input className="h-9 w-16 text-center font-bold" type="number" min={0} step="any" inputMode="decimal" aria-label={`${line.name}: soni`} value={t ?? String(line.qty)} onFocus={(e) => e.target.select()} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
