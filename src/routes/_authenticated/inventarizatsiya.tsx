import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyEvent } from "@/lib/telegram.functions";
import { DocPdf } from "@/components/DocPdf";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Panel, Table, errMsg, useBranches, useStock } from "@/components/erp";
import { fmtNum } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/inventarizatsiya")({
  head: () => ({ meta: [{ title: "Inventarizatsiya — MTG" }, { name: "description", content: "Ombor qoldiqlarini sanash va tasdiqlash." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const branches = useBranches();
  const [pick, setPick] = useState("");
  const branch = me?.role === "branch_manager" ? (me.branchId ?? "") : pick;
  const stock = useStock(branch);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const history = useQuery({ queryKey: ["inventories"], queryFn: async () => (await supabase.from("inventories").select("*, inventory_items(system_qty, counted_qty, products(name))").order("created_at", { ascending: false }).limit(30)).data ?? [] });
  const post = useMutation({
    mutationFn: async () => {
      const items = Object.entries(counts).filter(([, v]) => v !== "").map(([product_id, v]) => ({ product_id, counted: Number(v) }));
      if (!items.length) throw new Error("Kamida bitta tovar sanog'ini kiriting");
      const { data: iid, error } = await supabase.rpc("post_inventory", { _b: branch, _items: items, _note: "" });
      if (error) throw error;
      if (iid) notify({ data: { kind: "inventory", id: iid } }).catch(() => {});
    },
    onSuccess: () => { setCounts({}); qc.invalidateQueries(); toast.success("Inventarizatsiya tasdiqlandi, qoldiqlar yangilandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const rows = stock.data ?? [];
  return (
    <AppShell title="Inventarizatsiya" roles={["owner", "seo", "warehouse", "branch_manager"]} actions={me?.role !== "branch_manager" && <BranchPick value={pick} onChange={(v) => { setPick(v); setCounts({}); }} />}>
      {!branch ? <p className="text-muted-foreground">Ombor yoki filialni tanlang.</p> : (
        <>
          <Table head={["Tovar", "Tizimdagi qoldiq", "Haqiqiy sanoq", "Farq"]} empty={rows.length === 0}>
            {rows.map((s) => {
              const c = counts[s.product_id];
              const diff = c === undefined || c === "" ? null : Number(c) - Number(s.qty);
              return (
                <tr key={s.product_id} className="border-t">
                  <td className="p-3 font-semibold">{s.products?.name}</td>
                  <td className="p-3">{fmtNum(Number(s.qty))} {s.products?.unit}</td>
                  <td className="p-3"><Input type="number" min={0} className="h-8 w-28" value={c ?? ""} onChange={(e) => setCounts({ ...counts, [s.product_id]: e.target.value })} /></td>
                  <td className={`p-3 font-semibold ${diff !== null && diff < 0 ? "text-destructive" : ""}`}>{diff === null ? "—" : fmtNum(diff)}</td>
                </tr>
              );
            })}
          </Table>
          <div className="mt-4 flex justify-end"><Button variant="hero" disabled={post.isPending} onClick={() => confirm("Qoldiqlar sanoq bo'yicha yangilansinmi?") && post.mutate()}>Tasdiqlash</Button></div>
        </>
      )}
      <div className="mt-8"><Panel title="Oldingi inventarizatsiyalar">
        <div className="space-y-2">
          {(history.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Hali yo'q.</p>}
          {(history.data ?? []).map((i) => {
            const short = i.inventory_items.filter((x) => Number(x.counted_qty) < Number(x.system_qty));
            return (
              <div key={i.id} className="rounded-xl border p-3 text-sm">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold">{bName.get(i.branch_id)} <span className="text-xs font-normal text-muted-foreground">{i.date}</span></p><DocPdf kind="inventory" id={i.id} /></div>
                <p className="text-xs text-muted-foreground">{i.inventory_items.length} ta tovar sanaldi{short.length > 0 && ` · kamomad: ${short.map((x) => `${x.products?.name} (${fmtNum(Number(x.counted_qty) - Number(x.system_qty))})`).join(", ")}`}</p>
              </div>
            );
          })}
        </div>
      </Panel></div>
    </AppShell>
  );
}
