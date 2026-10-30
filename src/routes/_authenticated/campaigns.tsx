import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronRight, Pencil } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { AccountPicker, ConnectMetaCta } from "@/components/AccountPicker";
import { useAdAccount } from "@/hooks/use-ad-account";
import { listAdsets, listCampaigns, updateMetaObject } from "@/lib/meta.functions";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { fmtMoney, fmtNum } from "@/lib/brand";

export const Route = createFileRoute("/_authenticated/campaigns")({
  head: () => ({ meta: [{ title: "Kampaniyalar va byudjet — Targetly" }] }),
  component: Campaigns,
});

type Editing = { id: string; name: string; budget: number } | null;

function Campaigns() {
  const ad = useAdAccount();
  const [preset, setPreset] = useState("last_7d");
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [value, setValue] = useState("");
  const qc = useQueryClient();
  const listFn = useServerFn(listCampaigns);
  const updateFn = useServerFn(updateMetaObject);
  const cur = ad.account?.currency ?? "USD";

  const campaigns = useQuery({
    queryKey: ["campaigns", ad.accountId, preset],
    queryFn: () => listFn({ data: { accountId: ad.accountId!, datePreset: preset } }),
    enabled: !!ad.accountId,
  });
  const update = useMutation({
    mutationFn: (d: { id: string; status?: "ACTIVE" | "PAUSED"; dailyBudget?: number }) => updateFn({ data: d }),
    onSuccess: () => {
      toast.success("Meta'da yangilandi");
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      qc.invalidateQueries({ queryKey: ["adsets"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startEdit = (id: string, name: string, budget: number) => {
    setEditing({ id, name, budget });
    setValue(String(budget));
  };

  return (
    <AppShell title="Kampaniyalar va byudjet" actions={<AccountPicker ad={ad} preset={preset} setPreset={setPreset} />}>
      {!ad.status.data?.connected ? (
        <ConnectMetaCta />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Holat</th><th className="p-3">Kampaniya</th><th className="p-3">Kunlik byudjet</th>
                <th className="p-3 text-right">Sarf</th><th className="p-3 text-right">Lidlar</th><th className="p-3 text-right">CPL</th>
                <th className="p-3 text-right">CTR</th><th className="p-3 text-right">Kliklar</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.isLoading && <tr><td colSpan={8} className="p-10 text-center text-muted-foreground">Yuklanmoqda…</td></tr>}
              {campaigns.error && <tr><td colSpan={8} className="p-10 text-center text-destructive">{(campaigns.error as Error).message}</td></tr>}
              {campaigns.data?.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-muted-foreground">Kampaniyalar yo'q</td></tr>}
              {campaigns.data?.map((c: any) => (
                <Fragment key={c.id}>
                  <tr className="border-t hover:bg-muted/40">
                    <td className="p-3">
                      <Switch checked={c.status === "ACTIVE"} onCheckedChange={(v) => update.mutate({ id: c.id, status: v ? "ACTIVE" : "PAUSED" })} />
                    </td>
                    <td className="p-3">
                      <button className="flex items-center gap-1 text-left font-semibold" onClick={() => setOpen(open === c.id ? null : c.id)}>
                        {open === c.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}{c.name}
                      </button>
                      <p className="ml-5 text-xs text-muted-foreground">{c.objective} · {c.effectiveStatus}</p>
                    </td>
                    <td className="p-3">
                      {c.dailyBudget != null ? (
                        <button className="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2 py-1 font-semibold text-primary" onClick={() => startEdit(c.id, c.name, c.dailyBudget!)}>
                          {fmtMoney(c.dailyBudget, cur)} <Pencil className="size-3" />
                        </button>
                      ) : c.lifetimeBudget != null ? (
                        <span className="text-xs text-muted-foreground">Umumiy: {fmtMoney(c.lifetimeBudget, cur)}</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Guruhlar darajasida</span>
                      )}
                    </td>
                    <td className="p-3 text-right font-semibold">{fmtMoney(c.spend, cur)}</td>
                    <td className="p-3 text-right">{fmtNum(c.leads)}</td>
                    <td className="p-3 text-right">{c.cpl ? fmtMoney(c.cpl, cur) : "—"}</td>
                    <td className="p-3 text-right">{c.ctr.toFixed(2)}%</td>
                    <td className="p-3 text-right">{fmtNum(c.clicks)}</td>
                  </tr>
                  {open === c.id && <AdsetRows campaignId={c.id} preset={preset} cur={cur} onEdit={startEdit} onToggle={(id, v) => update.mutate({ id, status: v ? "ACTIVE" : "PAUSED" })} />}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Kunlik byudjet: {editing?.name}</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <Input type="number" min={1} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} className="h-12 text-lg" />
            <span className="font-semibold">{cur}</span>
          </div>
          <div className="flex gap-2">
            {[-20, -10, 10, 20, 50].map((p) => (
              <Button key={p} size="sm" variant="secondary" onClick={() => setValue(String(Math.max(1, +(editing!.budget * (1 + p / 100)).toFixed(2))))}>
                {p > 0 ? "+" : ""}{p}%
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="hero" disabled={update.isPending} onClick={() => editing && update.mutate({ id: editing.id, dailyBudget: Number(value) })}>Saqlash</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function AdsetRows({ campaignId, preset, cur, onEdit, onToggle }: { campaignId: string; preset: string; cur: string; onEdit: (id: string, n: string, b: number) => void; onToggle: (id: string, v: boolean) => void }) {
  const fn = useServerFn(listAdsets);
  const q = useQuery({ queryKey: ["adsets", campaignId, preset], queryFn: () => fn({ data: { campaignId, datePreset: preset } }) });
  if (q.isLoading) return <tr><td colSpan={8} className="bg-muted/30 p-4 text-center text-xs">Guruhlar yuklanmoqda…</td></tr>;
  return (
    <>
      {q.data?.map((a: any) => (
        <tr key={a.id} className="bg-muted/30 text-xs">
          <td className="p-3 pl-6"><Switch checked={a.status === "ACTIVE"} onCheckedChange={(v) => onToggle(a.id, v)} /></td>
          <td className="p-3 pl-8">{a.name}</td>
          <td className="p-3">
            {a.dailyBudget != null ? (
              <button className="inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1 font-semibold" onClick={() => onEdit(a.id, a.name, a.dailyBudget!)}>
                {fmtMoney(a.dailyBudget, cur)} <Pencil className="size-3" />
              </button>
            ) : <span className="text-muted-foreground">—</span>}
          </td>
          <td className="p-3 text-right">{fmtMoney(a.spend, cur)}</td>
          <td className="p-3 text-right">{a.leads}</td>
          <td className="p-3 text-right">{a.cpl ? fmtMoney(a.cpl, cur) : "—"}</td>
          <td className="p-3" /><td className="p-3 text-right">{fmtNum(a.clicks)}</td>
        </tr>
      ))}
    </>
  );
}
