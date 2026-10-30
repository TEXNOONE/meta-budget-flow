import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LayoutDashboard, Megaphone, Users, Briefcase, Plug, Shield, LogOut, Target, Handshake, ListChecks } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BRAND } from "@/lib/brand";
import { ACCOUNT_TYPES, homeFor, useActiveClient, type AccountType } from "@/lib/account";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const nav = [
  { to: "/dashboard", label: "Bosh panel", icon: LayoutDashboard },
  { to: "/campaigns", label: "Kampaniyalar", icon: Megaphone },
  { to: "/leads", label: "Lidlar", icon: Users },
  { to: "/clients", label: "Mijozlar", icon: Briefcase },
  { to: "/savdo", label: "Savdo", icon: Handshake },
  { to: "/vazifalar", label: "Vazifalar", icon: ListChecks },
  { to: "/meta", label: "Meta ulanish", icon: Plug },
] as const;
const crmNav = [
  { to: "/savdo", label: "Savdo", icon: Handshake },
  { to: "/vazifalar", label: "Vazifalar", icon: ListChecks },
  { to: "/leads", label: "Lidlar", icon: Users },
  { to: "/clients", label: "Mijozlar", icon: Briefcase },
  { to: "/dashboard", label: "Bosh panel", icon: LayoutDashboard },
  { to: "/campaigns", label: "Kampaniyalar", icon: Megaphone },
  { to: "/meta", label: "Meta ulanish", icon: Plug },
] as const;

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user!;
      const [{ data: roles }, { data: prof }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", u.id),
        supabase.from("profiles").select("account_type").eq("id", u.id).maybeSingle(),
      ]);
      return { id: u.id, email: u.email, accountType: (prof?.account_type ?? null) as AccountType | null, isAdmin: (roles ?? []).some((r) => r.role === "super_admin") };
    },
  });
}

export function AppShell({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeClient, setActiveClient] = useActiveClient();
  const clients = useQuery({ queryKey: ["clients"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const setType = async (t: AccountType) => {
    if (!me) return;
    const { error } = await supabase.from("profiles").update({ account_type: t }).eq("id", me.id);
    if (error) return;
    await qc.invalidateQueries({ queryKey: ["me"] });
    navigate({ to: homeFor(t) });
  };
  const base = me?.accountType === "crm" ? crmNav : nav;
  const items = me?.isAdmin ? [...base, { to: "/admin", label: "Super admin", icon: Shield } as const] : base;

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
        <div className="mb-3 space-y-2 px-1">
          <p className="px-2 text-xs opacity-70">Kompaniya</p>
          <Select value={activeClient || "all"} onValueChange={(v) => setActiveClient(v === "all" ? "" : v)}>
            <SelectTrigger className="h-9 border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Barcha kompaniyalar</SelectItem>
              {clients.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {me?.accountType && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-sidebar-accent p-1 text-xs font-semibold">
              {ACCOUNT_TYPES.map((t) => (
                <button key={t.value} onClick={() => setType(t.value)} className={`rounded-md py-1.5 transition ${me.accountType === t.value ? "bg-sidebar-primary text-sidebar-primary-foreground" : ""}`}>{t.label}</button>
              ))}
            </div>
          )}
        </div>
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
        <Dialog open={!!me && !me.accountType}>
          <DialogContent className="[&>button]:hidden">
            <DialogHeader><DialogTitle>Siz kimsiz?</DialogTitle></DialogHeader>
            <div className="grid gap-2 sm:grid-cols-2">
              {ACCOUNT_TYPES.map((t) => (
                <button key={t.value} onClick={() => setType(t.value)} className="rounded-xl border bg-card p-4 text-left transition hover:ring-2 hover:ring-primary">
                  <p className="font-semibold">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.hint}</p>
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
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
