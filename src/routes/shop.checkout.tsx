import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fmtUZS } from "@/lib/brand";
import { useCart } from "@/lib/cart";
import { orderCode } from "@/lib/shop-format";
import { notifyWebOrder, shopCatalog } from "@/lib/shop.functions";
import { useCustomer } from "@/components/shop/useCustomer";
import { REGIONS, districtsOf } from "@/lib/uz-regions";
import { normalizePhone } from "@/lib/phone";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/shop/checkout")({ component: Checkout });

function Checkout() {
  const cart = useCart();
  const { customer, loading } = useCustomer();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const notify = useServerFn(notifyWebOrder);
  const cat = useQuery({ queryKey: ["shop-catalog"], queryFn: () => shopCatalog(), staleTime: 30_000 });
  const [delivery, setDelivery] = useState<"delivery" | "pickup">("delivery");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [phone2, setPhone2] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map((cat.data?.products ?? []).map((p) => [p.id, p])), [cat.data]);
  const rows = cart.lines.flatMap((l) => { const p = byId.get(l.id); return p ? [{ p, qty: Math.min(l.qty, Math.floor(p.qty)) }] : []; }).filter((r) => r.qty > 0);
  const total = rows.reduce((s, r) => s + r.qty * r.p.price, 0);

  useEffect(() => {
    if (!loading && !customer) navigate({ to: "/shop/login", search: { mode: "signin", next: "/shop/checkout" }, replace: true });
  }, [loading, customer, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rows.length) return;
    let p2: string | null = null;
    if (phone2.trim()) {
      p2 = normalizePhone(phone2);
      if (!p2 || !/^\+998\d{9}$/.test(p2)) { toast.error("Qo'shimcha raqam noto'g'ri. Misol: 90 123 45 67"); return; }
    }
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("place_web_order", {
      _items: rows.map((r) => ({ product_id: r.p.id, qty: r.qty })), _delivery: delivery, _region: delivery === "delivery" ? region : null, _district: delivery === "delivery" ? district : null, _address: delivery === "delivery" ? address : null, _phone2: p2, _note: note || null,
    });
    setBusy(false);
    if (error) { toast.error(error.message || "Buyurtmani yuborib bo'lmadi"); qc.invalidateQueries({ queryKey: ["shop-catalog"] }); return; }
    const o = data as { id: string; number: number };
    notify({ data: { id: o.id } }).catch(() => {});
    cart.clear();
    qc.invalidateQueries({ queryKey: ["shop-orders"] });
    qc.invalidateQueries({ queryKey: ["shop-catalog"] });
    toast.success(`Buyurtma ${orderCode(o.number)} qabul qilindi. Shu raqamni saqlab qo'ying.`);
    navigate({ to: "/shop/orders" });
  };

  if (loading || !customer) return <div className="grid place-items-center py-24"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  if (!rows.length) return (
    <div className="py-20 text-center"><p className="text-muted-foreground">Savat bo'sh.</p><Button asChild variant="hero" className="mt-4"><Link to="/shop">Tovarlarga o'tish</Link></Button></div>
  );

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
      <h1 className="font-display text-3xl font-bold">Buyurtma berish</h1>
      <section className="rounded-2xl border bg-card p-4 sm:p-6">
        <h2 className="mb-3 font-semibold">Buyurtmachi</h2>
        <p className="text-sm">{customer.name} · {customer.phone}</p>
      </section>
      <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
        <h2 className="font-semibold">Qanday olasiz?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["delivery", "Yetkazib berish", "Manzilga olib boramiz"], ["pickup", "Do'kondan olib ketish", cat.data?.shop?.address ?? "Zinnur do'koni"]] as const).map(([v, t, d]) => (
            <label key={v} className={`cursor-pointer rounded-xl border p-4 transition ${delivery === v ? "border-primary bg-primary-soft" : "hover:bg-accent"}`}>
              <input type="radio" name="delivery" value={v} checked={delivery === v} onChange={() => setDelivery(v)} className="sr-only" />
              <p className="font-semibold">{t}</p><p className="text-sm text-muted-foreground">{d}</p>
            </label>
          ))}
        </div>
        {delivery === "delivery" && (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">Yetkazib berish faqat O'zbekiston ichida.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="region">Viloyat</Label>
                <select id="region" required value={region} onChange={(e) => { setRegion(e.target.value); setDistrict(""); }} className="h-11 w-full rounded-xl border bg-card px-3 text-sm">
                  <option value="">Tanlang</option>{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select></div>
              <div className="space-y-1.5"><Label htmlFor="district">Shahar / tuman</Label>
                <select id="district" required disabled={!region} value={district} onChange={(e) => setDistrict(e.target.value)} className="h-11 w-full rounded-xl border bg-card px-3 text-sm disabled:opacity-60">
                  <option value="">{region ? "Tanlang" : "Avval viloyatni tanlang"}</option>{districtsOf(region).map((d) => <option key={d} value={d}>{d}</option>)}
                </select></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="address">Uy manzili</Label><Textarea id="address" required minLength={5} maxLength={300} rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Mahalla, ko'cha, uy, xonadon, mo'ljal" className="rounded-xl" /></div>
          </div>
        )}
        <div className="space-y-1.5"><Label htmlFor="phone2">Qo'shimcha telefon raqam (ixtiyoriy)</Label><Input id="phone2" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone2} onChange={(e) => setPhone2(e.target.value)} placeholder="+998 90 123 45 67" className="h-11 rounded-xl" /></div>
        <div className="space-y-1.5"><Label htmlFor="note">Izoh (ixtiyoriy)</Label><Textarea id="note" maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-xl" /></div>
      </section>
      <section className="rounded-2xl border bg-card p-4 sm:p-6">
        <h2 className="mb-3 font-semibold">Buyurtma</h2>
        <ul className="divide-y text-sm">
          {rows.map(({ p, qty }) => <li key={p.id} className="flex justify-between gap-3 py-2"><span>{p.name} × {qty}</span><span className="shrink-0 font-medium">{fmtUZS(qty * p.price)}</span></li>)}
        </ul>
        <div className="mt-4 flex items-end justify-between border-t pt-4"><div><p className="text-sm text-muted-foreground">Jami</p><p className="font-display text-3xl font-bold">{fmtUZS(total)}</p></div><p className="max-w-[45%] text-right text-xs text-muted-foreground">To'lov: tovarni qabul qilganda naqd pul bilan</p></div>
      </section>
      <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Buyurtmani tasdiqlash</Button>
    </form>
  );
}
