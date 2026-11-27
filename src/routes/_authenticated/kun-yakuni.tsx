import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyShiftClosed } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Panel, Table, errMsg, useBranches, useOpenShift } from "@/components/erp";
import { fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/kun-yakuni")({
  head: () => ({ meta: [{ title: "Kun yakuni — MTG" }, { name: "description", content: "Kassani yopish va kunlik sotuv hisoboti." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const branches = useBranches();
  const [pick, setPick] = useState("");
  const branch = me?.isMgr ? pick : (me?.branchId ?? "");
  const shift = useOpenShift(branch);
  const [counted, setCounted] = useState("");
  const live = useQuery({
    queryKey: ["shift-live", shift.data?.id], enabled: !!shift.data,
    queryFn: async () => {
      const [{ data: s }, { data: d }] = await Promise.all([
        supabase.from("sales").select("total_uzs, payment, return_of").eq("shift_id", shift.data!.id),
        supabase.from("cash_docs").select("amount").eq("branch_id", branch).eq("kind", "out").eq("currency", "UZS").gte("created_at", shift.data!.opened_at),
      ]);
      const cash = (s ?? []).filter((x) => x.payment === "cash").reduce((a, x) => a + Number(x.total_uzs), 0);
      const card = (s ?? []).filter((x) => x.payment === "card").reduce((a, x) => a + Number(x.total_uzs), 0);
      const out = (d ?? []).reduce((a, x) => a + Number(x.amount), 0);
      return { cash, card, out, count: (s ?? []).filter((x) => !x.return_of).length };
    },
  });
  const history = useQuery({ queryKey: ["shifts", branch], queryFn: async () => {
    let q = supabase.from("cash_shifts").select("*").eq("status", "closed").order("closed_at", { ascending: false }).limit(60);
    if (branch) q = q.eq("branch_id", branch);
    return (await q).data ?? [];
  } });
  const notify = useServerFn(notifyShiftClosed);
  const close = useMutation({
    mutationFn: async () => { const id = shift.data!.id; const { error } = await supabase.rpc("close_shift", { _id: id, _closing: Number(counted || 0) }); if (error) throw error; notify({ data: { shiftId: id } }).catch(() => {}); },
    onSuccess: () => { setCounted(""); qc.invalidateQueries(); toast.success("Kun yakunlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const l = live.data;
  const expected = shift.data && l ? Number(shift.data.opening_cash) + l.cash - l.out : 0;
  return (
    <AppShell title="Kun yakuni" roles={["owner", "seo", "cashier", "branch_manager"]} actions={me?.isMgr && <BranchPick noCentral value={pick} onChange={setPick} />}>
      {branch && shift.data && l && (
        <Panel title="Joriy smena">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Cheklar" value={l.count} />
            <Stat label="Naqd sotuv" value={fmtUZS(l.cash)} />
            <Stat label="Karta sotuv" value={fmtUZS(l.card)} />
            <Stat accent label="Kassada bo'lishi kerak" value={fmtUZS(expected)} hint={`Boshlang'ich ${fmtUZS(Number(shift.data.opening_cash))}, chiqim ${fmtUZS(l.out)}`} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Input type="number" placeholder="Kassadagi haqiqiy naqd (so'm)" value={counted} onChange={(e) => setCounted(e.target.value)} className="w-72" />
            <Button variant="hero" disabled={close.isPending} onClick={() => confirm("Kun yakunlansinmi?") && close.mutate()}>Kunni yakunlash</Button>
          </div>
        </Panel>
      )}
      {branch && !shift.data && <p className="mb-4 text-muted-foreground">Ochiq smena yo'q.</p>}
      <h2 className="mb-3 mt-6 font-display text-lg font-bold">Kunlik sotuv hisobotlari</h2>
      <Table head={["Sana", "Filial", "Cheklar", "Naqd", "Karta", "Jami sotuv", "Kutilgan naqd", "Haqiqiy qoldiq", "Farq", ""]} empty={(history.data ?? []).length === 0}>
        {(history.data ?? []).map((s) => {
          const exp = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out);
          const diff = Number(s.closing_cash ?? 0) - exp;
          return (
            <tr key={s.id} className="border-t">
              <td className="p-3 text-xs">{new Date(s.closed_at ?? s.opened_at).toLocaleDateString("uz-UZ")}</td>
              <td className="p-3">{bName.get(s.branch_id)}</td>
              <td className="p-3">{s.sales_count}</td>
              <td className="p-3">{fmtUZS(Number(s.cash_sales))}</td>
              <td className="p-3">{fmtUZS(Number(s.card_sales))}</td>
              <td className="p-3 font-semibold">{fmtUZS(Number(s.cash_sales) + Number(s.card_sales))}</td>
              <td className="p-3">{fmtUZS(exp)}</td>
              <td className="p-3 font-semibold">{fmtUZS(Number(s.closing_cash ?? 0))}</td>
              <td className={`p-3 font-semibold ${diff < 0 ? "text-destructive" : ""}`}>{fmtUZS(diff)}</td>
              <td className="p-1"><DocPdf kind="shift" id={s.id} /></td>
            </tr>
          );
        })}
      </Table>
    </AppShell>
  );
}
