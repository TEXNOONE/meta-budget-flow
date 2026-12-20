import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardList, LogIn, LogOut, ShoppingBag, Sparkles } from "lucide-react";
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
  return (
    <div className="zinnur min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <Link to="/shop" className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
            <span className="grid size-9 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-pop"><Sparkles className="size-5" /></span>
            Zinnur
          </Link>
          <nav className="flex items-center gap-1">
            {customer ? (
              <>
                <Button asChild variant="ghost" size="sm"><Link to="/shop/orders"><ClipboardList className="size-4" /><span className="hidden sm:inline">Buyurtmalarim</span></Link></Button>
                <Button variant="ghost" size="sm" onClick={signOut} title={customer.name}><LogOut className="size-4" /><span className="hidden sm:inline">Chiqish</span></Button>
              </>
            ) : (
              <Button asChild variant="ghost" size="sm"><Link to="/shop/login" search={{ mode: "signin", next: "/shop" }}><LogIn className="size-4" /><span className="hidden sm:inline">Kirish</span></Link></Button>
            )}
            <Button asChild variant="hero" size="sm" className="relative">
              <Link to="/shop/cart"><ShoppingBag className="size-4" />Savat
                {count > 0 && <span className="ml-1 grid min-w-5 place-items-center rounded-full bg-background px-1.5 text-xs font-bold text-primary">{count}</span>}
              </Link>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} Zinnur · To'lov hozircha qabul qilganda naqd</footer>
    </div>
  );
}
