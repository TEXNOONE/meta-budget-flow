import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { LayoutDashboard, Truck, ShoppingCart, Warehouse, Store, ScanBarcode, Moon, ClipboardCheck, Wallet, CalendarDays, PiggyBank, FileBarChart, UserCog, LogOut, Package, Boxes, Send, Tags, Settings, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BRAND } from "@/lib/brand";
import { ROLE_LABELS, type Role } from "@/lib/erp";

const ALL: Role[] = ["owner", "seo", "warehouse", "cashier", "branch_manager", "accountant"];
export const NAV = [
  { to: "/dashboard", label: "Bosh panel", icon: LayoutDashboard, roles: ALL },
  { to: "/taminotchilar", label: "Ta'minotchilar", icon: Truck, roles: ["owner", "seo"] },
  { to: "/xarid", label: "Xarid", icon: ShoppingCart, roles: ["owner", "seo"] },
  { to: "/tovarlar", label: "Tovarlar", icon: Package, roles: ["owner", "seo", "warehouse"] },
  { to: "/narxlar", label: "Narxlar ro'yxati", icon: Tags, roles: ["owner", "seo"] },
  { to: "/ombor", label: "Markaziy ombor", icon: Warehouse, roles: ALL },
  { to: "/filiallar", label: "Filiallar", icon: Store, roles: ALL },
  { to: "/pos", label: "POS kassa", icon: ScanBarcode, roles: ["owner", "seo", "cashier", "branch_manager"] },
  { to: "/onlayn-zakaz", label: "Onlayn zakaz", icon: Globe, roles: ["owner", "seo", "cashier", "branch_manager"] },
  { to: "/kun-yakuni", label: "Kun yakuni", icon: Moon, roles: ["owner", "seo", "cashier", "branch_manager"] },
  { to: "/inventarizatsiya", label: "Inventarizatsiya", icon: ClipboardCheck, roles: ["owner", "seo", "warehouse", "branch_manager"] },
  { to: "/pul-oqimi", label: "Pul oqimi", icon: Wallet, roles: ["owner", "seo", "accountant", "branch_manager", "cashier"] },
  { to: "/tabel", label: "Ish haqi tabeli", icon: CalendarDays, roles: ["seo", "accountant"] },
  { to: "/investitsiya", label: "Investitsiya", icon: PiggyBank, roles: ["owner", "seo"] },
  { to: "/hisobot", label: "Oylik hisobot", icon: FileBarChart, roles: ["owner", "seo"] },
  { to: "/xodimlar", label: "Xodimlar va ish haqi", icon: UserCog, roles: ["owner"] },
  { to: "/telegram", label: "Sozlamalar", icon: Settings, roles: ["owner", "seo", "warehouse", "cashier", "branch_manager", "accountant"] },
] as const satisfies readonly { to: string; label: string; icon: unknown; roles: readonly Role[] }[];

export type Me = { id: string; email: string | undefined; role: Role | null; branchId: string | null; isOwner: boolean; isMgr: boolean };

export function useMe() {
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  return useQuery({
    queryKey: ["me", user.id], staleTime: 5 * 60_000,
    queryFn: async (): Promise<Me> => {
      const [{ data: roles }, { data: st }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("staff").select("role, branch_id").eq("user_id", user.id).maybeSingle(),
      ]);
      const isOwner = (roles ?? []).some((r) => r.role === "super_admin");
      const role: Role | null = isOwner ? "owner" : (st?.role ?? null);
      return { id: user.id, email: user.email, role, branchId: st?.branch_id ?? null, isOwner, isMgr: role === "owner" || role === "seo" };
    },
  });
}

export function AppShell({ title, actions, children, roles }: { title: string; actions?: ReactNode; children: ReactNode; roles?: readonly Role[] }) {
  const { data: me, isLoading } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const items = NAV.filter((i) => me?.role && (i.roles as readonly Role[]).includes(me.role));
  useEffect(() => {
    if (!me?.id) return;
    const ping = () => { if (document.visibilityState === "visible") void supabase.rpc("touch_presence").then(({ error }) => { if (error) console.warn("presence", error.message); }); };
    ping();
    const t = setInterval(ping, 60_000);
    return () => clearInterval(t);
  }, [me?.id]);
  const signOut = async () => {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { mode: "signin" }, replace: true });
  };
  const allowed = !roles || (me?.role && roles.includes(me.role));

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-sidebar p-4 text-sidebar-foreground md:flex">
        <div className="mb-6 flex items-center gap-2 px-2 font-display text-lg font-bold text-sidebar-accent-foreground">
          <span className="grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Boxes className="size-4" /></span>
          {BRAND.name}
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => (
            <Link key={i.to} to={i.to} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
              <i.icon className="size-4" /> {i.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border pt-4">
          {me?.role && <p className="px-3 text-xs font-semibold text-sidebar-primary">{ROLE_LABELS[me.role]}</p>}
          <p className="truncate px-3 text-xs opacity-70">{me?.email}</p>
          <button onClick={signOut} className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent">
            <LogOut className="size-4" /> Chiqish
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="flex gap-1 overflow-x-auto border-b bg-sidebar p-2 md:hidden">
          {items.map((i) => (
            <Link key={i.to} to={i.to} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-foreground" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
              <i.icon className="size-4" /> {i.label}
            </Link>
          ))}
          <button onClick={signOut} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-foreground"><LogOut className="size-4" /> Chiqish</button>
        </nav>
        <header className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-8 md:px-10">
          <h1 className="text-3xl font-bold">{title}</h1>
          {allowed && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <main className="px-6 pb-16 pt-4 md:px-10">
          {isLoading ? <p className="text-muted-foreground">Yuklanmoqda…</p>
            : !me?.role ? <div className="rounded-2xl border border-dashed bg-card p-10 text-center"><p className="font-semibold">Sizga hali lavozim berilmagan</p><p className="mt-1 text-sm text-muted-foreground">Tashkilot egasi sizga rol va filial tayinlagach, kerakli bo'limlar shu yerda ochiladi.</p></div>
            : !allowed ? <div className="rounded-2xl border bg-card p-10 text-center text-muted-foreground">Bu bo'lim sizning lavozimingiz uchun yopiq.</div>
            : children}
        </main>
      </div>
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: string | undefined; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-card ${accent ? "bg-ink text-ink-foreground" : "bg-card"}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${accent ? "opacity-70" : "text-muted-foreground"}`}>{label}</p>
      <p className="mt-2 font-display text-2xl font-bold">{value}</p>
      {hint && <p className={`mt-1 text-xs ${accent ? "opacity-60" : "text-muted-foreground"}`}>{hint}</p>}
    </div>
  );
}
