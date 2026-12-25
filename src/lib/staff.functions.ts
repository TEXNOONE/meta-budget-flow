import { ROLE_LABELS } from "@/lib/erp";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizePhone } from "./phone";
import { attempts } from "./attempts";

const NEEDS_BRANCH = ["cashier", "branch_manager"];
const branchFor = (role: string, branchId: string | null) => {
  if (NEEDS_BRANCH.includes(role) && !branchId) throw new Error("Kassir va filial menejeri uchun filialni tanlang");
  return role === "seo" ? null : branchId;
};
const guard = attempts();
const LOCKED = { ok: false as const, error: "Juda ko'p urinish bo'ldi. 15 daqiqadan keyin qayta urinib ko'ring" };

const ROLES = ["seo", "warehouse", "cashier", "branch_manager", "accountant"] as const;

async function assertOwner(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "super_admin" });
  if (!data) throw new Error("Ruxsat yo'q");
}

export const listStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", context.userId);
    const [{ data: p }, { data: s }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,email,full_name,phone,activated,created_at,last_seen_at").order("created_at"),
      supabaseAdmin.from("staff").select("user_id,role,branch_id"),
    ]);
    const { data: owners } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "super_admin");
    const ownerIds = new Set((owners ?? []).map((o) => o.user_id));
    // Online-shop customers have auth accounts too, but they are not staff.
    const { data: cust } = await (supabaseAdmin as any).from("customers").select("user_id");
    const customerIds = new Set(((cust ?? []) as { user_id: string }[]).map((c) => c.user_id));
    return (p ?? []).filter((x) => !customerIds.has(x.id)).map((x) => {
      const st = (s ?? []).find((y) => y.user_id === x.id);
      return { ...x, isOwner: ownerIds.has(x.id), role: st?.role ?? null, branch_id: st?.branch_id ?? null };
    });
  });

export const createStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(255), phone: z.string().max(30),
    role: z.enum(ROLES), branchId: z.string().uuid().nullable(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const branchId = branchFor(data.role, data.branchId);
    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("Telefon raqami noto'g'ri");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: dup } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (dup) throw new Error("Bu telefon raqami boshqa xodimda bor");
    const pw = crypto.randomUUID() + crypto.randomUUID();
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email.toLowerCase(), password: pw, email_confirm: true, user_metadata: { full_name: data.name } });
    if (error || !u.user) throw new Error(error?.message.includes("already") ? "Bu email allaqachon ro'yxatda" : "Xodimni yaratib bo'lmadi");
    const uid = u.user.id;
    const steps = [
      () => supabaseAdmin.from("profiles").update({ phone, full_name: data.name, activated: false }).eq("id", uid),
      () => supabaseAdmin.from("staff").insert({ user_id: uid, role: data.role, branch_id: branchId }),
      () => supabaseAdmin.from("employees").insert({ user_id: uid, name: data.name, position: ROLE_LABELS[data.role], branch_id: branchId }),
    ];
    for (const step of steps) {
      const { error: e } = await step();
      if (!e) continue;
      // Leave no half-made account behind, otherwise the same email could never be added again.
      console.error("createStaff", e);
      await supabaseAdmin.from("staff").delete().eq("user_id", uid);
      await supabaseAdmin.auth.admin.deleteUser(uid);
      throw new Error("Xodimni saqlab bo'lmadi. Qayta urinib ko'ring");
    }
    return { ok: true };
  });

