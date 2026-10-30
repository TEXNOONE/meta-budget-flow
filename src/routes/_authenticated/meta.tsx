import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Plug, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useAdAccount } from "@/hooks/use-ad-account";
import { disconnectMeta, getMetaAuthUrl } from "@/lib/meta.functions";
import { Button } from "@/components/ui/button";
import { fmtMoney } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/meta")({
  validateSearch: (s: Record<string, unknown>) => ({ connected: s["connected"] ? String(s["connected"]) : undefined, error: s["error"] ? String(s["error"]) : undefined }) as { connected?: string | undefined; error?: string | undefined },
  head: () => ({ meta: [{ title: "Meta ulanish — Targetly" }] }),
  component: MetaPage,
});

function MetaPage() {
  const { connected, error } = Route.useSearch();
  const ad = useAdAccount();
  const qc = useQueryClient();
  const urlFn = useServerFn(getMetaAuthUrl);
  const discFn = useServerFn(disconnectMeta);

  useEffect(() => {
    if (connected) toast.success("Meta hisobi ulandi!");
    if (error) toast.error("Ulanmadi: " + error);
  }, [connected, error]);

  const connect = useMutation({
    mutationFn: () => urlFn({ data: { origin: window.location.origin } }),
    onSuccess: ({ url }) => { window.top ? (window.top.location.href = url) : (window.location.href = url); },
    onError: (e: Error) => toast.error(e.message),
  });
  const disconnect = useMutation({ mutationFn: () => discFn(), onSuccess: () => qc.invalidateQueries() });
  const s = ad.status.data;

  return (
    <AppShell title="Meta ulanish">
      <div className="max-w-3xl space-y-6">
        <div className="rounded-2xl border bg-card p-8 shadow-card">
          {!s ? <p className="text-muted-foreground">Yuklanmoqda…</p> : !s.appConfigured ? (
            <div className="flex gap-3">
              <AlertTriangle className="size-6 shrink-0 text-warning" />
              <div><h3 className="font-bold">Meta ilovasi hali sozlanmagan</h3><p className="text-sm text-muted-foreground">Administrator Meta App ID va Secret kalitlarini kiritishi kerak.</p></div>
            </div>
          ) : s.connected ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="size-8 text-success" />
                <div><h3 className="text-lg font-bold">{s.fbName} ulangan</h3>
                  {s.expiresAt && <p className="text-sm text-muted-foreground">Amal qiladi: {new Date(s.expiresAt).toLocaleDateString("uz-UZ")} gacha</p>}</div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => connect.mutate()}>Qayta ulash</Button>
                <Button variant="ghost" onClick={() => disconnect.mutate()}>Uzish</Button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary"><Plug className="size-7" /></span>
              <h3 className="mt-4 text-2xl font-bold">Facebook hisobingizni ulang</h3>
              <p className="mx-auto mt-2 max-w-md text-muted-foreground">Reklama kabinetlari, kampaniyalar, byudjet va lid-formalarga xavfsiz kirish.</p>
              <Button variant="hero" size="xl" className="mt-6" onClick={() => connect.mutate()} disabled={connect.isPending}>Facebook bilan ulash</Button>
            </div>
          )}
        </div>

        {s?.connected && (
          <div className="rounded-2xl border bg-card p-6 shadow-card">
            <h3 className="font-bold">Reklama kabinetlari</h3>
            <div className="mt-4 divide-y">
              {ad.accounts.data?.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-3">
                  <div><p className="font-semibold">{a.name}</p><p className="text-xs text-muted-foreground">{a.id} · {a.currency} · {a.account_status === 1 ? "Faol" : "Faol emas"}</p></div>
                  <p className="text-sm">Jami sarf: <b>{fmtMoney(Number(a.amount_spent) / 100, a.currency)}</b></p>
                </div>
              ))}
              {ad.accounts.error && <p className="text-sm text-destructive">{(ad.accounts.error as Error).message}</p>}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
