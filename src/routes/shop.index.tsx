import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Search, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtUZS } from "@/lib/brand";
import { useCart } from "@/lib/cart";
import { shopCatalog, type ShopProduct } from "@/lib/shop.functions";
import { QtyControl } from "@/components/shop/QtyControl";

export const Route = createFileRoute("/shop/")({ component: Catalog });

type Sort = "name" | "cheap" | "expensive";

function Photo({ p, className = "" }: { p: ShopProduct; className?: string }) {
  return p.images[0]
    ? <img src={p.images[0]} alt={p.name} loading="lazy" className={`size-full object-cover ${className}`} />
    : <div className="grid size-full place-items-center bg-muted text-muted-foreground"><ImageOff className="size-8" /></div>;
}

function Catalog() {
  const cat = useQuery({ queryKey: ["shop-catalog"], queryFn: () => shopCatalog(), refetchInterval: 60_000, staleTime: 30_000 });
  const cart = useCart();
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [open, setOpen] = useState<ShopProduct | null>(null);
  const all = cat.data?.products ?? [];
  const brands = useMemo(() => [...new Set(all.map((p) => p.brand).filter((b): b is string => !!b))].sort(), [all]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const r = all.filter((p) => (!brand || p.brand === brand) && (!t || p.name.toLowerCase().includes(t) || (p.brand ?? "").toLowerCase().includes(t)));
    return [...r].sort((a, b) => (sort === "cheap" ? a.price - b.price : sort === "expensive" ? b.price - a.price : a.name.localeCompare(b.name)));
  }, [all, q, brand, sort]);
  const add = (p: ShopProduct) => { cart.set(p.id, cart.qtyOf(p.id) + 1, p.qty); toast.success("Savatga qo'shildi"); };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-hero border p-6 sm:p-10">
        <h1 className="font-display text-3xl font-bold leading-tight sm:text-5xl">Zinnur — <span className="text-primary">uyingiz uchun tozalov vositalari</span></h1>
        <p className="mt-3 max-w-xl text-muted-foreground">Maishiy kimyo: kir yuvish, idish yuvish, tozalash va gigiena vositalari. Tanlang, savatga soling va buyurtma bering. To'lov tovarni qabul qilganda naqd.</p>
        {cat.data?.shop && (cat.data.shop.phone || cat.data.shop.address) && (
          <p className="mt-3 text-sm text-muted-foreground">{cat.data.shop.address && <>📍 {cat.data.shop.address} </>}{cat.data.shop.phone && <>· 📞 {cat.data.shop.phone}</>}</p>
        )}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kir yuvish kukuni, idish yuvish, tozalagich…" className="h-11 rounded-xl bg-card pl-9" />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Saralash" className="h-11 rounded-xl border bg-card px-3 text-sm">
          <option value="name">Nomi bo'yicha</option>
          <option value="cheap">Avval arzonlari</option>
          <option value="expensive">Avval qimmatlari</option>
        </select>
      </div>

      {brands.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {["", ...brands].map((b) => (
            <button key={b || "all"} onClick={() => setBrand(b)} className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition ${brand === b ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>{b || "Hammasi"}</button>
          ))}
        </div>
      )}

      {cat.isLoading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4.6] rounded-2xl" />)}</div>
      ) : cat.isError ? (
        <p className="py-16 text-center text-muted-foreground">Tovarlarni yuklab bo'lmadi. Sahifani yangilang.</p>
      ) : !cat.data?.shop ? (
        <p className="py-16 text-center text-muted-foreground">Do'kon tez orada ochiladi.</p>
      ) : list.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">{all.length ? "Hech narsa topilmadi." : "Hozircha sotuvda tovar yo'q."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {list.map((p) => {
            const inCart = cart.qtyOf(p.id);
            return (
              <article key={p.id} className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:shadow-pop">
                <button type="button" onClick={() => setOpen(p)} className="aspect-[3/4] overflow-hidden bg-muted text-left" aria-label={`${p.name} haqida`}><Photo p={p} className="transition duration-300 group-hover:scale-105" /></button>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="min-h-[2.75rem]">
                    {p.brand && <p className="text-xs font-semibold uppercase tracking-wide text-primary">{p.brand}</p>}
                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</h3>
                  </div>
                  <p className="font-display text-lg font-bold">{fmtUZS(p.price)}</p>
                  {p.qty <= 5 && <p className="-mt-1 text-xs text-destructive">Oxirgi {Math.floor(p.qty)} {p.unit}</p>}
                  {inCart > 0 ? <QtyControl qty={inCart} max={Math.floor(p.qty)} onChange={(n) => cart.set(p.id, n, Math.floor(p.qty))} /> : <Button variant="hero" size="sm" className="mt-auto" onClick={() => add(p)}><ShoppingBag className="size-4" />Savatga</Button>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="text-left">{open.name}</DialogTitle>
                <DialogDescription className="text-left">{open.brand ?? "Zinnur"}</DialogDescription>
              </DialogHeader>
              <div className="flex gap-2 overflow-x-auto">
                {(open.images.length ? open.images : [""]).map((u, i) => (
                  <div key={i} className="aspect-[3/4] w-48 shrink-0 overflow-hidden rounded-xl bg-muted">{u ? <img src={u} alt={`${open.name} ${i + 1}`} className="size-full object-cover" /> : <Photo p={open} />}</div>
                ))}
              </div>
              {open.description && <p className="whitespace-pre-line text-sm text-muted-foreground">{open.description}</p>}
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-2xl font-bold">{fmtUZS(open.price)}</p>
                {cart.qtyOf(open.id) > 0
                  ? <div className="flex items-center gap-2"><QtyControl qty={cart.qtyOf(open.id)} max={Math.floor(open.qty)} onChange={(n) => cart.set(open.id, n, Math.floor(open.qty))} className="w-32" /><Button asChild variant="hero"><Link to="/shop/cart">Savat</Link></Button></div>
                  : <Button variant="hero" onClick={() => add(open)}><ShoppingBag className="size-4" />Savatga qo'shish</Button>}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
