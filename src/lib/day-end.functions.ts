import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { settlementSchema } from "./day-end";

export const getDayEnd = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: manager, error: roleError } = await context.supabase.rpc("is_mgr");
    if (roleError) throw new Error("Lavozimni tekshirib bo'lmadi");
    const [branches, shifts, closures] = await Promise.all([
      context.supabase.from("branches").select("id,name,is_central").order("name"),
      manager
        ? context.supabase.from("cash_shifts").select("*,branch_receipts!left(id)").eq("status", "closed").is("branch_receipts", null).order("closed_at").limit(500)
        : context.supabase.from("cash_shifts").select("*,branch_receipts!left(id)").eq("status", "closed").order("closed_at", { ascending: false }).limit(60),
      manager
        ? context.supabase.from("day_closures").select("*,branch_receipts(*)").order("closed_at", { ascending: false }).limit(60)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (branches.error || shifts.error || closures.error) throw new Error("Kun yakuni hisobotlari yuklanmadi");
    return { manager: Boolean(manager), branches: branches.data ?? [], shifts: shifts.data ?? [], closures: closures.data ?? [] };
  });

export const settleDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => settlementSchema.parse(data))
  .handler(async ({ context, data }) => {
    // The atomic RPC checks owner/SEO, locks shifts and rejects duplicate receipts.
    const { data: id, error } = await context.supabase.rpc("settle_branch_shifts", { _items: data.items, _date: data.date });
    if (error) throw new Error(error.message);
    return { id };
  });