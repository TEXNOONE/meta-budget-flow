import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Customer = { user_id: string; name: string; phone: string };

/** The signed-in online-shop customer, or null (not signed in, or signed in as staff). */
export function useCustomer() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["shop-customer"],
    queryFn: async (): Promise<Customer | null> => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return null;
      const { data } = await (supabase as any).from("customers").select("user_id,name,phone").eq("user_id", s.session.user.id).maybeSingle();
      return (data as Customer | null) ?? null;
    },
    staleTime: 60_000,
  });
  return { customer: q.data ?? null, loading: q.isLoading, refresh: () => qc.invalidateQueries({ queryKey: ["shop-customer"] }) };
}
