import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const notifyShiftClosed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ shiftId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await context.supabase.rpc("is_staff")).data) return { ok: false };
    const { notifyShiftClosed: run } = await import("./telegram.server");
    try { await run(data.shiftId, context.userId); } catch (e) { console.error("telegram notify", e); }
    return { ok: true };
  });

export const notifyEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ kind: z.enum(["sale", "purchase", "cash_doc", "transfer", "inventory"]), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await context.supabase.rpc("is_staff")).data) return { ok: false };
    const { sendEventPdf } = await import("./telegram-events.server");
    try { await sendEventPdf(data.kind, data.id, context.userId); } catch (e) { console.error("telegram event", e); }
    return { ok: true };
  });

export const getDocPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ kind: z.enum(["sale", "purchase", "cash_doc", "transfer", "inventory", "shift"]), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: mgr } = await context.supabase.rpc("is_mgr");
    const { data: staff } = await context.supabase.rpc("is_staff");
    if (!staff) throw new Error("Ruxsat yo'q");
    if (data.kind === "purchase" && !mgr) throw new Error("Ruxsat yo'q");
    const { buildEvent, buildPdf, timeStr } = await import("./telegram-events.server");
    const e = await buildEvent(data.kind, data.id);
    if (!e) throw new Error("Hujjat topilmadi");
    // A count is confirmed by a manager, so its counter is let in by row access instead of authorship.
    const own = data.kind === "inventory" ? !!(await context.supabase.from("inventories").select("id, blind").eq("id", data.id).eq("blind", false).maybeSingle()).data : !e.createdBy || e.createdBy === context.userId;
    if (!mgr && !own) throw new Error("Ruxsat yo'q");
    const bytes = await buildPdf(e.title, timeStr(e.createdAt), e.lines);
    return { base64: Buffer.from(bytes).toString("base64"), filename: `${e.title.replace(/[^A-Za-z0-9]+/g, "_")}_${e.createdAt.slice(0, 10)}.pdf` };
  });

/** Reconciliation statement (akt sverka) for one supplier and period. */
export const getSupplierPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), from: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/), to: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: mgr } = await context.supabase.rpc("is_mgr");
    if (!mgr) throw new Error("Ruxsat yo'q");
    const [names, st] = await Promise.all([context.supabase.rpc("supplier_names"), context.supabase.rpc("supplier_statement", { _supplier: data.id })]);
    if (names.error || st.error) throw new Error("Ma'lumot yuklanmadi");
    const name = names.data.find((x) => x.id === data.id)?.name;
    if (!name) throw new Error("Ta'minotchi topilmadi");
    const { statement, opName, balanceText } = await import("./supplier");
    const { fmtMoney } = await import("./brand");
    const { buildPdf } = await import("./telegram-events.server");
    // The PDF font has no narrow/no-break spaces.
    const m = (n: number, c: string) => fmtMoney(n, c).replace(/\s/g, " ");
    const parts = statement(st.data, data.from, data.to);
    const lines = parts.flatMap((s) => [
      { h: s.currency === "USD" ? "Dollar hisobi" : "So'm hisobi" },
      `Davr boshiga: ${balanceText(s.opening, s.currency).replace(/\s/g, " ")}`,
      ...s.rows.map((x) => `${x.date}   ${opName(x)}:   ${x.delta > 0 ? "+" : "-"}${m(Math.abs(x.delta), s.currency)}   (qoldiq ${m(x.balance, s.currency)})`),
      `Qarz oshdi: ${m(s.plus, s.currency)}   Qarz kamaydi: ${m(s.minus, s.currency)}`,
      { b: `Davr oxiriga: ${balanceText(s.closing, s.currency).replace(/\s/g, " ")}` },
    ]);
    const bytes = await buildPdf("Solishtirma dalolatnoma", `${name}   ${data.from || "boshidan"} - ${data.to || "bugungacha"}`, [...(lines.length ? lines : ["Bu davrda hisob-kitob yo'q."]), { h: "Imzolar" }, "MTG: ____________________", " ", `${name}: ____________________`]);
    return { base64: Buffer.from(bytes).toString("base64"), filename: `Akt_sverka_${name.replace(/[^A-Za-z0-9]+/g, "_")}.pdf` };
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
    const { REPORTS, getToken, tg } = await import("./telegram.server");
    const [{ data: st }, { data: ch }, { data: br }, { data: secs }] = await Promise.all([
      supabaseAdmin.from("telegram_settings").select("bot_token").eq("id", 1).maybeSingle(),
      supabaseAdmin.from("telegram_targets").select("id,key,chat_id").order("created_at"),
      supabaseAdmin.from("branches").select("id,name,is_central").order("created_at"),
      supabaseAdmin.from("telegram_sections").select("key,label,report").order("sort").order("created_at"),
    ]);
    let bot: string | null = null;
    try { const r = await tg("getMe", {}, await getToken()); bot = r.ok ? `@${r.result?.username}` : null; } catch { bot = null; }
    return {
      bot, customToken: !!st?.bot_token,
      channels: (ch ?? []).reduce<Record<string, { id: string; chat_id: string }[]>>((a, c) => { (a[c.key] ??= []).push({ id: c.id, chat_id: c.chat_id }); return a; }, {}),
      sections: secs ?? [], reports: REPORTS,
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

export const addTelegramChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().max(60).regex(/^(branch:[0-9a-f-]{36}|[a-z0-9_]+)$/, "Bo'lim topilmadi"), chatId: z.string().trim().max(64).regex(/^(-?\d+(_\d+)?|@\w{4,})$/, "Kanal ID -100…, -100…_mavzu yoki @kanal ko'rinishida bo'lsin") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("telegram_targets").insert({ key: data.key, chat_id: data.chatId });
    if (error) throw new Error(error.code === "23505" ? "Bu kanal allaqachon qo'shilgan" : "Saqlab bo'lmadi");
    return { ok: true };
  });

export const deleteTelegramChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("telegram_targets").delete().eq("id", data.id);
    return { ok: true };
  });

export const testTelegramChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { sendSectionNow } = await import("./telegram.server");
    await sendSectionNow(data.id);
    return { ok: true };
  });

const sectionInput = z.object({ label: z.string().trim().min(1, "Nomini kiriting").max(80), report: z.string().max(30).nullable() });

export const saveTelegramSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => sectionInput.extend({ key: z.string().max(60).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { REPORTS } = await import("./telegram.server");
    if (data.report && !REPORTS.some((r) => r.value === data.report)) throw new Error("Noma'lum hisobot turi");
    const { error } = data.key
      ? await supabaseAdmin.from("telegram_sections").update({ label: data.label, report: data.report }).eq("key", data.key)
      : await supabaseAdmin.from("telegram_sections").insert({ label: data.label, report: data.report, sort: 100 });
    if (error) throw new Error("Saqlab bo'lmadi");
    return { ok: true };
  });

export const deleteTelegramSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("telegram_targets").delete().eq("key", data.key);
    await supabaseAdmin.from("telegram_sections").delete().eq("key", data.key);
    return { ok: true };
  });