export const updateStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), phone: z.string().max(30), role: z.enum(ROLES), branchId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("Telefon raqami noto'g'ri");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isOwnerRow } = await supabaseAdmin.from("user_roles").select("user_id").eq("user_id", data.userId).eq("role", "super_admin").maybeSingle();
    if (isOwnerRow) throw new Error("Tashkilot egasini o'zgartirib yoki o'chirib bo'lmaydi");
    const { data: dup } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).neq("id", data.userId).maybeSingle();
    if (dup) throw new Error("Bu telefon raqami boshqa xodimda bor");
    const branchId = branchFor(data.role, data.branchId);
    const { error: pe } = await supabaseAdmin.from("profiles").update({ phone }).eq("id", data.userId);
    if (pe) throw new Error("Telefon raqamini saqlab bo'lmadi");
    const { error } = await supabaseAdmin.from("staff").upsert({ user_id: data.userId, role: data.role, branch_id: branchId });
    if (error) throw new Error("Saqlab bo'lmadi");
    const emp = { position: ROLE_LABELS[data.role], branch_id: branchId };
    const { data: ex } = await supabaseAdmin.from("employees").select("id").eq("user_id", data.userId).maybeSingle();
    if (ex) await supabaseAdmin.from("employees").update(emp).eq("id", ex.id);
    else {
      const { data: p } = await supabaseAdmin.from("profiles").select("full_name,email").eq("id", data.userId).maybeSingle();
      await supabaseAdmin.from("employees").insert({ ...emp, user_id: data.userId, name: p?.full_name || p?.email || "Xodim" });
    }
    return { ok: true };
  });

export const deleteStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    if (data.userId === context.userId) throw new Error("O'zingizni o'chira olmaysiz");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isOwnerRow } = await supabaseAdmin.from("user_roles").select("user_id").eq("user_id", data.userId).eq("role", "super_admin").maybeSingle();
    if (isOwnerRow) throw new Error("Tashkilot egasini o'zgartirib yoki o'chirib bo'lmaydi");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error("O'chirib bo'lmadi");
    await supabaseAdmin.from("staff").delete().eq("user_id", data.userId);
    await supabaseAdmin.from("employees").update({ archived: true }).eq("user_id", data.userId); // salary history stays
    return { ok: true };
  });

/** First login: staff added by the owner proves email + phone, then sets their own password once. */
export const activateAccount = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(255), phone: z.string().max(30), password: z.string().min(6).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const phone = normalizePhone(data.phone);
    const fail = { ok: false as const, error: "Bu email va telefon raqami ro'yxatda topilmadi yoki parol allaqachon o'rnatilgan" };
    if (!phone) return fail;
    if (guard.locked(phone)) return LOCKED;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("id,activated").ilike("email", data.email.replace(/[\\%_]/g, "\\$&")).eq("phone", phone).maybeSingle();
    if (!p || p.activated) { guard.fail(phone); return fail; }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(p.id, { password: data.password });
    if (error) return { ok: false as const, error: "Parolni o'rnatib bo'lmadi" };
    await supabaseAdmin.from("profiles").update({ activated: true }).eq("id", p.id);
    return { ok: true as const };
  });

/** Sign in with phone + password: resolves the email server-side so emails never reach the browser. */
export const signInWithPhone = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ phone: z.string().max(30), password: z.string().min(1).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const fail = { ok: false as const, error: "Telefon yoki parol noto'g'ri" };
    const phone = normalizePhone(data.phone);
    if (!phone) return fail;
    if (guard.locked(phone)) return LOCKED;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("email").eq("phone", phone).maybeSingle();
    if (!p?.email) return fail;
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: s, error } = await anon.auth.signInWithPassword({ email: p.email, password: data.password });
    if (error || !s.session) { guard.fail(phone); return fail; }
    guard.ok(phone);
    return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
  });

/** Owner-only: change just the phone number of any account, the owner's own included. */
export const updatePhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), phone: z.string().max(30) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("Telefon raqami noto'g'ri");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: dup } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).neq("id", data.userId).maybeSingle();
    if (dup) throw new Error("Bu telefon raqami boshqa xodimda bor");
    const { error } = await supabaseAdmin.from("profiles").update({ phone }).eq("id", data.userId);
    if (error) throw new Error("Saqlab bo'lmadi");
    return { ok: true };
  });
