import { useCallback, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Camera, Minus, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import type { Me } from "@/components/AppShell";
import { BarcodeCamera } from "@/components/BarcodeCamera";
import { DocPdf } from "@/components/DocPdf";
import { supabase } from "@/integrations/supabase/client";
import { notifyEvent } from "@/lib/telegram.functions";
import { allRows, errMsg, useBranches, useProducts, useRate } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { INV_LABEL, byCode, countRows, countSummary, type InvItem, type InvRow } from "@/lib/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const INV_CLS: Record<string, string> = { counting: "bg-amber-100 text-amber-900", review: "bg-sky-100 text-sky-900", posted: "bg-emerald-100 text-emerald-900", cancelled: "bg-muted text-muted-foreground" };
const signed = (n: number) => `${n > 0 ? "+" : ""}${fmtNum(n)}`;

function beep(ok: boolean) {
  try {
    const c = new AudioContext(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = ok ? 1200 : 300; g.gain.value = 0.08; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + (ok ? 0.08 : 0.3)); o.onended = () => void c.close();
    navigator.vibrate?.(ok ? 40 : [80, 60, 80]);
  } catch { /* sound is optional */ }
}

/** Number field that saves on Enter or when left. */
function CountInput({ value, onSave, label }: { value: number | null; onSave: (v: number | null) => void; label: string }) {
  const [t, setT] = useState<string | null>(null);
  const commit = () => {
    if (t === null) return;
    const v = t.trim() === "" ? null : Number(t);
    setT(null);
    if (v !== null && !(v >= 0)) { toast.error("Son manfiy bo'lmaydi"); return; }
    if (v !== value) onSave(v);
  };
  return <Input className="h-10 w-20 text-center text-base font-semibold" type="number" inputMode="decimal" min={0} aria-label={label} placeholder="—" value={t ?? (value === null ? "" : String(value))} onFocus={(e) => e.target.select()} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

export function InventoryCount({ id, me, onClose }: { id: string; me: Me; onClose: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const products = useProducts();
  const branches = useBranches();
  const rate = useRate().data ?? 0;
  const [saving, setSaving] = useState(0);
  const live = saving === 0 ? 15_000 : false; // several people may count the same place
  const doc = useQuery({ queryKey: ["inventory", id], refetchInterval: live, queryFn: async () => { const { data, error } = await supabase.from("inventories").select("*").eq("id", id).maybeSingle(); if (error) throw error; if (!data) throw new Error("Hujjat topilmadi"); return data; } });
  const itemsKey = useMemo(() => ["inventory-items", id], [id]);
  const items = useQuery({
    queryKey: itemsKey, refetchInterval: live,
    queryFn: async (): Promise<InvItem[]> => (await allRows((a, b) => supabase.from("inventory_items").select("product_id, system_qty, counted_qty, inventory_item_costs(cost_uzs)").eq("inventory_id", id).order("id").range(a, b))).map((x) => ({ product_id: x.product_id, system_qty: Number(x.system_qty), counted_qty: Number(x.counted_qty), cost: x.inventory_item_costs ? Number(x.inventory_item_costs.cost_uzs) : null })),
  });
  const branch = doc.data?.branch_id ?? "";
  const stock = useQuery({ queryKey: ["stock", branch, "count"], enabled: !!branch, refetchInterval: live, queryFn: () => allRows((a, b) => supabase.from("stock").select("product_id, qty").eq("branch_id", branch).order("product_id").range(a, b)) });
  const costs = useQuery({ queryKey: ["costs"], enabled: me.isMgr, queryFn: () => allRows((a, b) => supabase.from("product_costs").select("*").order("product_id").range(a, b)) });

  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"rest" | "done" | "diff" | "all">("all");
  const [cam, setCam] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [finish, setFinish] = useState(false);
  const [zero, setZero] = useState<boolean | null>(null);

  const status = doc.data?.status ?? "";
  const open = status === "counting" || status === "review";
  const canCount = status === "counting" || (status === "review" && me.isMgr);
  const hidden = !!doc.data?.blind && !me.isMgr; // the counter must not see what the system expects
  const stockMap = useMemo(() => new Map((stock.data ?? []).map((s) => [s.product_id, Number(s.qty)])), [stock.data]);
  const costMap = useMemo(() => new Map((costs.data ?? []).map((c) => [c.product_id, Number(c.cost_usd) * rate])), [costs.data, rate]);
  const rows = useMemo(() => countRows(products.data ?? [], stockMap, items.data ?? [], { group: doc.data?.group_name ?? null, open, cost: costMap }), [products.data, stockMap, items.data, doc.data?.group_name, open, costMap]);
  const sum = countSummary(rows), plan = countSummary(rows, zero === true);

  // Saves go out one after another, so quick scans of one product cannot overtake each other.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const count = useCallback((product: string, qty: number | null, add: boolean) => {
    qc.setQueryData<InvItem[]>(itemsKey, (old = []) => {
      const cur = old.find((i) => i.product_id === product), rest = old.filter((i) => i.product_id !== product);
      return qty === null ? rest : [...rest, { product_id: product, system_qty: stockMap.get(product) ?? 0, counted_qty: (add ? (cur?.counted_qty ?? 0) : 0) + qty, cost: cur?.cost ?? null }];
    });
    setSaving((n) => n + 1);
    void qc.cancelQueries({ queryKey: itemsKey });
    chain.current = chain.current.then(async () => {
      try { const { error } = await supabase.rpc("count_inventory", { _id: id, _product: product, _qty: qty, _add: add }); if (error) throw error; }
      catch (e) { beep(false); toast.error(`Saqlanmadi: ${errMsg(e)}`); }
      finally { setSaving((n) => { if (n === 1) { void qc.invalidateQueries({ queryKey: itemsKey }); void qc.invalidateQueries({ queryKey: ["stock", branch, "count"] }); } return n - 1; }); }
    });
  }, [qc, itemsKey, stockMap, id, branch]);

  const active = useMemo(() => (products.data ?? []).filter((p) => !p.archived), [products.data]);
  const scan = useCallback((code: string) => {
    const p = byCode(active, code);
    if (!p) { beep(false); toast.error(`Bu kod bilan tovar yo'q: ${code}`); return false; }
    beep(true); setLast(p.id); count(p.id, 1, true); return true;
  }, [active, count]);

  const done = () => { void qc.invalidateQueries(); };
  const submit = useMutation({ mutationFn: async (back: boolean) => { const { error } = await supabase.rpc("submit_inventory", { _id: id, _back: back }); if (error) throw error; return back; }, onSuccess: (back) => { done(); setCam(false); toast.success(back ? "Sanoqqa qaytarildi" : "Rahbarga tekshirishga yuborildi"); }, onError: (e) => toast.error(errMsg(e)) });
  const post = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc("finish_inventory", { _id: id, _zero_rest: zero === true }); if (error) throw error; notify({ data: { kind: "inventory", id } }).catch(() => {}); }, onSuccess: () => { done(); setFinish(false); setCam(false); toast.success("Tasdiqlandi, ombor qoldig'i to'g'rilandi"); }, onError: (e) => toast.error(errMsg(e)) });
  const cancel = useMutation({ mutationFn: async () => { const { error } = await supabase.rpc("cancel_inventory", { _id: id }); if (error) throw error; }, onSuccess: () => { done(); toast.success("Bekor qilindi"); onClose(); }, onError: (e) => toast.error(errMsg(e)) });

  const back = <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={onClose}><ArrowLeft /> Ro'yxatga</Button>;
  const failed = [doc, items, products, stock, ...(me.isMgr ? [costs] : [])].filter((x) => x.isError);
  if (failed.length) return <>{back}<div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Inventarizatsiya yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(failed[0]?.error)}</p><Button variant="outline" size="sm" onClick={() => failed.forEach((x) => void x.refetch())}>Qayta urinish</Button></div></>;
  if (!doc.data || !items.data || !products.data || !stock.data) return <>{back}<p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p></>;

  const d = doc.data, s = q.trim().toLowerCase();
  const match = (r: { name: string; brand: string | null; sku: string | null; barcode: string | null }) => [r.name, r.brand, r.sku, r.barcode].some((v) => v?.toLowerCase().includes(s));
  const shown = rows.filter((r) => (s ? match(r) : tab === "rest" ? r.counted === null : tab === "done" ? r.counted !== null : tab === "diff" ? r.diff !== 0 : true));
  // Goods found on the shelf that the system does not expect here.
  const inRows = new Set(rows.map((r) => r.id));
  const extra: InvRow[] = s && canCount ? active.filter((p) => !inRows.has(p.id) && match(p)).slice(0, 20).map((p) => ({ ...p, system: stockMap.get(p.id) ?? 0, counted: null, diff: 0, cost: costMap.get(p.id) ?? 0 })) : [];
  const lastRow = rows.find((r) => r.id === last);
  const stepper = (r: InvRow) => (
    <div className="flex items-center gap-1">
      <Button size="icon" variant="outline" className="size-10" aria-label={`${r.name}: bittaga kamaytirish`} disabled={!r.counted} onClick={() => count(r.id, Math.max(0, (r.counted ?? 0) - 1), false)}><Minus /></Button>
      <CountInput label={`${r.name}: sanaldi`} value={r.counted} onSave={(v) => { setLast(r.id); count(r.id, v, false); }} />
      <Button size="icon" variant="outline" className="size-10" aria-label={`${r.name}: bittaga oshirish`} onClick={() => { setLast(r.id); count(r.id, 1, true); }}><Plus /></Button>
    </div>
  );
  return (
    <>
      {back}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">№{d.number} · {(branches.data ?? []).find((b) => b.id === branch)?.name ?? ""} <span className={`ml-1 rounded-full px-2 py-0.5 align-middle text-xs font-semibold ${INV_CLS[status] ?? ""}`}>{INV_LABEL[status] ?? status}</span></p>
          <p className="text-sm text-muted-foreground">{d.date}{d.group_name ? ` · guruh: ${d.group_name}` : " · hamma tovar"}{d.note ? ` · ${d.note}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCount && <span className="text-xs text-muted-foreground" aria-live="polite">{saving ? "Saqlanmoqda…" : "Hammasi saqlangan"}</span>}
          {!hidden && <DocPdf kind="inventory" id={id} />}
          {(open ? me.isMgr || (d.created_by === me.id && status === "counting") : status === "posted" && me.isOwner) && <Button size="sm" variant="ghost" className="text-destructive" disabled={cancel.isPending} onClick={() => confirm(open ? "Sanoq bekor qilinsinmi? Kiritilgan sonlar qo'llanmaydi." : "Tasdiqlangan inventarizatsiya bekor qilinsinmi? Ombor qoldig'i avvalgi farqqa qaytadi.") && cancel.mutate()}>Bekor qilish</Button>}
          {status === "review" && me.isMgr && <Button size="sm" variant="outline" disabled={submit.isPending} onClick={() => submit.mutate(true)}>Qayta sanashga qaytarish</Button>}
          {status === "counting" && !me.isMgr && <Button variant="hero" disabled={saving > 0 || submit.isPending || !sum.counted} onClick={() => confirm(sum.rest ? `${sum.rest} ta tovar sanalmagan. Baribir yuborilsinmi?` : "Sanoq tugadimi? Yuborilgach, o'zgartirib bo'lmaydi.") && submit.mutate(false)}>Tekshirishga yuborish</Button>}
          {open && me.isMgr && <Button variant="hero" disabled={saving > 0 || !sum.counted} onClick={() => { setZero(null); setFinish(true); }}>Yakunlash</Button>}
        </div>
      </div>
      {status === "review" && !me.isMgr && <p className="mb-4 rounded-xl bg-sky-100 p-3 text-sm text-sky-900">Sanoq rahbarga yuborilgan. U tasdiqlagach, ombor qoldig'i o'zgaradi.</p>}

      <div className="mb-4 rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
          <p>Sanaldi: <b className="text-base">{sum.counted} / {sum.total}</b></p>
          {!hidden && <><p>Kamomad: <b className={sum.short ? "text-destructive" : ""}>{sum.short} ta{me.isMgr && sum.shortSum > 0 && ` · ${fmtUZS(sum.shortSum)}`}</b></p><p>Ortiqcha: <b className={sum.over ? "text-emerald-700" : ""}>{sum.over} ta{me.isMgr && sum.overSum > 0 && ` · ${fmtUZS(sum.overSum)}`}</b></p></>}
        </div>
        {open && <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${sum.total ? (sum.counted / sum.total) * 100 : 0}%` }} /></div>}
      </div>

      {canCount && cam && <div className="mb-3"><BarcodeCamera onCode={scan} /></div>}
      {canCount && lastRow && <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-primary/40 bg-card p-3"><div><p className="text-xs text-muted-foreground">Oxirgi sanalgan</p><p className="font-semibold">{lastRow.name}</p></div>{stepper(lastRow)}</div>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-11 pl-9 pr-9 text-base" aria-label="Skaner yoki qidiruv" placeholder={canCount ? "Skanerlang yoki nomini yozing" : "Qidirish"} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
            if (e.key !== "Enter" || !s || !canCount) return;
            e.preventDefault();
            // A scanner types the code and presses Enter; a typed name is left as a search.
            if (byCode(active, q) || /^\d{6,14}$/.test(s)) { scan(q); setQ(""); }
          }} />
          {q && <button type="button" aria-label="Tozalash" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setQ("")}><X className="size-4" /></button>}
        </div>
        {canCount && <Button variant={cam ? "default" : "outline"} className="h-11" onClick={() => setCam(!cam)}><Camera /> {cam ? "Kamerani yopish" : "Kamera"}</Button>}
      </div>
      {!s && <div className="mb-3 flex flex-wrap gap-2">{([["all", "Hammasi", sum.total], ...(open ? [["rest", "Sanalmagan", sum.rest], ["done", "Sanalgan", sum.counted]] as const : []), ...(hidden ? [] : [["diff", "Farqi bor", sum.short + sum.over]] as const)] as const).map(([k, l, n]) => <Button key={k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{l} ({n})</Button>)}</div>}

      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {[...shown.slice(0, 300), ...extra].map((r) => (
          <div key={r.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 p-3 ${r.counted === null ? "" : r.diff && !hidden ? "bg-red-50/60" : "bg-emerald-50/50"}`}>
            <div className="min-w-40 flex-1"><p className="font-semibold">{r.name}</p><p className="text-xs text-muted-foreground">{[r.brand, r.sku, r.barcode].filter(Boolean).join(" · ")}{!inRows.has(r.id) && <span className="text-amber-800"> · bu joyda qoldig'i yo'q</span>}</p></div>
            {!hidden && <div className="w-24 text-sm"><p className="text-xs text-muted-foreground">Tizimda</p><p>{fmtNum(r.system)} {r.unit}</p></div>}
            {canCount ? stepper(r) : <div className="w-24 text-sm"><p className="text-xs text-muted-foreground">Sanaldi</p><p className="font-semibold">{r.counted === null ? "—" : fmtNum(r.counted)}</p></div>}
            {!hidden && <div className="w-28 text-right text-sm">{r.counted !== null && (r.diff === 0 ? <p className="font-semibold text-emerald-700">to'g'ri</p> : <><p className={`font-semibold ${r.diff < 0 ? "text-destructive" : "text-emerald-700"}`}>{signed(r.diff)} {r.unit}</p>{me.isMgr && r.cost > 0 && <p className="text-xs text-muted-foreground">{fmtUZS(r.diff * r.cost)}</p>}</>)}</div>}
          </div>
        ))}
        {shown.length + extra.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{s ? "Bunday tovar topilmadi" : tab === "rest" ? "Hammasi sanaldi" : tab === "diff" ? "Farq yo'q" : "Bu joyda tovar yo'q. Topilgan tovarni skanerlang yoki nomini yozing."}</p>}
        {shown.length > 300 && <p className="p-3 text-center text-xs text-muted-foreground">Yana {shown.length - 300} ta tovar bor, qidiruvdan foydalaning.</p>}
      </div>

      {finish && (
        <Dialog open onOpenChange={(o) => !o && setFinish(false)}>
          <DialogContent className="max-h-[92vh] grid-cols-1 overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>Inventarizatsiyani yakunlash</DialogTitle><DialogDescription>Tasdiqlangach, ombor qoldig'i topilgan farqqa to'g'rilanadi.</DialogDescription></DialogHeader>
            {sum.rest > 0 && <div className="space-y-2 rounded-xl border p-3 text-sm"><p className="font-semibold">{sum.rest} ta tovar sanalmagan. Ular bilan nima qilamiz?</p>
              {([[false, "Tegilmasin", "qoldig'i qanday bo'lsa, shunday qoladi"], [true, "Yo'q deb hisoblansin", "qoldig'i 0 bo'ladi"]] as const).map(([v, l, h]) => <label key={l} className="flex cursor-pointer items-start gap-2"><input type="radio" name="rest" className="mt-1" checked={zero === v} onChange={() => setZero(v)} /><span><b>{l}</b> <span className="text-muted-foreground">({h})</span></span></label>)}</div>}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-red-50 p-3"><p className="text-xs text-muted-foreground">Kamomad</p><p className="text-lg font-bold text-destructive">{plan.short} ta</p><p>{fmtUZS(plan.shortSum)}</p></div>
              <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xs text-muted-foreground">Ortiqcha</p><p className="text-lg font-bold text-emerald-700">{plan.over} ta</p><p>{fmtUZS(plan.overSum)}</p></div>
            </div>
            <p className="text-xs text-muted-foreground">Summalar tannarx bo'yicha.</p>
            {plan.short + plan.over > 0 && <div className="max-h-56 overflow-y-auto rounded-xl border text-sm">{rows.map((r) => ({ ...r, d: r.counted === null ? (zero === true ? -r.system : 0) : r.diff })).filter((r) => r.d).sort((a, b) => a.d * a.cost - b.d * b.cost).map((r) => <div key={r.id} className="flex justify-between gap-3 border-b px-3 py-2 last:border-b-0"><span className="truncate">{r.name}</span><b className={`shrink-0 ${r.d < 0 ? "text-destructive" : "text-emerald-700"}`}>{signed(r.d)} {r.unit}</b></div>)}</div>}
            <DialogFooter><Button variant="hero" disabled={post.isPending || (sum.rest > 0 && zero === null)} onClick={() => post.mutate()}>Tasdiqlash</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
