import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { INV_CLS, InventoryCount } from "@/components/InventoryCount";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Pick, Table, errMsg, useBranches, useProducts } from "@/components/erp";
import { fmtUZS } from "@/lib/brand";
import { INV_LABEL } from "@/lib/inventory";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/inventarizatsiya")({
  head: () => ({ meta: [{ title: "Inventarizatsiya — MTG" }, { name: "description", content: "Ombor qoldiqlarini sanash va tasdiqlash." }] }),
  validateSearch: (s: Record<string, unknown>): { doc?: string } => (typeof s["doc"] === "string" ? { doc: s["doc"] } : {}),
  component: Page,
});

function StartDialog({ fixed, isMgr, onStart, onClose }: { fixed: string; isMgr: boolean; onStart: (id: string) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const groups = [...new Set((useProducts().data ?? []).filter((p) => !p.archived).map((p) => p.group_name).filter((g): g is string => !!g))].sort();
  const [f, setF] = useState({ branch: fixed, group: "all", blind: false, note: "" });
  const start = useMutation({
    mutationFn: async () => {
      if (!f.branch) throw new Error("Ombor yoki filialni tanlang");
      const { data, error } = await supabase.rpc("start_inventory", { _b: f.branch, _group: f.group === "all" ? "" : f.group, _blind: f.blind, _note: f.note });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => { void qc.invalidateQueries({ queryKey: ["inventories"] }); onStart(id); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 sm:max-w-md">
        <DialogHeader><DialogTitle>Yangi inventarizatsiya</DialogTitle><DialogDescription>Sanash paytida savdo to'xtamasa ham bo'ladi. Har bir son darrov saqlanadi.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          {!fixed && <div><Label>Qayerda sanaymiz</Label><BranchPick className="w-full" value={f.branch} onChange={(branch) => setF({ ...f, branch })} /></div>}
          <div><Label>Nimani sanaymiz</Label><Pick className="w-full" value={f.group} onChange={(group) => setF({ ...f, group })} options={[{ value: "all", label: "Hamma tovarni" }, ...groups.map((g) => ({ value: g, label: `Faqat: ${g}` }))]} /></div>
          <div><Label htmlFor="inv-note">Izoh</Label><Input id="inv-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          {isMgr && <label className="flex cursor-pointer items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={f.blind} onCheckedChange={(v) => setF({ ...f, blind: v === true })} /><span><b>Xodimga tizimdagi sonni ko'rsatmaslik</b><span className="block text-xs text-muted-foreground">Xodim haqiqatan sanaydi, tayyor raqamni ko'chirib qo'ymaydi.</span></span></label>}
        </div>
        <DialogFooter><Button variant="hero" disabled={start.isPending} onClick={() => start.mutate()}>Sanashni boshlash</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Page() {
  const me = useMe().data;
  const { doc } = Route.useSearch();
  const navigate = Route.useNavigate();
  const branches = useBranches();
  const [starting, setStarting] = useState(false);
  const list = useQuery({
    queryKey: ["inventories"], enabled: !!me && !doc,
    queryFn: async () => { const { data, error } = await supabase.from("inventories").select("*, inventory_items(system_qty, counted_qty, inventory_item_costs(cost_uzs))").order("number", { ascending: false }).limit(50); if (error) throw error; return data; },
  });
  const open = (id: string) => void navigate({ search: { doc: id } });
  const bName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const rows = list.data ?? [];
  return (
    <AppShell title="Inventarizatsiya" roles={["owner", "seo", "warehouse", "branch_manager"]} actions={!doc && <Button variant="hero" onClick={() => setStarting(true)}><Plus /> Yangi inventarizatsiya</Button>}>
      {doc && me ? <InventoryCount key={doc} id={doc} me={me} onClose={() => void navigate({ search: {} })} /> : list.isError ? (
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Ro'yxat yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(list.error)}</p><Button variant="outline" size="sm" onClick={() => void list.refetch()}>Qayta urinish</Button></div>
      ) : list.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : (
        <Table head={["№", "Sana", "Joy", "Sanaldi", "Kamomad", "Ortiqcha", "Holat"]} empty={rows.length === 0}>
          {rows.map((i) => {
            const hide = i.blind && !me?.isMgr;
            const part = (sign: 1 | -1) => { const x = i.inventory_items.map((t) => ({ d: (Number(t.counted_qty) - Number(t.system_qty)) * sign, c: Number(t.inventory_item_costs?.cost_uzs ?? 0) })).filter((t) => t.d > 0); return { n: x.length, sum: x.reduce((a, t) => a + t.d * t.c, 0) }; };
            const short = part(-1), over = part(1);
            return (
              <tr key={i.id} className={`cursor-pointer border-t hover:bg-muted/40 ${i.status === "cancelled" ? "opacity-60" : ""}`} onClick={() => open(i.id)}>
                <td className="p-3"><button className="font-semibold text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); open(i.id); }}>{i.number}</button></td>
                <td className="whitespace-nowrap p-3 text-xs">{i.date}</td>
                <td className="p-3 font-semibold">{bName.get(i.branch_id) ?? "—"}{i.group_name && <p className="text-xs font-normal text-muted-foreground">{i.group_name}</p>}</td>
                <td className="p-3">{i.inventory_items.length} ta</td>
                <td className={`whitespace-nowrap p-3 ${short.n && !hide ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{hide ? "—" : `${short.n} ta`}{!hide && short.sum > 0 && <p className="text-xs font-normal">{fmtUZS(short.sum)}</p>}</td>
                <td className={`whitespace-nowrap p-3 ${over.n && !hide ? "font-semibold text-emerald-700" : "text-muted-foreground"}`}>{hide ? "—" : `${over.n} ta`}{!hide && over.sum > 0 && <p className="text-xs font-normal">{fmtUZS(over.sum)}</p>}</td>
                <td className="p-3"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${INV_CLS[i.status] ?? ""}`}>{INV_LABEL[i.status] ?? i.status}</span></td>
              </tr>
            );
          })}
        </Table>
      )}
      {starting && me && <StartDialog fixed={me.role === "branch_manager" ? (me.branchId ?? "") : ""} isMgr={me.isMgr} onStart={(id) => { setStarting(false); open(id); }} onClose={() => setStarting(false)} />}
    </AppShell>
  );
}
