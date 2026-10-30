import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "super_admin" });
  if (!data) throw new Error("Ruxsat yo'q");
}

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: profiles }, { data: roles }, { data: leads }, { data: clients }, { data: metas }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("id,email,full_name,created_at").order("created_at", { ascending: false }),
        supabaseAdmin.from("user_roles").select("user_id,role"),
        supabaseAdmin.from("leads").select("user_id"),
        supabaseAdmin.from("clients").select("user_id"),
        supabaseAdmin.from("meta_connections").select("user_id"),
      ]);
    const count = (arr: any[] | null, id: string) => (arr ?? []).filter((x) => x.user_id === id).length;
    return (profiles ?? []).map((p) => ({
      ...p,
      isAdmin: (roles ?? []).some((r) => r.user_id === p.id && r.role === "super_admin"),
      leads: count(leads, p.id),
      clients: count(clients, p.id),
      metaConnected: (metas ?? []).some((m) => m.user_id === p.id),
    }));
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("O'zingizni o'chira olmaysiz");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("leads").delete().eq("user_id", data.userId);
    await supabaseAdmin.from("clients").delete().eq("user_id", data.userId);
    await supabaseAdmin.from("meta_connections").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
