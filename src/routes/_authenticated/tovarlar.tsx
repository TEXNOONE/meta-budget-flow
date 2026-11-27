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
import { Textarea } from "@/components/ui/textarea";
import { ImagesEditor, ProductThumb } from "@/components/ProductImages";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/tovarlar")({
  head: () => ({ meta: [{ title: "Tovarlar — MTG" }, { name: "description", content: "Tovarlar katalogi: nomi, brendi va shtrix kodi." }] }),
  component: Page,
});

const empty = { id: "", name: "", brand: "", barcode: "", sku: "", unit: "dona", description: "", images: [] as string[] };
function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const products = useProducts();
  const rate = useRate().data ?? 12800;
  const costs = useQuery({ queryKey: ["costs"], enabled: !!me?.isMgr, queryFn: async () => (await supabase.from("product_costs").select("*")).data ?? [] });
  const stock = useQuery({ queryKey: ["stock-all"], queryFn: async () => (await supabase.from("stock").select("product_id, qty")).data ?? [] });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [uploading, setUploading] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Nomini kiriting");
      const bc = f.barcode.trim();
      if (bc && !/^\d{6,14}$/.test(bc)) throw new Error("Shtrix kod faqat raqamlardan iborat bo'lsin (6–14 ta)");
      const row = { name: f.name.trim(), brand: f.brand.trim() || null, barcode: bc || null, sku: f.sku.trim() || null, unit: f.unit || "dona", images: f.images, description: f.description.trim() || null };
      const { error } = f.id ? await supabase.from("products").update(row).eq("id", f.id) : await supabase.from("products").insert(row);
      if (error) throw error.code === "23505" ? new Error("Bu shtrix kod boshqa tovarda bor") : error;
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
      <Table head={["", "Tovar", "Brend", "Shtrix kod", "Artikul", ...(me?.isMgr ? ["Tannarx"] : []), "Jami qoldiq", ""]} empty={rows.length === 0}>
        {rows.map((p) => (
          <tr key={p.id} className="border-t">
            <td className="p-2"><ProductThumb path={p.images?.[0]} /></td>
            <td className="p-3"><p className="font-semibold">{p.name}</p>{p.description && <p className="line-clamp-2 max-w-xs text-xs text-muted-foreground">{p.description}</p>}</td>
            <td className="p-3 text-sm">{p.brand ?? "—"}</td>
            <td className="p-3 font-mono text-xs">{p.barcode ?? "—"}</td>
            <td className="p-3 text-xs">{p.sku ?? "—"}</td>
            {me?.isMgr && <td className="p-3">{fmtUSD(cost.get(p.id) ?? 0)}<p className="text-xs text-muted-foreground">{fmtUZS((cost.get(p.id) ?? 0) * rate)}</p></td>}
            <td className="p-3">{fmtNum(qty.get(p.id) ?? 0)} {p.unit}</td>
            <td className="p-3 whitespace-nowrap text-right">{me?.isOwner && <>
              <Button size="sm" variant="ghost" onClick={() => { setF({ id: p.id, name: p.name, brand: p.brand ?? "", barcode: p.barcode ?? "", sku: p.sku ?? "", unit: p.unit, description: p.description ?? "", images: p.images ?? [] }); setOpen(true); }}>Tahrirlash</Button>
              <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(p.id)}><Trash2 /></Button>
            </>}</td>
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{f.id ? "Tovarni tahrirlash" : "Yangi tovar"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Rasmlar</Label><div className="mt-1"><ImagesEditor value={f.images} onChange={(images) => setF((x) => ({ ...x, images }))} onBusy={setUploading} /></div></div>
            <div><Label>Tovar nomi</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Brend</Label><Input value={f.brand} placeholder="Masalan: Samsung" onChange={(e) => setF({ ...f, brand: e.target.value })} /></div>
            <div>
              <Label>Shtrix kod</Label>
              <Input inputMode="numeric" value={f.barcode} placeholder="Bo'sh qoldirsangiz, tizim noyob kod yaratadi" onChange={(e) => setF({ ...f, barcode: e.target.value.replace(/\D/g, "") })} />
              <p className="mt-1 text-xs text-muted-foreground">Tovarda shtrix kod bo'lmasa, maydonni bo'sh qoldiring — saqlanganda noyob EAN-13 kod beriladi.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Artikul</Label><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></div>
              <div><Label>O'lchov birligi</Label><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></div>
            </div>
            <div><Label>Tovar tasnifi</Label><Textarea rows={3} value={f.description} placeholder="Xususiyatlari: hajmi, quvvati, kafolati…" onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
            <p className="text-xs text-muted-foreground">Tannarx xariddan olinadi, sotuv narxi «Narxlar ro'yxati» bo'limida belgilanadi.</p>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending || uploading} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
