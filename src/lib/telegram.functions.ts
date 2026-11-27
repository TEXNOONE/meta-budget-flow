import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const notifyShiftClosed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ shiftId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { notifyShiftClosed: run } = await import("./telegram.server");
    try { await run(data.shiftId, context.userId); } catch (e) { console.error("telegram notify", e); }
    return { ok: true };
  });

async function assertOwner(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "super_admin" });
  if (!data) throw new Error("Ruxsat yo'q");
}

export const getTelegramSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { SECTIONS, getToken, tg } = await import("./telegram.server");
    const [{ data: st }, { data: ch }, { data: br }] = await Promise.all([
      supabaseAdmin.from("telegram_settings").select("bot_token").eq("id", 1).maybeSingle(),
      supabaseAdmin.from("telegram_channels").select("key,chat_id"),
      supabaseAdmin.from("branches").select("id,name,is_central").order("created_at"),
    ]);
    let bot: string | null = null;
    try { const r = await tg("getMe", {}, await getToken()); bot = r.ok ? `@${r.result?.username}` : null; } catch { bot = null; }
    return {
      bot, customToken: !!st?.bot_token,
      channels: Object.fromEntries((ch ?? []).map((c) => [c.key, c.chat_id])) as Record<string, string>,
      sections: SECTIONS,
      branches: (br ?? []).filter((b) => !b.is_central).map((b) => ({ key: `branch:${b.id}`, label: b.name })),
    };
  });

export const saveTelegramToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().trim().regex(/^\d+:[\w-]{30,}$/, "Token formati noto'g'ri") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { tg, secretFor, WEBHOOK_URL } = await import("./telegram.server");
    const me = await tg("getMe", {}, data.token);
    if (!me.ok) throw new Error("Token noto'g'ri: Telegram uni qabul qilmadi");
    const wh = await tg("setWebhook", { url: WEBHOOK_URL, secret_token: secretFor(data.token), allowed_updates: ["message"] }, data.token);
    if (!wh.ok) throw new Error(`Webhook o'rnatilmadi: ${wh.description}`);
    await supabaseAdmin.from("telegram_settings").upsert({ id: 1, bot_token: data.token, updated_at: new Date().toISOString() });
    return { bot: `@${me.result?.username}` };
  });

export const saveTelegramChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().max(60).regex(/^(branch:[0-9a-f-]{36}|[a-z_]+)$/), chatId: z.string().trim().max(64).regex(/^(-?\d+|@[\w]{4,})?$/, "Kanal ID -100… yoki @kanal ko'rinishida bo'lsin") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.chatId) await supabaseAdmin.from("telegram_channels").delete().eq("key", data.key);
    else await supabaseAdmin.from("telegram_channels").upsert({ key: data.key, chat_id: data.chatId, updated_at: new Date().toISOString() });
    return { ok: true };
  });

export const testTelegramChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { sendSectionNow } = await import("./telegram.server");
    await sendSectionNow(data.key);
    return { ok: true };
  });
