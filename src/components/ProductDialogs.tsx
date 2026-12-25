import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Pick, errMsg } from "@/components/erp";
import { ImagesEditor } from "@/components/ProductImages";
import { fmtMoney, fmtNum, fmtUZS } from "@/lib/brand";
import { PRICE_LABEL, rulePrice, type PriceType } from "@/lib/product";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type Product = {
  id: string; name: string; brand: string | null; barcode: string | null; sku: string | null; unit: string; description: string | null; images: string[]; group_name: string | null; min_qty: number; archived: boolean;
  sale: number; costUZS: number; costUSD: number; type: PriceType; value: number; qty: number; byBranch: { name: string; qty: number }[];
};
const PRICE_OPTS = (["fixed", "percent", "amount"] as const).map((value) => ({ value, label: PRICE_LABEL[value] }));

function PriceFields({ type, value, onChange }: { type: PriceType; value: string; onChange: (t: PriceType, v: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label>Narx qanday qo'yiladi</Label><Pick className="w-full" value={type} onChange={(v) => onChange(v as PriceType, "")} options={PRICE_OPTS} /></div>
      <div><Label htmlFor="pr-val">{PRICE_LABEL[type]}</Label><Input id="pr-val" type="number" min={0} value={value} onChange={(e) => onChange(type, e.target.value)} /></div>
    </div>
  );
}
const GroupInput = ({ value, groups, onChange }: { value: string; groups: string[]; onChange: (v: string) => void }) => (
  <><Label htmlFor="pr-group">Guruh</Label><Input id="pr-group" list="pr-groups" placeholder="Masalan: sovunlar" value={value} onChange={(e) => onChange(e.target.value)} /><datalist id="pr-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></>
);

/** Product card: details, price, stock and last purchases. */
export function ProductCard({ p, all, groups, isOwner, isMgr, onClose }: { p: Product | null; all: Product[]; groups: string[]; isOwner: boolean; isMgr: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const canEdit = isOwner || !p;
  const [tab, setTab] = useState<"main" | "stock">("main");
  const [f, setF] = useState({ name: p?.name ?? "", brand: p?.brand ?? "", barcode: p?.barcode ?? "", sku: p?.sku ?? "", unit: p?.unit ?? "dona", description: p?.description ?? "", images: p?.images ?? [], group: p?.group_name ?? "", min: p?.min_qty ? String(p.min_qty) : "" });
  // A price set before rules existed (or typed by hand) is shown as a fixed price.
  const start = { type: (p && p.value > 0 ? p.type : "fixed") as PriceType, value: p && p.value > 0 ? String(p.value) : p && p.sale > 0 ? String(p.sale) : "" };
  const [pr, setPr] = useState(start);
  const [uploading, setUploading] = useState(false);
  const [dup, setDup] = useState("");
  const [newId, setNewId] = useState("");
  const id = p?.id ?? newId;
  const cost = p?.costUZS ?? 0;
  const priceDirty = pr.type !== start.type || pr.value !== start.value;
  const price = priceDirty ? rulePrice(pr.type, Number(pr.value), cost) : p?.sale || null;
  const buys = useQuery({
    queryKey: ["product-buys", p?.id], enabled: !!p && isMgr && tab === "stock",
    queryFn: async () => {
      const [i, s] = await Promise.all([supabase.from("purchase_items").select("qty, price, purchases!inner(id, number, date, currency, status, supplier_id)").eq("product_id", p?.id ?? "").eq("purchases.status", "posted"), supabase.rpc("supplier_names")]);
      if (i.error) throw i.error;
      if (s.error) throw s.error;
      const n = new Map(s.data.map((x) => [x.id, x.name]));
      return i.data.map((x) => ({ qty: Number(x.qty), price: Number(x.price), ...x.purchases, supplier: n.get(x.purchases.supplier_id ?? "") ?? "—" })).sort((a, b) => (a.date === b.date ? b.number - a.number : a.date < b.date ? 1 : -1)).slice(0, 15);
    },
  });
  const save = useMutation({
    mutationFn: async (force: boolean) => {
      const name = f.name.trim(), bc = f.barcode.trim(), sku = f.sku.trim();
      if (!name) throw new Error("Nomini kiriting");
      if (bc && !/^\d{6,14}$/.test(bc)) throw new Error("Shtrix kod faqat raqamlardan iborat bo'lsin (6–14 ta)");
      if (Number(f.min || 0) < 0) throw new Error("Eng kam qoldiq manfiy bo'lmaydi");
      if (isOwner && priceDirty && !(Number(pr.value) > 0)) throw new Error("Narx yoki ustamani kiriting");
      const same = all.find((x) => x.id !== id && (x.name.trim().toLowerCase() === name.toLowerCase() || (!!sku && x.sku?.toLowerCase() === sku.toLowerCase())));
      if (same && !force) { setDup(same.name); return false; }
      const row = { name, brand: f.brand.trim() || null, barcode: bc || null, sku: sku || null, unit: f.unit.trim() || "dona", images: f.images, description: f.description.trim() || null, group_name: f.group.trim() || null, min_qty: Number(f.min || 0) };
      const r = id ? await supabase.from("products").update(row).eq("id", id).select("id").single() : await supabase.from("products").insert(row).select("id").single();
      if (r.error) throw r.error.code === "23505" ? new Error("Bu shtrix kod boshqa tovarda bor") : r.error;
      setNewId(r.data.id); // a retry after a price error edits this product instead of adding a second one
      if (isOwner && priceDirty) {
        const { error } = await supabase.rpc("set_product_prices", { _items: [{ product_id: r.data.id, type: pr.type, value: Number(pr.value) }] });
        if (error) throw new Error(`Tovar saqlandi, lekin narxi saqlanmadi: ${errMsg(error)}`);
      }
      return true;
    },
    onSuccess: (ok) => { if (!ok) return; qc.invalidateQueries(); toast.success("Saqlandi"); onClose(); },
    onError: (e) => { qc.invalidateQueries({ queryKey: ["products"] }); toast.error(errMsg(e)); },
  });
  const act = useMutation({
    mutationFn: async (del: boolean) => { const { error } = del ? await supabase.from("products").delete().eq("id", id) : await supabase.from("products").update({ archived: !p?.archived }).eq("id", id); if (error) throw error; return del; },
    onSuccess: (del) => { qc.invalidateQueries(); toast.success(del ? "O'chirildi" : p?.archived ? "Arxivdan qaytarildi" : "Arxivga o'tkazildi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const set = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setDup(""); };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{p ? p.name : "Yangi tovar"}{p?.archived && " (arxivda)"}</DialogTitle><DialogDescription>{p ? `Omborda ${fmtNum(p.qty)} ${p.unit}` : "Faqat nomi majburiy, qolganini keyin to'ldirsangiz ham bo'ladi."}</DialogDescription></DialogHeader>
        {p && <div className="flex gap-1 border-b">{([["main", isMgr ? "Ma'lumot va narx" : "Ma'lumot"], ["stock", isMgr ? "Qoldiq va xaridlar" : "Qoldiq"]] as const).map(([k, l]) => <button key={k} className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`} onClick={() => setTab(k)}>{l}</button>)}</div>}
        {tab === "stock" && p ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border">{p.byBranch.length ? p.byBranch.map((b) => <div key={b.name} className="flex justify-between border-b px-3 py-2 last:border-b-0"><span>{b.name}</span><b>{fmtNum(b.qty)} {p.unit}</b></div>) : <p className="p-4 text-center text-muted-foreground">Hech qaysi omborda yo'q</p>}</div>
            {isMgr && <div><p className="mb-2 font-semibold">Oxirgi xaridlar</p>
              {buys.isError ? <p className="text-destructive">Yuklanmadi: {errMsg(buys.error)}</p> : buys.isPending ? <p className="text-muted-foreground">Yuklanmoqda…</p> : !buys.data.length ? <p className="text-muted-foreground">Hali xarid qilinmagan</p> : (
                <div className="overflow-x-auto rounded-xl border"><table className="w-full"><tbody>{buys.data.map((b, i) => <tr key={i} className="border-t first:border-t-0"><td className="whitespace-nowrap p-2 pl-3 text-xs">{b.date}</td><td className="p-2"><button className="font-medium text-primary hover:underline" onClick={() => navigate({ to: "/xarid", search: { doc: b.id } })}>№{b.number}</button> {b.supplier}</td><td className="whitespace-nowrap p-2 text-right">{fmtNum(b.qty)} {p.unit}</td><td className="whitespace-nowrap p-2 pr-3 text-right font-semibold">{fmtMoney(b.price, b.currency)}</td></tr>)}</tbody></table></div>)}</div>}
          </div>
        ) : (
          <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label htmlFor="pr-name">Tovar nomi</Label><Input id="pr-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
              <div><GroupInput value={f.group} groups={groups} onChange={(group) => set({ group })} /></div>
              <div><Label htmlFor="pr-brand">Brend</Label><Input id="pr-brand" value={f.brand} onChange={(e) => set({ brand: e.target.value })} /></div>
              <div><Label htmlFor="pr-bc">Shtrix kod</Label><Input id="pr-bc" inputMode="numeric" value={f.barcode} placeholder="Bo'sh qolsa, o'zi yaratiladi" onChange={(e) => set({ barcode: e.target.value.replace(/\D/g, "") })} /></div>
              <div><Label htmlFor="pr-sku">Artikul</Label><Input id="pr-sku" value={f.sku} onChange={(e) => set({ sku: e.target.value })} /></div>
              <div><Label htmlFor="pr-unit">O'lchov birligi</Label><Input id="pr-unit" value={f.unit} onChange={(e) => set({ unit: e.target.value })} /></div>
              <div><Label htmlFor="pr-min">Eng kam qoldiq</Label><Input id="pr-min" type="number" min={0} placeholder="Shundan kamaysa, ogohlantiradi" value={f.min} onChange={(e) => set({ min: e.target.value })} /></div>
            </div>
            {isMgr && (
              <div className="space-y-3 rounded-xl border p-3">
                {isOwner && <PriceFields type={pr.type} value={pr.value} onChange={(type, value) => setPr({ type, value })} />}
                <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                  <div><p className="text-xs text-muted-foreground">Tannarx</p><p className="font-semibold">{cost > 0 ? fmtUZS(cost) : "Xarid qilinmagan"}</p></div>
                  <div><p className="text-xs text-muted-foreground">Sotuv narxi</p><p className="text-lg font-bold">{price ? fmtUZS(price) : "—"}</p></div>
                  {!!price && cost > 0 && <div><p className="text-xs text-muted-foreground">Bittasidan foyda</p><p className={`font-semibold ${price < cost ? "text-destructive" : "text-emerald-700"}`}>{fmtUZS(price - cost)} ({fmtNum(((price - cost) / cost) * 100)}%)</p></div>}
                </div>
                {priceDirty && pr.type !== "fixed" && cost <= 0 && <p className="text-xs text-amber-800">Tannarx hali yo'q. Narx birinchi xariddan keyin o'zi hisoblanadi.</p>}
                {pr.type === "fixed" ? <p className="text-xs text-muted-foreground">Aniq narx xarid yoki kurs o'zgarsa ham o'zgarmaydi.</p> : <p className="text-xs text-muted-foreground">Yangi xaridda narx ustama bo'yicha o'zi qayta hisoblanadi.</p>}
              </div>
            )}
            <div><Label htmlFor="pr-desc">Tavsifi</Label><Textarea id="pr-desc" rows={3} value={f.description} placeholder="Xususiyatlari: hajmi, tarkibi…" onChange={(e) => set({ description: e.target.value })} /></div>
            {canEdit && <div><Label>Rasmlar</Label><div className="mt-1"><ImagesEditor value={f.images} onChange={(images) => setF((x) => ({ ...x, images }))} onBusy={setUploading} /></div></div>}
          </fieldset>
        )}
        {dup && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Nomi yoki artikuli bir xil tovar bor: <b>{dup}</b>. Baribir saqlansinmi?</p>}
        {(canEdit || !p) && tab === "main" && (
          <DialogFooter className="gap-2">
            {p && isOwner && <>
              <Button variant="ghost" className="text-destructive" disabled={act.isPending} onClick={() => confirm(`${p.name} butunlay o'chirilsinmi?`) && act.mutate(true)}>O'chirish</Button>
              <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate(false)}>{p.archived ? "Arxivdan qaytarish" : "Arxivga o'tkazish"}</Button>
            </>}
            <Button variant="hero" disabled={save.isPending || uploading} onClick={() => save.mutate(!!dup)}>{dup ? "Baribir saqlash" : "Saqlash"}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One price rule or group for several products at once. */
export function BulkDialog({ items, groups, onDone, onClose }: { items: Product[]; groups: string[]; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const [what, setWhat] = useState<"price" | "group">("price");
  const [pr, setPr] = useState<{ type: PriceType; value: string }>({ type: "percent", value: "" });
  const [group, setGroup] = useState("");
  const noCost = pr.type === "fixed" ? 0 : items.filter((p) => p.costUZS <= 0).length;
  const save = useMutation({
    mutationFn: async () => {
      if (what === "price") {
        if (!(Number(pr.value) > 0)) throw new Error("Narx yoki ustamani kiriting");
        const { error } = await supabase.rpc("set_product_prices", { _items: items.map((p) => ({ product_id: p.id, type: pr.type, value: Number(pr.value) })) });
        if (error) throw error;
      } else {
        // Ids travel in the address of the request, so keep each one short.
        for (let i = 0; i < items.length; i += 100) {
          const { error } = await supabase.from("products").update({ group_name: group.trim() || null }).in("id", items.slice(i, i + 100).map((p) => p.id));
          if (error) throw error;
        }
      }
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(`${items.length} ta tovar yangilandi`); onDone(); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{items.length} ta tovarni o'zgartirish</DialogTitle><DialogDescription>Tanlangan hamma tovarga bir xil qo'yiladi.</DialogDescription></DialogHeader>
        <div className="flex gap-2">{([["price", "Narx"], ["group", "Guruh"]] as const).map(([k, l]) => <Button key={k} size="sm" variant={what === k ? "default" : "outline"} onClick={() => setWhat(k)}>{l}</Button>)}</div>
        {what === "group" ? <div><GroupInput value={group} groups={groups} onChange={setGroup} /></div> : <>
          <PriceFields type={pr.type} value={pr.value} onChange={(type, value) => setPr({ type, value })} />
          {Number(pr.value) > 0 && <div className="max-h-48 overflow-y-auto rounded-xl border text-sm">{items.slice(0, 50).map((p) => { const n = rulePrice(pr.type, Number(pr.value), p.costUZS); return <div key={p.id} className="flex justify-between gap-3 border-b px-3 py-2 last:border-b-0"><span className="truncate">{p.name}</span><span className="shrink-0 text-muted-foreground">{p.sale > 0 ? fmtUZS(p.sale) : "—"} → <b className="text-foreground">{n ? fmtUZS(n) : "xariddan keyin"}</b></span></div>; })}{items.length > 50 && <p className="p-2 text-center text-xs text-muted-foreground">va yana {items.length - 50} ta</p>}</div>}
          {noCost > 0 && <p className="text-xs text-amber-800">{noCost} ta tovarda tannarx yo'q: ularning narxi birinchi xariddan keyin hisoblanadi.</p>}
        </>}
        <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
