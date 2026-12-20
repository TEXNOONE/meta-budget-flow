import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Home, LogIn, LogOut, ShoppingBag, Sparkles, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import { useCustomer } from "@/components/shop/useCustomer";

export const Route = createFileRoute("/shop")({
  head: () => ({
    meta: [
      { title: "Zinnur — onlayn do'kon" },
      { name: "description", content: "Zinnur: maishiy kimyo va tozalov vositalari. Tanlang, savatga soling va buyurtma bering." },
      { property: "og:title", content: "Zinnur — onlayn do'kon" },
      { property: "og:description", content: "Tovarlarni tanlang, savatga soling va buyurtma bering." },
    ],
  }),
  component: ShopLayout,
});

function ShopLayout() {
  const { count } = useCart();
  const { customer } = useCustomer();
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    document.documentElement.classList.add("zinnur");
    return () => document.documentElement.classList.remove("zinnur");
  }, []);
  const signOut = async () => {
    await supabase.auth.signOut();
    qc.removeQueries({ queryKey: ["shop-customer"] });
    qc.removeQueries({ queryKey: ["shop-orders"] });
    navigate({ to: "/shop" });
  };
  const tab = (to: "/shop" | "/shop/cart" | "/shop/orders" | "/shop/login", label: string, icon: React.ReactNode, badge = 0) => (
    <Link to={to} {...(to === "/shop/login" ? { search: { mode: "signin" as const, next: "/shop" } } : {})} activeOptions={{ exact: true }}
      className="relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted-foreground [&.active]:text-primary">
      <span className="relative">{icon}{badge > 0 && <span className="absolute -right-2.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{badge}</span>}</span>{label}
    </Link>
  );
  return (
    <div className="zinnur min-h-screen bg-background pb-16 text-foreground sm:pb-0">
      <header className="sticky top-0 z-30 border-b bg-primary text-primary-foreground shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5">
          <Link to="/shop" className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight">
            <span className="grid size-9 place-items-center rounded-full bg-white text-primary"><Sparkles className="size-5" /></span>
            Zinnur
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {customer ? (
              <>
                <Button asChild variant="ghost" size="sm" className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"><Link to="/shop/orders"><ClipboardList className="size-4" />Buyurtmalarim</Link></Button>
                <Button variant="ghost" size="sm" onClick={signOut} title={customer.name} className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"><LogOut className="size-4" />Chiqish</Button>
              </>
            ) : (
              <Button asChild variant="ghost" size="sm" className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"><Link to="/shop/login" search={{ mode: "signin", next: "/shop" }}><LogIn className="size-4" />Kirish</Link></Button>
            )}
            <Button asChild size="sm" className="rounded-full bg-white font-bold text-primary hover:bg-white/90">
              <Link to="/shop/cart"><ShoppingBag className="size-4" />Savat
                {count > 0 && <span className="ml-1 grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">{count}</span>}
              </Link>
            </Button>
          </nav>
          {customer && <button onClick={signOut} className="text-xs font-semibold underline-offset-2 hover:underline sm:hidden">Chiqish</button>}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 sm:py-6"><Outlet /></main>
      <footer className="border-t bg-card/60 py-8 text-center text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">Zinnur: maishiy kimyo va tozalov vositalari</p>
        <p className="mt-1">Butun O'zbekiston bo'ylab yetkazib berish · To'lov qabul qilganda naqd</p>
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden" aria-label="Asosiy menyu">
        {tab("/shop", "Katalog", <Home className="size-5" />)}
        {tab("/shop/cart", "Savat", <ShoppingBag className="size-5" />, count)}
        {tab("/shop/orders", "Buyurtmalar", <ClipboardList className="size-5" />)}
        {customer ? null : tab("/shop/login", "Kirish", <User className="size-5" />)}
      </nav>
    </div>
  );
}
