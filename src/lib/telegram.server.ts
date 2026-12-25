import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizePhone } from "./phone";
import { allRows } from "./all-rows";
import { ROLE_LABELS, countResult, NON_EXPENSE, TRANSFER, cashBalance, monthRange, netProfit, payroll, payrollBalance, toUZS, type Role } from "./erp";

const APP_URL = (process.env["APP_URL"] ?? "").replace(/\/+$/, "");
export const WEBHOOK_URL = `${APP_URL}/api/public/telegram/webhook`;
/** Token saved by the owner in Telegram settings wins; otherwise the project secret. */
export async function getToken() {
  const { data } = await supabaseAdmin.from("telegram_settings").select("bot_token").eq("id", 1).maybeSingle();
  const t = data?.bot_token || process.env["TELEGRAM_BOT_TOKEN"];
  if (!t) throw new Error("Telegram token kiritilmagan");
  return t;
}
export const secretFor = (t: string) => createHash("sha256").update(`telegram-webhook:${t}`).digest("base64url");
export async function checkSecret(actual: string) {
  const a = Buffer.from(actual), b = Buffer.from(secretFor(await getToken()));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const plainText = (html: string) => html.replace(/<\/?(b|i|u|s|code|pre)>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** Telegram refuses messages over 4096 characters: cut at line ends. */
export function splitText(text: string, max = 3900) {
  const parts: string[] = [];
  for (const line of text.split("\n")) {
    const last = parts[parts.length - 1];
    if (last !== undefined && last.length + line.length + 1 <= max) parts[parts.length - 1] = `${last}\n${line}`;
    else parts.push(line.slice(0, max));
  }
  return parts;
}

type TgReply = { ok?: boolean; description?: string; result?: any };
export async function tg(method: string, body: unknown, tok?: string): Promise<TgReply> {
  const r = await fetch(`https://api.telegram.org/bot${tok ?? (await getToken())}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as TgReply;
  // A name containing "&" or "<" breaks HTML markup; send the plain text rather than nothing.
  const b = body as { text?: string; parse_mode?: string };
  if (!j.ok && b.parse_mode && b.text && j.description?.includes("parse entities")) return tg(method, { ...b, parse_mode: undefined, text: plainText(b.text) }, tok);
  if (!r.ok || !j.ok) console.error(`Telegram ${method} failed [${r.status}]: ${j.description}`);
  return j;
}
/** Accepts "-100123", "@kanal" or a forum topic "-100123_4" (chat id + topic id). */
const send = async (target: number | string, text: string, reply_markup?: unknown) => { let last: TgReply = {}; for (const part of splitText(text)) last = await sendOne(target, part, reply_markup); return last; };
const sendOne = (target: number | string, text: string, reply_markup?: unknown) => {
  const m = /^(-?\d+)_(\d+)$/.exec(String(target));
  return tg("sendMessage", m ? { chat_id: m[1], message_thread_id: Number(m[2]), text, parse_mode: "HTML", reply_markup } : { chat_id: target, text, parse_mode: "HTML", reply_markup });
};

const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU").replace(/,/g, " ");
const so = (n: number) => `${fmt(n)} so'm`;
const tashkentToday = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const tashkentDay = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600e3).toISOString().slice(0, 10) : "");
const dayStartISO = () => new Date(`${tashkentToday()}T00:00:00+05:00`).toISOString();
const curMonth = () => tashkentToday().slice(0, 7);

type Me = { userId: string; name: string; role: Role; branchId: string | null };

async function whoAmI(userId: string): Promise<Me | null> {
  const [{ data: own }, { data: st }, { data: p }] = await Promise.all([
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).eq("role", "super_admin").maybeSingle(),
    supabaseAdmin.from("staff").select("role,branch_id").eq("user_id", userId).maybeSingle(),
    supabaseAdmin.from("profiles").select("full_name,email").eq("id", userId).maybeSingle(),
  ]);
  const role: Role | null = own ? "owner" : (st?.role as Role | undefined) ?? null;
  if (!role) return null;
  return { userId, name: p?.full_name || p?.email || "", role, branchId: role === "owner" || role === "seo" ? null : st?.branch_id ?? null };
}

const B = {
  today: "📊 Bugungi savdo", month: "📅 Oylik hisobot", cash: "💰 Kassa balansi", branches: "🏪 Filial kassalari",
  purchases: "🧾 Xarid hujjatlari", payroll: "👥 Ish haqi tabeli", stock: "📦 Ombor qoldig'i", mine: "🙋 Mening ish haqim",
};
const isMgr = (r: Role) => r === "owner" || r === "seo";
function menuFor(r: Role): string[] {
  if (isMgr(r)) return [B.today, B.month, B.cash, B.branches, B.purchases, B.payroll, B.stock, B.mine];
  if (r === "accountant") return [B.today, B.month, B.cash, B.branches, B.payroll, B.mine];
  if (r === "branch_manager") return [B.today, B.branches, B.stock, B.mine];
  if (r === "cashier") return [B.today, B.branches, B.mine];
  return [B.stock, B.mine];
}
const keyboard = (items: string[]) => {
  const rows: { text: string }[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map((text) => ({ text })));
  return { keyboard: rows, resize_keyboard: true };
};

async function branchNames() {
  const { data } = await supabaseAdmin.from("branches").select("id,name,is_central");
  return new Map((data ?? []).map((b) => [b.id, b.name]));
}
async function rate() {
  const { data } = await supabaseAdmin.from("exchange_rates").select("rate").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return Number(data?.rate ?? 12800);
}

async function todaySales(me: Me) {
  const own = me.branchId && me.role !== "accountant" ? me.branchId : null;
  const [data, docs, names] = await Promise.all([
    allRows((a, b) => { const q = supabaseAdmin.from("sales").select("id,branch_id,total_uzs,payment").gte("created_at", dayStartISO()); return (own ? q.eq("branch_id", own) : q).order("id").range(a, b); }),
    allRows((a, b) => { const q = supabaseAdmin.from("cash_docs").select("kind,currency,amount").eq("date", tashkentToday()).neq("category", TRANSFER); return (own ? q.eq("branch_id", own) : q).order("number").range(a, b); }),
    branchNames(),
  ]);
  const by = new Map<string, { cash: number; card: number; n: number }>();
  for (const s of data ?? []) {
    const v = by.get(s.branch_id) ?? { cash: 0, card: 0, n: 0 };
    v[s.payment === "card" ? "card" : "cash"] += Number(s.total_uzs); if (Number(s.total_uzs) > 0) v.n++; by.set(s.branch_id, v);
  }
  const head = `📊 <b>Bugungi savdo</b> (${tashkentToday()})`;
  if (!by.size) return `${head}\nHali savdo yo'q.`;
  let total = 0, cash = 0, card = 0, n = 0;
  const lines = [...by].sort((a, b) => b[1].cash + b[1].card - a[1].cash - a[1].card).map(([b, v]) => {
    total += v.cash + v.card; cash += v.cash; card += v.card; n += v.n;
    return `🏪 <b>${names.get(b) ?? "—"}</b>: ${so(v.cash + v.card)} (${v.n} ta chek)\n   naqd ${so(v.cash)}, karta ${so(v.card)}`;
  });
  const [items, costs] = await Promise.all([
    allRows((a, b) => { const q = supabaseAdmin.from("sale_items").select("qty,price_uzs,products(name,unit),sales!inner(created_at,branch_id)").gte("sales.created_at", dayStartISO()); return (own ? q.eq("sales.branch_id", own) : q).order("id").range(a, b); }),
    isMgr(me.role) ? allRows((a, b) => supabaseAdmin.from("sale_costs").select("cogs_uzs,sales!inner(created_at)").gte("sales.created_at", dayStartISO()).order("sale_id").range(a, b)) : [],
  ]);
  const top = new Map<string, { q: number; s: number; u: string }>();
  for (const i of items ?? []) { const k = i.products?.name ?? "—"; const v = top.get(k) ?? { q: 0, s: 0, u: i.products?.unit ?? "" }; v.q += Number(i.qty); v.s += Number(i.qty) * Number(i.price_uzs); top.set(k, v); }
  const topLines = [...top].sort((a, b) => b[1].s - a[1].s).slice(0, 5).map(([k, v], i) => `${i + 1}. ${k} — ${fmt(v.q)} ${v.u}, ${so(v.s)}`);
  const r = await rate();
  const outUZS = (docs ?? []).filter((d) => d.kind === "out").reduce((a, d) => a + toUZS(Number(d.amount), d.currency, r), 0);
  let text = `${head}\n\n${lines.join("\n")}\n\n<b>Jami: ${so(total)}</b>\nCheklar: ${n} ta, o'rtacha chek: ${so(n ? total / n : 0)}\nNaqd: ${so(cash)} (${total > 0 ? Math.round((cash / total) * 100) : 0}%)\nKarta: ${so(card)} (${total > 0 ? Math.round((card / total) * 100) : 0}%)\nBugungi chiqimlar: ${so(outUZS)}`;
  if (isMgr(me.role)) {
    const cogs = (costs ?? []).reduce((a, x) => a + Number(x.cogs_uzs), 0);
    text += `\nYalpi foyda: <b>${so(total - cogs)}</b> (marja ${total > 0 ? Math.round(((total - cogs) / total) * 100) : 0}%)`;
  }
  if (topLines.length) text += `\n\n🔝 <b>Eng ko'p sotilgan</b>\n${topLines.join("\n")}`;
  return text;
}

async function expensesToday() {
  const [{ data }, names, r] = await Promise.all([
    supabaseAdmin.from("cash_docs").select("category,currency,amount,branch_id:for_branch_id,till:branch_id,note,party").eq("kind", "out").neq("category", TRANSFER).eq("date", tashkentToday()),
    branchNames(), rate(),
  ]);
  if (!data?.length) return `💸 <b>Bugungi chiqimlar</b> (${tashkentToday()})\nChiqim yo'q.`;
  const cat = new Map<string, number>(); let total = 0;
  for (const d of data) { const v = toUZS(Number(d.amount), d.currency, r); total += v; cat.set(d.category, (cat.get(d.category) ?? 0) + v); }
  const list = data.slice(0, 20).map((d) => `• ${d.category}${d.till ?? d.branch_id ? ` (${names.get((d.till ?? d.branch_id)!) ?? ""})` : ""}${d.party ? ` — ${d.party}` : ""}: ${d.currency === "USD" ? "$" + fmt(Number(d.amount)) : so(Number(d.amount))}${d.note ? ` — ${d.note}` : ""}`);
  return `💸 <b>Bugungi chiqimlar</b> (${tashkentToday()})\n\n${list.join("\n")}\n\n<b>Toifalar bo'yicha</b>\n${[...cat].map(([k, v]) => `• ${k}: ${so(v)}`).join("\n")}\n\n<b>Jami: ${so(total)}</b>`;
}

async function monthReport(me: Me) {
  const m = curMonth(), { start, end, startDate, endDate } = monthRange(m), r = await rate();
  const [sales, docs, { data: ts }] = await Promise.all([
    allRows((a, b) => supabaseAdmin.from("sales").select("id,total_uzs").gte("created_at", start).lt("created_at", end).order("id").range(a, b)),
    allRows((a, b) => supabaseAdmin.from("cash_docs").select("kind,category,currency,amount").gte("date", startDate).lt("date", endDate).order("number").range(a, b)),
    supabaseAdmin.from("timesheets").select("daily_rate,days_worked,bonus,deduction,employees(daily_rate,currency)").eq("month", m),
  ]);
  const revenue = (sales ?? []).reduce((a, x) => a + Number(x.total_uzs), 0);
  const expenses = (docs ?? []).filter((x) => x.kind === "out" && !NON_EXPENSE.includes(x.category)).reduce((a, x) => a + toUZS(Number(x.amount), x.currency, r), 0);
  const pay = (ts ?? []).reduce((a, x) => a + toUZS(payroll(Number(x.daily_rate ?? x.employees?.daily_rate ?? 0), Number(x.days_worked), Number(x.bonus), Number(x.deduction)), x.employees?.currency ?? "UZS", r), 0);
  let text = `📅 <b>Oylik hisobot</b> (${m})\n\nSavdo: ${so(revenue)} (${sales.filter((x) => Number(x.total_uzs) > 0).length} ta chek)\nXarajatlar: ${so(expenses)}\nIsh haqi: ${so(pay)}`;
  if (isMgr(me.role)) {
    const costs = await allRows((a, b) => supabaseAdmin.from("sale_costs").select("cogs_uzs,sales!inner(created_at)").gte("sales.created_at", start).lt("sales.created_at", end).order("sale_id").range(a, b));
    const cogs = costs.reduce((a, x) => a + Number(x.cogs_uzs), 0);
    const { data: counts } = await supabaseAdmin.from("inventories").select("inventory_items(system_qty,counted_qty,inventory_item_costs(cost_uzs))").eq("status", "posted").gte("date", startDate).lt("date", endDate);
    const cnt = countResult(counts ?? []);
    if (cnt.shortage) text += `\nInventarizatsiya kamomadi: ${so(cnt.shortage)}`;
    if (cnt.surplus) text += `\nInventarizatsiya ortiqchasi: ${so(cnt.surplus)}`;
    const np = netProfit({ revenue, cogs, expenses, payroll: pay, ...cnt });
    text += `\nTannarx: ${so(cogs)}\n\n<b>Sof foyda: ${so(np)}</b> (≈ $${fmt(np / r)})`;
  }
  return text;
}

async function cashReport() {
  const docs = await allRows((a, b) => supabaseAdmin.from("cash_docs").select("kind,currency,amount,branch_id,branches!cash_docs_branch_id_fkey(is_central)").order("number").range(a, b));
  const central = (docs ?? []).filter((d) => !d.branch_id || d.branches?.is_central);
  const bal = cashBalance(0, central);
  return `💰 <b>Depozit balansi</b>\n\nSo'm: <b>${so(bal.uzs)}</b>\nDollar: <b>$${fmt(bal.usd)}</b>`;
}

async function branchCash(me: Me) {
  let q = supabaseAdmin.from("cash_shifts").select("branch_id,status,opened_at,closed_at,opening_cash,closing_cash,cash_sales,card_sales,sales_count").order("opened_at", { ascending: false }).limit(60);
  if (me.branchId && me.role !== "accountant") q = q.eq("branch_id", me.branchId);
  const [{ data }, names] = await Promise.all([q, branchNames()]);
  const seen = new Set<string>(), lines: string[] = [];
  for (const s of data ?? []) {
    if (seen.has(s.branch_id)) continue; seen.add(s.branch_id);
    lines.push(s.status === "open"
      ? `🟢 <b>${names.get(s.branch_id)}</b>: smena ochiq, boshlang'ich ${so(Number(s.opening_cash))}`
      : `🔒 <b>${names.get(s.branch_id)}</b>: oxirgi yakun ${tashkentDay(s.closed_at)}\n   savdo ${so(Number(s.cash_sales) + Number(s.card_sales))}, kassada ${so(Number(s.closing_cash ?? 0))}`);
  }
  return `🏪 <b>Filial kassalari</b>\n\n${lines.join("\n") || "Smenalar yo'q."}`;
}

async function purchasesReport() {
  const [{ data }, { data: sup }] = await Promise.all([
    supabaseAdmin.from("purchases").select("supplier_id,currency,total,status,date").order("date", { ascending: false }).limit(10),
    supabaseAdmin.from("suppliers").select("id,name"),
  ]);
  const n = new Map((sup ?? []).map((s) => [s.id, s.name]));
  const lines = (data ?? []).map((p) => `• ${p.date} — ${n.get(p.supplier_id ?? "") ?? "—"}: ${p.currency === "USD" ? "$" + fmt(Number(p.total)) : so(Number(p.total))}${p.status === "draft" ? " (buyurtma)" : p.status === "cancelled" ? " (bekor qilingan)" : ""}`);
  return `🧾 <b>Oxirgi xarid hujjatlari</b>\n\n${lines.join("\n") || "Xaridlar yo'q."}`;
}

async function payrollData(employeeIds?: string[]) {
  const m = curMonth(), { startDate, endDate } = monthRange(m);
  let eq = supabaseAdmin.from("employees").select("id,name,daily_rate,currency,archived");
  if (employeeIds) eq = eq.in("id", employeeIds);
  const [{ data: emps }, { data: ts }, { data: paid }, r] = await Promise.all([
    
    eq, supabaseAdmin.from("timesheets").select("employee_id,daily_rate,days_worked,bonus,deduction").eq("month", m),
    supabaseAdmin.from("cash_docs").select("employee_id,kind,amount,currency,date").eq("category", "ish haqi").gte("date", startDate).lt("date", endDate), rate(),
  ]);
  // Former staff stay in the months they worked or were paid in.
  return (emps ?? []).filter((e) => !e.archived || ts?.some((x) => x.employee_id === e.id) || paid?.some((x) => x.employee_id === e.id)).map((e) => {
    const t = ts?.find((x) => x.employee_id === e.id);
    const accrued = t ? payroll(Number(t.daily_rate ?? e.daily_rate), Number(t.days_worked), Number(t.bonus), Number(t.deduction)) : 0;
    // Same rule as the payroll page: money given back is subtracted, another currency goes by the rate.
    const pays = (paid ?? []).filter((x) => x.employee_id === e.id).map((x) => { const v = Number(x.amount) * (x.kind === "out" ? 1 : -1); return { ...x, amount: x.currency === e.currency ? v : e.currency === "USD" ? v / r : v * r }; });
    const p = pays.reduce((a, x) => a + Number(x.amount), 0);
    const cur = (v: number) => (e.currency === "USD" ? `$${fmt(v)}` : so(v));
    return { name: e.name, accrued, paid: p, bal: payrollBalance(accrued, p), cur, pays, days: Number(t?.days_worked ?? 0) };
  });
}
async function payrollRows(employeeIds?: string[]) {
  return (await payrollData(employeeIds)).map((x) => `• <b>${x.name}</b>: hisoblangan ${x.cur(x.accrued)}, berilgan ${x.cur(x.paid)}\n   ${x.bal >= 0 ? `haqdor ${x.cur(x.bal)}` : `qarzdor ${x.cur(-x.bal)}`}`);
}
async function advancesReport() {
  const rows = (await payrollData()).filter((x) => x.pays.length);
  const lines = rows.map((x) => `• <b>${x.name}</b>: ${x.cur(x.paid)}\n   ${x.pays.map((p) => `${p.date.slice(5)} — ${x.cur(Number(p.amount))}`).join(", ")}`);
  return `💵 <b>Berilgan avanslar / ish haqi</b> (${curMonth()})\n\n${lines.join("\n") || "Bu oy hali pul berilmagan."}`;
}
async function owedReport() {
  const rows = (await payrollData()).filter((x) => x.bal > 0).sort((a, b) => b.bal - a.bal);
  const lines = rows.map((x) => `• <b>${x.name}</b>: ${x.cur(x.bal)} (hisoblangan ${x.cur(x.accrued)}, berilgan ${x.cur(x.paid)})`);
  return `🟢 <b>Haqdorlik</b> — korxona xodimlarga berishi kerak (${curMonth()})\n\n${lines.join("\n") || "Haqdor xodim yo'q."}`;
}
async function debtsReport() {
  const rows = (await payrollData()).filter((x) => x.bal < 0).sort((a, b) => a.bal - b.bal);
  const lines = rows.map((x) => `• <b>${x.name}</b>: ${x.cur(-x.bal)} (hisoblangan ${x.cur(x.accrued)}, berilgan ${x.cur(x.paid)})`);
  return `🔴 <b>Qarzdorlik</b> — xodimlar korxonadan qarzdor (${curMonth()})\n\n${lines.join("\n") || "Qarzdor xodim yo'q."}`;
}
async function branchStockReport() {
  const { data: br } = await supabaseAdmin.from("branches").select("id,name").eq("is_central", false).order("name");
  const parts: string[] = [];
  for (const b of br ?? []) {
    const { data } = await supabaseAdmin.from("stock").select("qty,products(name,unit)").eq("branch_id", b.id).gt("qty", 0).order("qty").limit(30);
    parts.push(`🏪 <b>${b.name}</b>\n${(data ?? []).map((s) => `• ${s.products?.name}: ${fmt(Number(s.qty))} ${s.products?.unit ?? ""}`).join("\n") || "Qoldiq yo'q."}`);
  }
  return `📦 <b>Filiallardagi tovar qoldig'i</b>\n\n${parts.join("\n\n") || "Filiallar yo'q."}`;
}
async function payrollReport() { return `👥 <b>Ish haqi tabeli</b> (${curMonth()})\n\n${(await payrollRows()).join("\n") || "Xodimlar yo'q."}`; }
async function myPayroll(me: Me) {
  const { data } = await supabaseAdmin.from("employees").select("id").eq("user_id", me.userId);
  if (!data?.length) return "🙋 Siz ish haqi tabeliga hali bog'lanmagansiz. Hisobchi yoki rahbarga murojaat qiling.";
  return `🙋 <b>Mening ish haqim</b> (${curMonth()})\n\n${(await payrollRows(data.map((d) => d.id))).join("\n")}`;
}

async function stockReport(me: Me) {
  const { data: br } = await supabaseAdmin.from("branches").select("id,name,is_central");
  const target = me.branchId && me.role === "branch_manager" ? br?.find((b) => b.id === me.branchId) : br?.find((b) => b.is_central);
  if (!target) return "Ombor topilmadi.";
  const { data } = await supabaseAdmin.from("stock").select("qty,products(name,unit)").eq("branch_id", target.id).gt("qty", 0).order("qty").limit(40);
  const lines = (data ?? []).map((s) => `• ${s.products?.name}: ${fmt(Number(s.qty))} ${s.products?.unit ?? ""}`);
  return `📦 <b>${target.name}</b> qoldig'i (kamidan ko'piga)\n\n${lines.join("\n") || "Qoldiq yo'q."}`;
}

const HANDLERS: Record<string, (me: Me) => Promise<string>> = {
  [B.today]: todaySales, [B.month]: monthReport, [B.cash]: cashReport, [B.branches]: branchCash,
  [B.purchases]: purchasesReport, [B.payroll]: payrollReport, [B.stock]: stockReport, [B.mine]: myPayroll,
};

type Update = { message?: { chat: { id: number; type?: string }; from?: { id: number }; text?: string; contact?: { phone_number: string; user_id?: number } } };

export async function handleUpdate(u: Update) {
  const msg = u.message;
  if (!msg || msg.chat.type !== "private") return;
  const chat = msg.chat.id;
  const askContact = () => send(chat, "Assalomu alaykum! MTG botiga xush kelibsiz.\nKirish uchun tizimda ro'yxatdan o'tgan telefon raqamingizni yuboring 👇", {
    keyboard: [[{ text: "📱 Telefon raqamni yuborish", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true,
  });

  if (msg.contact) {
    if (msg.contact.user_id !== msg.from?.id) return send(chat, "Iltimos, faqat o'zingizning raqamingizni tugma orqali yuboring.");
    const phone = normalizePhone(msg.contact.phone_number);
    const { data: p } = phone ? await supabaseAdmin.from("profiles").select("id").eq("phone", phone).maybeSingle() : { data: null };
    const me = p ? await whoAmI(p.id) : null;
    if (!me) return send(chat, "❌ Bu raqam tizimda xodim sifatida topilmadi. Tashkilot egasiga murojaat qiling.", { remove_keyboard: true });
    await supabaseAdmin.from("telegram_links").delete().or(`chat_id.eq.${chat},user_id.eq.${me.userId}`);
    await supabaseAdmin.from("telegram_links").insert({ chat_id: chat, user_id: me.userId });
    return send(chat, `✅ Xush kelibsiz, <b>${me.name}</b>!\nLavozim: ${ROLE_LABELS[me.role]}\nKerakli bo'limni tanlang.`, keyboard(menuFor(me.role)));
  }

  const { data: link } = await supabaseAdmin.from("telegram_links").select("user_id").eq("chat_id", chat).maybeSingle();
  const me = link ? await whoAmI(link.user_id) : null;
  if (!me) {
    if (link) await supabaseAdmin.from("telegram_links").delete().eq("chat_id", chat);
    return askContact();
  }
  const text = msg.text ?? "";
  const allowed = menuFor(me.role);
  if (allowed.includes(text) && HANDLERS[text]) return send(chat, await HANDLERS[text](me), keyboard(allowed));
  if (text === "/chiqish") { await supabaseAdmin.from("telegram_links").delete().eq("chat_id", chat); return send(chat, "Botdan chiqdingiz.", { remove_keyboard: true }); }
  return send(chat, `${ROLE_LABELS[me.role]} — kerakli bo'limni tanlang.`, keyboard(allowed));
}

/** Day-end report sent to owner, SEO, accountants and that branch's manager(s) and cashier who closed it. */
export async function notifyShiftClosed(shiftId: string, closerId: string) {
  const { data: s } = await supabaseAdmin.from("cash_shifts").select("*").eq("id", shiftId).maybeSingle();
  if (!s || s.status !== "closed" || !s.closed_at || Date.now() - new Date(s.closed_at).getTime() > 15 * 60e3) return;
  const [names, { data: links }, { data: staff }, { data: owners }] = await Promise.all([
    branchNames(), supabaseAdmin.from("telegram_links").select("chat_id,user_id"),
    supabaseAdmin.from("staff").select("user_id,role,branch_id"), supabaseAdmin.from("user_roles").select("user_id").eq("role", "super_admin"),
  ]);
  const ok = new Set<string>([closerId, ...(owners ?? []).map((o) => o.user_id)]);
  const mgrs = new Set<string>((owners ?? []).map((o) => o.user_id));
  for (const st of staff ?? []) if (st.role === "seo") mgrs.add(st.user_id);
  for (const st of staff ?? []) if (st.role === "seo" || st.role === "accountant" || (st.role === "branch_manager" && st.branch_id === s.branch_id)) ok.add(st.user_id);
  const total = Number(s.cash_sales) + Number(s.card_sales);
  const expected = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out);
  const diff = Number(s.closing_cash ?? 0) - expected;
  const text = `🔒 <b>Kun yakunlandi — ${names.get(s.branch_id) ?? ""}</b>\n${tashkentDay(s.closed_at)}\n\nSavdo: <b>${so(total)}</b> (${s.sales_count} ta chek)\nNaqd: ${so(Number(s.cash_sales))}\nKarta: ${so(Number(s.card_sales))}\nChiqim: ${so(Number(s.cash_out))}\n\nKassa qoldig'i: <b>${so(Number(s.closing_cash ?? 0))}</b>\nKutilgan: ${so(expected)}${Math.abs(diff) >= 1 ? `\n${diff > 0 ? "Ortiqcha" : "Kamomad"}: ${so(Math.abs(diff))}` : ""}`;
  const { shiftProfit } = await import("./telegram-events.server");
  const { profit } = await shiftProfit(shiftId);
  const full = `${text}\n\n💹 Savdo foydasi: <b>${so(profit)}</b>${total > 0 ? ` (marja ${Math.round((profit / total) * 100)}%)` : ""}`;
  const { data: secs } = await supabaseAdmin.from("telegram_sections").select("key").eq("report", "kun_yakuni");
  const { data: ch } = (secs ?? []).length ? await supabaseAdmin.from("telegram_targets").select("chat_id").in("key", (secs ?? []).map((x) => x.key)) : { data: [] as { chat_id: string }[] };
  await Promise.all([
    ...(links ?? []).filter((l) => ok.has(l.user_id)).map((l) => send(l.chat_id, mgrs.has(l.user_id) ? full : text)),
    ...[...new Set((ch ?? []).map((c) => c.chat_id))].map((id) => send(id, full)),
  ]);
  const { sendEventPdf } = await import("./telegram-events.server");
  await sendEventPdf("shift", shiftId, null);
}

/** Report types a Telegram section can carry; "kun_yakuni" is pushed automatically on shift close, null = custom text only. */
export const REPORTS: { value: string; label: string }[] = [
  { value: "kun_yakuni", label: "Kun yakuni (avtomatik)" }, { value: "today", label: "Bugungi savdo" }, { value: "month", label: "Oylik hisobot" },
  { value: "cash", label: "Kassa balansi" }, { value: "branches", label: "Filial kassalari" }, { value: "purchases", label: "Xarid hujjatlari" },
  { value: "payroll", label: "Ish haqi tabeli" }, { value: "stock", label: "Ombor qoldig'i" },
  { value: "expenses", label: "Bugungi chiqimlar" }, { value: "advances", label: "Avanslar (berilgan pul)" }, { value: "owed", label: "Haqdorlik" },
  { value: "debts", label: "Qarzdorlik" }, { value: "suppliers", label: "Ta'minotchilar (qarz / to'lov)" }, { value: "daily_pdf", label: "Kunlik PDF hisobot (har kuni 8:30)" }, { value: "branch_stock", label: "Filiallardagi tovar qoldig'i" },
];
const OWNER_VIEW: Me = { userId: "", name: "", role: "owner", branchId: null };
const SECTION_FN: Record<string, (me: Me) => Promise<string>> = {
  today: todaySales, month: monthReport, cash: cashReport, branches: branchCash, purchases: purchasesReport, payroll: payrollReport, stock: stockReport,
  expenses: expensesToday, advances: advancesReport, owed: owedReport, debts: debtsReport, branch_stock: branchStockReport,
};
export async function sendSectionNow(targetId: string) {
  const { data } = await supabaseAdmin.from("telegram_targets").select("key,chat_id").eq("id", targetId).maybeSingle();
  if (!data) throw new Error("Kanal topilmadi");
  const { data: sec } = data.key.startsWith("branch:") ? { data: { report: "kun_yakuni", label: "" } } : await supabaseAdmin.from("telegram_sections").select("report,label").eq("key", data.key).maybeSingle();
  const report = sec?.report ?? "";
  const fn = SECTION_FN[report] ?? (report === "kun_yakuni" ? async () => "✅ MTG: bu kanalga kun yakuni hisobotlari yuboriladi." : async () => `✅ MTG: «${sec?.label ?? ""}» bo'limi kanali ulandi.`);
  if (!fn) throw new Error("Noma'lum bo'lim");
  const r = await send(data.chat_id, await fn(OWNER_VIEW));
  if (!r.ok) throw new Error(`Telegram: ${r.description ?? "xabar yuborilmadi"}. Bot kanalga admin qilinganini tekshiring.`);
}
