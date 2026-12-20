import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QtyControl({ qty, max, onChange, className = "" }: { qty: number; max: number; onChange: (q: number) => void; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-1 rounded-xl border bg-card p-1 ${className}`}>
      <Button type="button" size="icon" variant="ghost" className="size-8 rounded-lg" aria-label="Kamaytirish" onClick={() => onChange(qty - 1)}><Minus className="size-4" /></Button>
      <span className="min-w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
      <Button type="button" size="icon" variant="ghost" className="size-8 rounded-lg" aria-label="Ko'paytirish" disabled={qty >= max} onClick={() => onChange(qty + 1)}><Plus className="size-4" /></Button>
    </div>
  );
}
