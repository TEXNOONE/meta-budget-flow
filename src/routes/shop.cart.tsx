import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtUZS } from "@/lib/brand";
import { useCart } from "@/lib/cart";
import { shopCatalog } from "@/lib/shop.functions";
import { QtyControl } from "@/components/shop/QtyControl";
import { useCustomer } from "@/components/shop/useCustomer";

export const Route = createFileRoute("/shop/cart")({ component: CartPage });

function CartPage() {
  const cart = useCart();
  const { customer } = useCustomer();
  const cat = useQuery({ queryKey: ["shop-catalog"], queryFn: () => shopCatalog(), staleTime: 30_000 });
  const byId = useMemo(() => new Map((cat.data?.products ?? []).map((p) => [p.id, p])), [cat.data]);
  const rows = cart.lines.flatMap((l) => { const p = byId.get(l.id); return p ? [{ p, qty: Math.min(l.qty, Math.floor(p.qty)) }] : []; });
  const total = rows.reduce((s, r) => s + r.qty * r.p.price, 0);
  // Drop lines that are no longer on sale and clamp quantities to the current stock.
  useEffect(() => {
    if (!cat.data) return;
    for (const l of cart.lines) {
      const p = byId.get(l.id);
      if (!p || Math.floor(p.qty) < 1) cart.set(l.id, 0);
      else if (l.qty > Math.floor(p.qty)) cart.set(l.id, Math.floor(p.qty), Math.floor(p.qty));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat.data]);

  if (!cart.lines.length) return (
    <div className="py-20 text-center">
      <ShoppingBag className="mx-auto mb-4 size-12 text-muted-foreground" />
      <h1 className="font-display text-2xl font-bold">Savat bo'sh</h1>
      <p className="mt-2 text-muted-foreground">Yoqqan tovarlarni savatga qo'shing.</p>
      <Button asChild variant="hero" className="mt-6"><Link to="/shop">Tovarlarga o'tish</Link></Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="font-display text-3xl font-bold">Savat</h1>
      <div className="divide-y rounded-2xl border bg-card">
        {rows.map(({ p, qty }) => (
          <div key={p.id} className="flex gap-3 p-3 sm:p-4">
            <div className="aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:w-24">
              {p.images[0] ? <img src={p.images[0]} alt={p.name} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-muted-foreground"><ImageOff className="size-6" /></div>}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                {p.brand && <p className="text-xs font-semibold uppercase tracking-wide text-primary">{p.brand}</p>}
                <h3 className="font-semibold leading-snug">{p.name}</h3>
                <p className="text-sm text-muted-foreground">{fmtUZS(p.price)} / {p.unit}</p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2">
                <QtyControl qty={qty} max={Math.floor(p.qty)} onChange={(n) => cart.set(p.id, n, Math.floor(p.qty))} className="w-32" />
                <p className="font-display text-lg font-bold">{fmtUZS(qty * p.price)}</p>
                <Button variant="ghost" size="icon" aria-label="O'chirish" onClick={() => cart.set(p.id, 0)}><Trash2 className="size-4" /></Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div><p className="text-sm text-muted-foreground">Jami</p><p className="font-display text-3xl font-bold">{fmtUZS(total)}</p><p className="text-xs text-muted-foreground">To'lov: qabul qilganda naqd</p></div>
        {customer
          ? <Button asChild variant="hero" size="xl"><Link to="/shop/checkout">Buyurtma berish</Link></Button>
          : <Button asChild variant="hero" size="xl"><Link to="/shop/login" search={{ mode: "signin", next: "/shop/checkout" }}>Kirish va buyurtma berish</Link></Button>}
      </div>
    </div>
  );
}
