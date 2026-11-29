import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const depositQuery = queryOptions({
  queryKey: ["deposit"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("deposit_balance");
    if (error) throw error;
    return data?.[0] ?? { uzs: 0, usd: 0, cash_uzs: 0, card_uzs: 0 };
  },
});