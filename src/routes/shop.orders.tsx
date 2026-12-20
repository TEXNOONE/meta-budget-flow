import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, PackageOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fmtUZS } from "@/lib/brand";
import { orderCode } from "@/lib/shop-format";
import { useCustomer } from "@/components/shop/useCustomer";

export const Route = createFileRoute("/shop/orders")({ component: Orders });

type Order = {
  id: string; number: number; status: "new" | "confirmed" | "delivered" | "cancelled"; delivery: "delivery" | "pickup"; region: string | null; district: string | null; address: string | null; phone2: string | null; note: string | null; total_uzs: number; created_at: string;
  web_order_items: { qty: number; price_uzs: number; products: { name: string } | null }[];
};
const STATUS = {
  new: { label: "Qabul qilindi", cls: "bg-warning/25 text-foreground" },
  confirmed: { label: "Tasdiqlandi", cls: "bg-primary-soft text-primary" },
  delivered: { label: "Topshirildi", cls: "bg-success-soft text-success" },
  cancelled: { label: "Bekor qilindi", cls: "bg-muted text-muted-foreground" },
} as const;
const when = (iso: string) => new Date(iso).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });

function Orders() {
  const { customer, loading } = useCustomer();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !customer) navigate({ to: "/shop/login", search: { mode: "signin", next: "/shop/orders" }, replace: true }); }, [loading, customer, navigate]);
  const q = useQuery({
    queryKey: ["shop-orders", customer?.user_id],
    enabled: !!customer,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("web_orders")
        .select("id,number,status,delivery,region,district,address,phone2,note,total_uzs,created_at,web_order_items(qty,price_uzs,products(name))").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as Order[];
    },
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).rpc("cancel_web_order", { _id: id }); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-orders"] }); toast.success("Buyurtma bekor qilindi"); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (loading || !customer || q.isLoading) return <div className="grid place-items-center py-24"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display text-3xl font-bold">Buyurtmalarim</h1>
      {!q.data?.length ? (
        <div className="py-16 text-center"><PackageOpen className="mx-auto mb-3 size-12 text-muted-foreground" /><p className="text-muted-foreground">Hali buyurtma yo'q.</p><Button asChild variant="hero" className="mt-4"><Link to="/shop">Tovarlarga o'tish</Link></Button></div>
      ) : q.data.map((o) => (
        <article key={o.id} className="rounded-2xl border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-semibold">Buyurtma {orderCode(o.number)}</h2><p className="text-xs text-muted-foreground">{when(o.created_at)}</p></div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span>
          </div>
          <ul className="mt-3 divide-y text-sm">
            {o.web_order_items.map((i, k) => <li key={k} className="flex justify-between gap-3 py-1.5"><span>{i.products?.name ?? "Tovar"} × {Number(i.qty)}</span><span className="shrink-0">{fmtUZS(Number(i.qty) * Number(i.price_uzs))}</span></li>)}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">{o.delivery === "delivery" ? `Yetkazish: ${[o.region, o.district, o.address].filter(Boolean).join(", ")}` : "Do'kondan olib ketish"}</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="font-display text-xl font-bold">{fmtUZS(Number(o.total_uzs))}</p>
            {o.status === "new" && <Button variant="outline" size="sm" disabled={cancel.isPending} onClick={() => { if (confirm("Buyurtmani bekor qilasizmi?")) cancel.mutate(o.id); }}>Bekor qilish</Button>}
          </div>
        </article>
      ))}
    </div>
  );
}
