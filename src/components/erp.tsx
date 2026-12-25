import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { allRows, rowsOf } from "@/lib/all-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export { allRows, rowsOf };
export const useBranches = () => useQuery({ queryKey: ["branches"], queryFn: async () => rowsOf(await supabase.from("branches").select("*").order("is_central", { ascending: false }).order("name")) });
export const useProducts = () => useQuery({ queryKey: ["products"], queryFn: () => allRows((a, b) => supabase.from("products").select("*").order("name").order("id").range(a, b)) });
export const useRate = () => useQuery({ queryKey: ["rate"], queryFn: async () => Number((await supabase.rpc("current_rate")).data ?? 12800) });
export const useStock = (branchId: string) => useQuery({
  queryKey: ["stock", branchId], enabled: !!branchId,
  queryFn: () => allRows((a, b) => supabase.from("stock").select("qty, product_id, products(name, unit, sale_price_uzs, sku, barcode, brand, group_name, images)").eq("branch_id", branchId).order("product_id").range(a, b)),
});

export const errMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e);
  // Validation errors arrive as a JSON list of issues; show only the human message.
  try { const j = JSON.parse(m); if (Array.isArray(j) && j[0]?.message) return String(j[0].message); } catch { /* plain text */ }
  return m;
};

export function Panel({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      {(title || actions) && <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-lg font-bold">{title}</h2>{actions}</div>}
      {children}
    </div>
  );
}

/** Shown instead of an empty list when loading failed, so an error never looks like "no data". */
export function LoadError({ queries }: { queries: { isError: boolean; refetch: () => unknown }[] }) {
  const bad = queries.filter((q) => q.isError);
  if (!bad.length) return null;
  return <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm"><span>Ma'lumot to'liq yuklanmadi. Internetni tekshirib, qayta urinib ko'ring.</span><Button size="sm" variant="outline" onClick={() => bad.forEach((q) => void q.refetch())}>Qayta urinish</Button></div>;
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr>{head.map((h, i) => <th key={i} className="p-3">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="p-8 text-center text-muted-foreground">Hali ma'lumot yo'q.</p>}
    </div>
  );
}

export function Pick({ value, onChange, options, placeholder, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className}><SelectValue placeholder={placeholder ?? "Tanlang"} /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function BranchPick({ value, onChange, centralOnly, noCentral, className }: { value: string; onChange: (v: string) => void; centralOnly?: boolean; noCentral?: boolean; className?: string }) {
  const b = useBranches();
  const opts = (b.data ?? []).filter((x) => (centralOnly ? x.is_central : noCentral ? !x.is_central : true)).map((x) => ({ value: x.id, label: x.name }));
  return <Pick value={value} onChange={onChange} options={opts} placeholder="Filialni tanlang" className={className ?? "w-56"} />;
}

export const CURRENCIES = [{ value: "UZS", label: "So'm" }, { value: "USD", label: "$ Dollar" }];

export type Line = { product_id: string; qty: string; price: string };
export function LinesEditor({ lines, setLines, withPrice, priceLabel }: { lines: Line[]; setLines: (l: Line[]) => void; withPrice?: boolean; priceLabel?: string }) {
  const p = useProducts();
  const opts = (p.data ?? []).filter((x) => !x.archived || lines.some((l) => l.product_id === x.id)).map((x) => ({ value: x.id, label: x.name }));
  const upd = (i: number, k: keyof Line, v: string) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div key={i} className="flex gap-2">
          <Pick value={l.product_id} onChange={(v) => upd(i, "product_id", v)} options={opts} placeholder="Tovar" className="flex-1" />
          <Input className="w-24" type="number" min={0} placeholder="Soni" value={l.qty} onChange={(e) => upd(i, "qty", e.target.value)} />
          {withPrice && <Input className="w-28" type="number" min={0} placeholder={priceLabel ?? "Narx"} value={l.price} onChange={(e) => upd(i, "price", e.target.value)} />}
          <Button size="icon" variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => setLines([...lines, { product_id: "", qty: "", price: "" }])}><Plus /> Qator qo'shish</Button>
    </div>
  );
}
export const validLines = (lines: Line[]) => lines.filter((l) => l.product_id && Number(l.qty) > 0);

export function useOpenShift(branch: string) {
  return useQuery({ queryKey: ["shift", branch], enabled: !!branch, queryFn: async () => { const { data, error } = await supabase.from("cash_shifts").select("*").eq("branch_id", branch).eq("status", "open").maybeSingle(); if (error) throw error; return data; } });
}
