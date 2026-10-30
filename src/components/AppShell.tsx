import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LayoutDashboard, Megaphone, Users, Briefcase, Plug, Shield, LogOut, Target, Handshake, ListChecks } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BRAND } from "@/lib/brand";

const nav = [
  { to: "/dashboard", label: "Bosh panel", icon: LayoutDashboard },
  { to: "/campaigns", label: "Kampaniyalar", icon: Megaphone },
  { to: "/leads", label: "Lidlar", icon: Users },
  { to: "/clients", label: "Mijozlar", icon: Briefcase },
  { to: "/savdo", label: "Savdo", icon: Handshake },
  { to: "/vazifalar", label: "Vazifalar", icon: ListChecks },
  { to: "/meta", label: "Meta ulanish", icon: Plug },
] as const;

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user!;
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", u.id);
      return { id: u.id, email: u.email, isAdmin: (roles ?? []).some((r) => r.role === "super_admin") };
    },
  });
}

export function AppShell({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const items = me?.isAdmin ? [...nav, { to: "/admin", label: "Super admin", icon: Shield } as const] : nav;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar p-4 text-sidebar-foreground md:flex">
        <div className="mb-8 flex items-center gap-2 px-2 font-display text-lg font-bold text-sidebar-accent-foreground">
          <span className="grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Target className="size-4" /></span>
          {BRAND.name}
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => (
            <Link key={i.to} to={i.to} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
              <i.icon className="size-4" /> {i.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border pt-4">
          <p className="truncate px-3 text-xs opacity-70">{me?.email}</p>
          <button onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth", search: { mode: "signin" } }); }} className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent">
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
        </nav>
        <header className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-8 md:px-10">
          <h1 className="text-3xl font-bold">{title}</h1>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
        <main className="px-6 pb-16 pt-4 md:px-10">{children}</main>
      </div>
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: string | undefined; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-card ${accent ? "bg-ink text-ink-foreground" : "bg-card"}`}>
      <p className={`text-xs font-semibold uppercase tracking-wide ${accent ? "opacity-70" : "text-muted-foreground"}`}>{label}</p>
      <p className="mt-2 font-display text-3xl font-bold">{value}</p>
      {hint && <p className={`mt-1 text-xs ${accent ? "opacity-60" : "text-muted-foreground"}`}>{hint}</p>}
    </div>
  );
}
