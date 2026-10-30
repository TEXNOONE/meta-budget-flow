import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { ConnectMetaCta } from "@/components/AccountPicker";
import { useMetaStatus } from "@/hooks/use-ad-account";
import { supabase } from "@/integrations/supabase/client";
import { getAccountInsights, listAdAccounts } from "@/lib/meta.functions";
import { fmtMoney, fmtNum } from "@/lib/brand";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/_authenticated/budget")({
  head: () => ({ meta: [{ title: "Byudjet nazorati — Targetly" }] }),
  component: Budget,
});

function Budget() {
  const qc = useQueryClient();
  const meta = useMetaStatus();
  const accountsFn = useServerFn(listAdAccounts);
  const connected = !!meta.data?.connected;
  const clients = useQuery({
    queryKey: ["clients-full"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
  const accounts = useQuery({ queryKey: ["ad-accounts"], queryFn: () => accountsFn(), enabled: connected });
  const link = useMutation({
    mutationFn: async ({ id, ad_account_id }: { id: string; ad_account_id: string | null }) => {
      const { error } = await supabase.from("clients").update({ ad_account_id }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["clients-full"] }); toast.success("Kabinet bog'landi"); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell title="Byudjet nazorati">
      <p className="mb-6 max-w-2xl text-muted-foreground">Har bir mijozning oylik byudjeti va shu oydagi haqiqiy Meta sarfi. Mijozga reklama kabinetini bog'lang.</p>
      {!connected && !meta.isLoading && <div className="mb-6"><ConnectMetaCta /></div>}
      {clients.isLoading && <p className="text-muted-foreground">Yuklanmoqda…</p>}
      {clients.isError && <div className="rounded-2xl border bg-card p-6 text-destructive">Mijozlarni yuklab bo'lmadi</div>}
      {clients.data?.length === 0 && <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-muted-foreground">Avval Mijozlar bo'limida mijoz qo'shing.</div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {clients.data?.map((c) => (
          <div key={c.id} className="rounded-2xl border bg-card p-6 shadow-card">
            <h3 className="text-xl font-bold">{c.name}</h3>
            <p className="text-sm text-muted-foreground">Oylik byudjet: {fmtMoney(Number(c.monthly_budget))}</p>
            {connected && (
              <Select value={c.ad_account_id ?? "none"} onValueChange={(v) => link.mutate({ id: c.id, ad_account_id: v === "none" ? null : v })}>
                <SelectTrigger className="mt-3 h-9"><SelectValue placeholder="Kabinetni tanlang" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Kabinet bog'lanmagan</SelectItem>
                  {accounts.data?.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {connected && c.ad_account_id && <ClientSpend accountId={c.ad_account_id} budget={Number(c.monthly_budget)} />}
          </div>
        ))}
      </div>
    </AppShell>
  );
}

function ClientSpend({ accountId, budget }: { accountId: string; budget: number }) {
  const fn = useServerFn(getAccountInsights);
  const q = useQuery({ queryKey: ["insights", accountId, "this_month"], queryFn: () => fn({ data: { accountId, datePreset: "this_month" } }) });
  if (q.isLoading) return <p className="mt-4 text-sm text-muted-foreground">Sarf yuklanmoqda…</p>;
  if (q.isError || !q.data) return <p className="mt-4 text-sm text-destructive">Meta ma'lumotini olib bo'lmadi</p>;
  const spent = q.data.spend;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;
  const remaining = Math.max(budget - spent, 0);
  const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const expected = budget > 0 ? (budget * (now.getDate() / daysInMonth)) : 0;
  const over = budget > 0 && spent > expected * 1.1;
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-end justify-between">
        <p className="font-display text-2xl font-bold">{fmtMoney(spent)}</p>
        <p className="text-xs text-muted-foreground">{budget > 0 ? `${pct.toFixed(0)}% sarflandi` : "Byudjet kiritilmagan"}</p>
      </div>
      <Progress value={pct} />
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-center">
        <div><p className="font-display font-bold">{fmtMoney(remaining)}</p><p className="text-xs text-muted-foreground">Qoldiq</p></div>
        <div><p className="font-display font-bold">{fmtMoney(daysLeft ? remaining / daysLeft : 0)}</p><p className="text-xs text-muted-foreground">Kunlik tavsiya</p></div>
        <div><p className="font-display font-bold">{fmtNum(q.data.leads)}</p><p className="text-xs text-muted-foreground">Lidlar · CPL {q.data.leads ? fmtMoney(q.data.cpl) : "—"}</p></div>
      </div>
      {over && <p className="text-xs font-semibold text-destructive">Sarf rejadan tez ketmoqda — kunlik byudjetni kamaytiring.</p>}
    </div>
  );
}
