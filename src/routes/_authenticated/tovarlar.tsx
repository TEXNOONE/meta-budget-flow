import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Table, errMsg, useProducts, useRate } from "@/components/erp";
import { fmtNum, fmtUSD, fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/tovarlar")({
  head: () => ({ meta: [{ title: "Tovarlar — MTG" }, { name: "description", content: "Tovarlar katalogi va sotuv narxlari." }] }),
  component: Page,
});

const empty = { id: "", name: "", sku: "", unit: "dona", price: "" };
function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const products = useProducts();
  const rate = useRate().data ?? 12800;
  const costs = useQuery({ queryKey: ["costs"], enabled: !!me?.isMgr, queryFn: async () => (await supabase.from("product_costs").select("*")).data ?? [] });
  const stock = useQuery({ queryKey: ["stock-all"], queryFn: async () => (await supabase.from("stock").select("product_id, qty")).data ?? [] });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Nomini kiriting");
      const row = { name: f.name.trim(), sku: f.sku || null, unit: f.unit || "dona", sale_price_uzs: Number(f.price || 0) };
      const { error } = f.id ? await supabase.from("products").update(row).eq("id", f.id) : await supabase.from("products").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["products"] }); setOpen(false); toast.success("Saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("products").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const cost = new Map((costs.data ?? []).map((c) => [c.product_id, Number(c.cost_usd)]));
  const qty = new Map<string, number>();
  for (const s of stock.data ?? []) qty.set(s.product_id, (qty.get(s.product_id) ?? 0) + Number(s.qty));
  const rows = products.data ?? [];
  return (
    <AppShell title="Tovarlar" roles={["owner", "seo", "warehouse"]} actions={<Button variant="hero" onClick={() => { setF(empty); setOpen(true); }}><Plus /> Tovar qo'shish</Button>}>
      <Table head={["Tovar", "Artikul", "Sotuv narxi", ...(me?.isMgr ? ["Tannarx"] : []), "Jami qoldiq", ""]} empty={rows.length === 0}>
        {rows.map((p) => (
          <tr key={p.id} className="border-t">
            <td className="p-3 font-semibold">{p.name}</td>
            <td className="p-3 text-xs">{p.sku ?? "—"}</td>
            <td className="p-3">{fmtUZS(Number(p.sale_price_uzs))}</td>
            {me?.isMgr && <td className="p-3">{fmtUSD(cost.get(p.id) ?? 0)}<p className="text-xs text-muted-foreground">{fmtUZS((cost.get(p.id) ?? 0) * rate)}</p></td>}
            <td className="p-3">{fmtNum(qty.get(p.id) ?? 0)} {p.unit}</td>
            <td className="p-3 whitespace-nowrap text-right">{me?.isOwner && <>
              <Button size="sm" variant="ghost" onClick={() => { setF({ id: p.id, name: p.name, sku: p.sku ?? "", unit: p.unit, price: String(p.sale_price_uzs) }); setOpen(true); }}>Tahrirlash</Button>
              <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(p.id)}><Trash2 /></Button>
            </>}</td>
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{f.id ? "Tovarni tahrirlash" : "Yangi tovar"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nomi</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Artikul</Label><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></div>
              <div><Label>O'lchov birligi</Label><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></div>
            </div>
            <div><Label>Sotuv narxi (so'm)</Label><Input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
