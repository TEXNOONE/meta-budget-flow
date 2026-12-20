import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Plus, Search, ShoppingBag, Store, Truck, Banknote } from "lucide-react";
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
    ? <img src={p.images[0]} alt={p.name} loading="lazy" className={`size-full object-contain p-3 ${className}`} />
    : <div className="grid size-full place-items-center bg-white text-muted-foreground"><ImageOff className="size-8" /></div>;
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
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[2rem] bg-primary px-6 py-8 text-primary-foreground sm:px-12 sm:py-14">
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 800 360" preserveAspectRatio="xMaxYMid slice">
          <defs><radialGradient id="bub" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".55" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity=".04" /></radialGradient></defs>
          {([[640, 90, 120], [735, 235, 70], [560, 255, 46], [470, 60, 30], [760, 30, 26], [690, 330, 40]] as [number, number, number][]).map(([x, y, r], i) => (
            <g key={i}><circle cx={x} cy={y} r={r} fill="url(#bub)" stroke="#fff" strokeOpacity=".5" /><ellipse cx={x - r * 0.35} cy={y - r * 0.4} rx={r * 0.18} ry={r * 0.1} fill="#fff" opacity=".7" transform={`rotate(-35 ${x - r * 0.35} ${y - r * 0.4})`} /></g>
          ))}
        </svg>
        <div className="relative max-w-xl">
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">Uyingiz toza bo'lsin</h1>
          <p className="mt-4 max-w-md text-base text-primary-foreground/90 sm:text-lg">Kir yuvish, idish yuvish, tozalash va gigiena vositalari. Tanlang, buyurtma bering, eshigingizgacha yetkazamiz.</p>
          <a href="#tovarlar" className="mt-6 inline-flex h-12 items-center rounded-full bg-white px-7 font-bold text-primary shadow-pop transition hover:bg-white/90">Tovarlarni ko'rish</a>
        </div>
      </section>

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[[Truck, "O'zbekiston bo'ylab yetkazish", "Viloyat va tumanni o'zingiz tanlaysiz"], [Banknote, "Qabul qilganda naqd to'lov", "Oldindan pul to'lash shart emas"], [Store, "Do'kondan olib ketish", cat.data?.shop?.address ?? "Buyurtma berishda tanlang"]].map(([Icon, t, d]: any) => (
          <li key={t} className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Icon className="size-5" /></span><span><b className="block text-sm">{t}</b><span className="block text-xs text-muted-foreground">{d}</span></span></li>
        ))}
      </ul>

      <div id="tovarlar" className="sticky top-[3.4rem] z-20 -mx-4 space-y-2 bg-background/95 px-4 py-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tovar qidirish" className="h-12 rounded-full border-transparent bg-card pl-10 shadow-sm" />
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Saralash" className="h-12 rounded-full border-transparent bg-card px-4 text-sm shadow-sm">
            <option value="name">Nomi bo'yicha</option>
            <option value="cheap">Avval arzonlari</option>
            <option value="expensive">Avval qimmatlari</option>
          </select>
        </div>
        {brands.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {["", ...brands].map((b) => (
              <button key={b || "all"} onClick={() => setBrand(b)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${brand === b ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>{b || "Hammasi"}</button>
            ))}
          </div>
        )}
      </div>

      {cat.isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4.4] rounded-3xl" />)}</div>
      ) : cat.isError ? (
        <p className="py-16 text-center text-muted-foreground">Tovarlarni yuklab bo'lmadi. Sahifani yangilang.</p>
      ) : !cat.data?.shop ? (
        <p className="py-16 text-center text-muted-foreground">Do'kon tez orada ochiladi.</p>
      ) : list.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">{all.length ? "Hech narsa topilmadi. Boshqa so'z bilan qidirib ko'ring." : "Hozircha sotuvda tovar yo'q."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {list.map((p) => {
            const inCart = cart.qtyOf(p.id);
            const max = Math.floor(p.qty);
            return (
              <article key={p.id} className="group flex flex-col overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-black/5 transition hover:shadow-pop">
                <div className="relative aspect-square bg-white">
                  <button type="button" onClick={() => setOpen(p)} className="block size-full" aria-label={`${p.name} haqida`}><Photo p={p} className="transition duration-300 group-hover:scale-105" /></button>
                  {p.qty <= 5 && <span className="absolute left-2.5 top-2.5 rounded-full bg-destructive px-2.5 py-1 text-[11px] font-bold text-white">Oxirgi {max} {p.unit}</span>}
                  {inCart === 0 && <button type="button" onClick={() => add(p)} aria-label={`${p.name} savatga`} className="absolute bottom-2.5 right-2.5 grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-pop transition active:scale-95"><Plus className="size-6" /></button>}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3.5">
                  {p.brand && <p className="text-xs font-bold text-primary">{p.brand}</p>}
                  <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{p.name}</h3>
                  <p className="mt-1 font-display text-xl font-extrabold tracking-tight">{fmtUZS(p.price)}</p>
                  {inCart > 0 && <QtyControl qty={inCart} max={max} onChange={(n) => cart.set(p.id, n, max)} />}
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
