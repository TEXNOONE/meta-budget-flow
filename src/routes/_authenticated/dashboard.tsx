import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell, Stat } from "@/components/AppShell";
import { AccountPicker, ConnectMetaCta } from "@/components/AccountPicker";
import { useAdAccount } from "@/hooks/use-ad-account";
import { getAccountInsights } from "@/lib/meta.functions";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney, fmtNum, LEAD_STATUSES } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Bosh panel — Targetly" }] }),
  component: Dashboard,
});

function Dashboard() {
  const ad = useAdAccount();
  const [preset, setPreset] = useState("last_7d");
  const insightsFn = useServerFn(getAccountInsights);
  const insights = useQuery({
    queryKey: ["insights", ad.accountId, preset],
    queryFn: () => insightsFn({ data: { accountId: ad.accountId!, datePreset: preset } }),
    enabled: !!ad.accountId,
  });
  const leads = useQuery({
    queryKey: ["leads-summary"],
    queryFn: async () => (await supabase.from("leads").select("status, created_at")).data ?? [],
  });
  const cur = ad.account?.currency ?? "USD";
  const i = insights.data;
  const total = leads.data?.length ?? 0;
  const won = leads.data?.filter((l) => l.status === "won").length ?? 0;
  const today = leads.data?.filter((l) => new Date(l.created_at).toDateString() === new Date().toDateString()).length ?? 0;

  return (
    <AppShell title="Bosh panel" actions={<AccountPicker ad={ad} preset={preset} setPreset={setPreset} />}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat accent label="Reklama sarfi" value={i ? fmtMoney(i.spend, cur) : "—"} hint="Tanlangan davr" />
        <Stat label="Meta lidlar" value={i ? fmtNum(i.leads) : "—"} hint={i ? `CPL: ${fmtMoney(i.cpl, cur)}` : undefined} />
        <Stat label="CTR" value={i ? `${i.ctr.toFixed(2)}%` : "—"} hint={i ? `CPC: ${fmtMoney(i.cpc, cur)}` : undefined} />
        <Stat label="Ko'rishlar" value={i ? fmtNum(i.impressions) : "—"} hint={i ? `Qamrov: ${fmtNum(i.reach)}` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border bg-card p-6 shadow-card lg:col-span-2">
          <h3 className="font-bold">Kunlik sarf va lidlar</h3>
          {!ad.status.data?.connected ? (
            <div className="mt-4"><ConnectMetaCta /></div>
          ) : insights.isLoading ? (
            <p className="py-20 text-center text-sm text-muted-foreground">Yuklanmoqda…</p>
          ) : insights.error ? (
            <p className="py-20 text-center text-sm text-destructive">{(insights.error as Error).message}</p>
          ) : (
            <div className="mt-4 h-72">
              <ResponsiveContainer>
                <AreaChart data={i?.daily ?? []}>
                  <defs>
                    <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis fontSize={11} stroke="var(--muted-foreground)" />
                  <Tooltip />
                  <Area type="monotone" dataKey="spend" name="Sarf" stroke="var(--chart-1)" fill="url(#g)" strokeWidth={2} />
                  <Area type="monotone" dataKey="leads" name="Lidlar" stroke="var(--chart-2)" fill="transparent" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-card">
          <h3 className="font-bold">CRM voronkasi</h3>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div><p className="font-display text-2xl font-bold">{total}</p><p className="text-xs text-muted-foreground">Jami</p></div>
            <div><p className="font-display text-2xl font-bold">{today}</p><p className="text-xs text-muted-foreground">Bugun</p></div>
            <div><p className="font-display text-2xl font-bold text-primary">{total ? Math.round((won / total) * 100) : 0}%</p><p className="text-xs text-muted-foreground">Konversiya</p></div>
          </div>
          <div className="mt-6 space-y-3">
            {LEAD_STATUSES.map((s) => {
              const n = leads.data?.filter((l) => l.status === s.value).length ?? 0;
              return (
                <div key={s.value}>
                  <div className="flex justify-between text-sm"><span>{s.label}</span><span className="font-semibold">{n}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
