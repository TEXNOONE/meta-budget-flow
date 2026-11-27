import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Pick, Table, errMsg, useProducts, useRate } from "@/components/erp";
import { fmtUZS } from "@/lib/brand";
import { salePrice, type MarkupType } from "@/lib/erp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/narxlar")({
  head: () => ({ meta: [{ title: "Narxlar ro'yxati — MTG" }, { name: "description", content: "Tannarx ustiga ustama qo'yib sotuv narxini belgilash." }] }),
  component: Page,
});

type Cost = { product_id: string; cost_usd: number; markup_type: string; markup_value: number };
type Prod = { id: string; name: string; brand: string | null; barcode: string | null; sale_price_uzs: number };

function Row({ p, c, rate, canEdit }: { p: Prod; c: Cost | undefined; rate: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const costUZS = Number(c?.cost_usd ?? 0) * rate;
  const [type, setType] = useState<MarkupType>((c?.markup_type as MarkupType) ?? "percent");
  const [val, setVal] = useState(String(c?.markup_value ?? 0));
  const v = Number(val || 0);
  const preview = salePrice(costUZS, type, v);
  const dirty = type !== (c?.markup_type ?? "percent") || v !== Number(c?.markup_value ?? 0);
  const save = useMutation({
    mutationFn: async () => {
      if (!(v >= 0)) throw new Error("Ustama manfiy bo'lmasin");
      const { error } = await supabase.from("product_costs").upsert({ product_id: p.id, cost_usd: Number(c?.cost_usd ?? 0), markup_type: type, markup_value: v });
      if (error) throw error;
      if (v === 0 && type === "percent") await supabase.from("products").update({ sale_price_uzs: preview }).eq("id", p.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["products"] }); qc.invalidateQueries({ queryKey: ["costs"] }); toast.success(`${p.name}: ${fmtUZS(preview)}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <tr className="border-t">
      <td className="p-3"><p className="font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{[p.brand, p.barcode].filter(Boolean).join(" · ") || "—"}</p></td>
      <td className="p-3">{c ? fmtUZS(costUZS) : <span className="text-xs text-muted-foreground">Xarid qilinmagan</span>}</td>
      <td className="p-3">
        <div className="flex gap-2">
          <Pick value={type} onChange={(x) => setType(x as MarkupType)} options={[{ value: "percent", label: "Foiz (%)" }, { value: "amount", label: "So'm" }]} className="w-32" />
          <Input type="number" min={0} value={val} disabled={!canEdit} onChange={(e) => setVal(e.target.value)} className="w-28" />
        </div>
      </td>
      <td className="p-3">
        <p className="font-semibold">{fmtUZS(dirty ? preview : Number(p.sale_price_uzs))}</p>
        <p className="text-xs text-muted-foreground">Foyda: {fmtUZS((dirty ? preview : Number(p.sale_price_uzs)) - costUZS)}</p>
      </td>
      <td className="p-3 text-right">{canEdit && <Button size="sm" variant="ink" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Saqlash</Button>}</td>
    </tr>
  );
}

function Page() {
  const me = useMe().data;
  const rate = useRate().data ?? 12800;
  const products = useProducts();
  const costs = useQuery({ queryKey: ["costs"], enabled: !!me?.isMgr, queryFn: async () => (await supabase.from("product_costs").select("*")).data ?? [] });
  const [q, setQ] = useState("");
  const cmap = new Map((costs.data ?? []).map((c) => [c.product_id, c as Cost]));
  const rows = ((products.data ?? []) as Prod[]).filter((p) => !q || `${p.name} ${p.brand ?? ""} ${p.barcode ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <AppShell title="Narxlar ro'yxati" roles={["owner", "seo"]} actions={<Input placeholder="Nomi, brendi yoki shtrix kodi" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />}>
      <p className="mb-4 text-sm text-muted-foreground">Tannarx xarid hujjatlaridan olinadi (kurs {fmtUZS(rate)}). Ustamani so'mda (5 000 + 500 = 5 500) yoki foizda (5 000 + 12% = 5 600) qo'ying. Yangi xarid tannarxni o'zgartirsa, sotuv narxi ustama bo'yicha o'zi qayta hisoblanadi.{!me?.isOwner && " Narxni faqat tashkilot egasi o'zgartiradi."}</p>
      <Table head={["Tovar", "Tannarx", "Ustama", "Sotuv narxi", ""]} empty={rows.length === 0}>
        {costs.isSuccess && rows.map((p) => <Row key={p.id + (cmap.get(p.id)?.markup_value ?? "")} p={p} c={cmap.get(p.id)} rate={rate} canEdit={!!me?.isOwner} />)}
      </Table>
    </AppShell>
  );
}
