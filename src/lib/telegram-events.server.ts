import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getToken, plainText } from "./telegram.server";
import { allRows } from "./all-rows";

// ---------- helpers ----------
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU").replace(/[\s,\u00a0\u202f]/g, " ");
const so = (n: number) => `${fmt(n)} so'm`;
const money = (n: number, cur: string) => (cur === "USD" ? `$${fmt(n)}` : so(n));
const TZ = 5 * 3600e3;
export const tashkentDate = (offsetDays = 0) => new Date(Date.now() + TZ + offsetDays * 86400e3).toISOString().slice(0, 10);
const dayBounds = (d: string) => ({ start: new Date(`${d}T00:00:00+05:00`).toISOString(), end: new Date(new Date(`${d}T00:00:00+05:00`).getTime() + 86400e3).toISOString() });
export const timeStr = (iso: string) => new Date(new Date(iso).getTime() + TZ).toISOString().replace("T", " ").slice(0, 16);

/** pdf-lib standard fonts are Latin-1 only: normalise Uzbek apostrophes and drop what they cannot draw. */
const clean = (s: string) => s.replace(/[ʻʼ‘’`´]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\xff]/g, "");

type Line = string | { h: string } | { b: string };
export async function buildPdf(title: string, subtitle: string, lines: Line[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 44, orange = rgb(1, 0.416, 0.102), ink = rgb(0.11, 0.11, 0.11), grey = rgb(0.45, 0.45, 0.45);
  let page = doc.addPage([W, H]), y = H - M;
  const header = () => {
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: orange });
    page.drawText("MTG", { x: M, y: H - M, size: 11, font: bold, color: orange });
  };
  const ensure = (h: number) => { if (y - h < M) { page = doc.addPage([W, H]); header(); y = H - M - 24; } };
  header(); y -= 28;
  page.drawText(clean(title), { x: M, y, size: 20, font: bold, color: ink }); y -= 18;
  page.drawText(clean(subtitle), { x: M, y, size: 10, font, color: grey }); y -= 22;
  const wrap = (t: string, f: typeof font, size: number) => {
    const out: string[] = []; let cur = "";
    for (const w of clean(t).split(" ")) { const n = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(n, size) > W - 2 * M && cur) { out.push(cur); cur = w; } else cur = n; }
    out.push(cur); return out;
  };
  for (const l of lines) {
    if (typeof l === "string") { for (const t of wrap(l, font, 10.5)) { ensure(15); page.drawText(t, { x: M, y, size: 10.5, font, color: ink }); y -= 15; } }
    else if ("h" in l) { ensure(34); y -= 8; page.drawText(clean(l.h), { x: M, y, size: 13, font: bold, color: ink }); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: orange }); y -= 16; }
    else { for (const t of wrap(l.b, bold, 11)) { ensure(16); page.drawText(t, { x: M, y, size: 11, font: bold, color: ink }); y -= 16; } }
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => p.drawText(`${i + 1} / ${pages.length}  -  ${timeStr(new Date().toISOString())}`, { x: M, y: 24, size: 8, font, color: grey }));
  return doc.save();
}

const target = (t: string) => { const m = /^(-?\d+)_(\d+)$/.exec(t); return m ? { chat_id: m[1]!, thread: m[2] } : { chat_id: t, thread: undefined }; };
async function tgForm(method: string, form: FormData): Promise<{ ok?: boolean; description?: string }> {
  const r = await fetch(`https://api.telegram.org/bot${await getToken()}/${method}`, { method: "POST", body: form });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  // A name containing "&" or "<" breaks HTML markup; send plain text rather than nothing.
  if (!j.ok && j.description?.includes("parse entities")) {
    if (form.has("parse_mode")) { form.delete("parse_mode"); for (const k of ["text", "caption"]) if (form.has(k)) form.set(k, plainText(String(form.get(k)))); return tgForm(method, form); }
    if (String(form.get("media") ?? "").includes("parse_mode")) { form.set("media", JSON.stringify((JSON.parse(String(form.get("media"))) as { caption?: string; parse_mode?: string }[]).map(({ parse_mode: _p, ...m }) => ({ ...m, ...(m.caption ? { caption: plainText(m.caption) } : {}) })))); return tgForm(method, form); }
  }
  if (!j.ok) console.error(`Telegram ${method} failed [${r.status}]: ${j.description}`);
  return j;
}
export async function sendPdf(chat: string, bytes: Uint8Array, filename: string, caption: string) {
  const t = target(chat), f = new FormData();
  f.set("chat_id", t.chat_id); if (t.thread) f.set("message_thread_id", t.thread);
  f.set("caption", caption.slice(0, 1000)); f.set("parse_mode", "HTML");
  f.set("document", new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), filename);
  return tgForm("sendDocument", f);
}
async function sendPhotos(chat: string, photos: Blob[], caption: string) {
  const t = target(chat), f = new FormData();
  f.set("chat_id", t.chat_id); if (t.thread) f.set("message_thread_id", t.thread);
  if (photos.length === 0) { f.set("text", caption); f.set("parse_mode", "HTML"); return tgForm("sendMessage", f); }
  if (photos.length === 1) { f.set("photo", photos[0]!, "p.jpg"); f.set("caption", caption); f.set("parse_mode", "HTML"); return tgForm("sendPhoto", f); }
  f.set("media", JSON.stringify(photos.map((_, i) => ({ type: "photo", media: `attach://p${i}`, ...(i === 0 ? { caption, parse_mode: "HTML" } : {}) }))));
  photos.forEach((p, i) => f.set(`p${i}`, p, `p${i}.jpg`));
  return tgForm("sendMediaGroup", f);
}

/** All channel IDs for sections whose report type is in `reports`, plus extra raw keys (e.g. branch:<id>). */
async function channelsFor(reports: string[], extraKeys: string[] = []) {
  const { data: secs } = await supabaseAdmin.from("telegram_sections").select("key").in("report", reports);
  const keys = [...(secs ?? []).map((s) => s.key), ...extraKeys];
  if (!keys.length) return [];
  const { data } = await supabaseAdmin.from("telegram_targets").select("chat_id").in("key", keys);
  return [...new Set((data ?? []).map((c) => c.chat_id))];
}
async function branchNames() {
  const { data } = await supabaseAdmin.from("branches").select("id,name");
  return new Map((data ?? []).map((b) => [b.id, b.name]));
}

// ---------- supplier balance ----------
type Bal = { currency: string; purchased: number; paid: number; balance: number };
async function supplierBalance(id: string): Promise<Bal[]> {
  const [{ data: p }, { data: d }] = await Promise.all([
    supabaseAdmin.from("purchases").select("currency,total,paid,status").eq("supplier_id", id).in("status", ["posted", "cancelled"]),
    supabaseAdmin.from("cash_docs").select("currency,amount,kind").eq("supplier_id", id),
  ]);
  const m = new Map<string, Bal>();
  const g = (c: string) => m.get(c) ?? (m.set(c, { currency: c, purchased: 0, paid: 0, balance: 0 }), m.get(c)!);
  for (const x of p ?? []) { const b = g(x.currency); if (x.status === "posted") b.purchased += Number(x.total); b.paid += Number(x.paid ?? x.total); }
  for (const x of d ?? []) { const b = g(x.currency); b.paid += (x.kind === "out" ? 1 : -1) * Number(x.amount); }
  for (const b of m.values()) b.balance = b.purchased - b.paid;
  return [...m.values()];
}
const balWord = (b: Bal) => (b.balance > 0 ? `qarzimiz ${money(b.balance, b.currency)}` : b.balance < 0 ? `haqdormiz ${money(-b.balance, b.currency)}` : "hisob-kitob yopiq");
const balText = (bs: Bal[]) => (bs.length ? `\n\n📒 Umumiy holat: ${bs.map(balWord).join(", ")}` : "");
const balLines = (bs: Bal[]): Line[] => (bs.length ? [{ h: "Ta'minotchi bilan umumiy hisob" }, ...bs.map((b) => `${b.currency}: xarid ${money(b.purchased, b.currency)}, to'langan ${money(b.paid, b.currency)} - ${balWord(b)}`)] : []);

// ---------- real-time event PDFs ----------
export type EventKind = "sale" | "purchase" | "cash_doc" | "transfer" | "inventory" | "shift";
type Built = { title: string; reports: string[]; extra?: string[]; lines: Line[]; caption: string; createdBy: string | null; createdAt: string };

export async function buildEvent(kind: EventKind, id: string): Promise<Built | null> {
  const names = await branchNames();
  if (kind === "sale") {
    const { data: s } = await supabaseAdmin.from("sales").select("*, sale_items(qty,price_uzs,products(name,unit))").eq("id", id).maybeSingle();
    if (!s) return null;
    const br = names.get(s.branch_id) ?? "";
    return { title: `Savdo cheki ${s.number}`, reports: ["today"], createdBy: s.created_by, createdAt: s.created_at, caption: `🧾 <b>Yangi savdo</b> — ${br}\n${so(Number(s.total_uzs))} (${s.payment === "card" ? "karta" : "naqd"})`,
      lines: [{ h: `Filial: ${br}` }, ...s.sale_items.map((i) => `${i.products?.name}  -  ${fmt(Number(i.qty))} ${i.products?.unit ?? ""} x ${so(Number(i.price_uzs))} = ${so(Number(i.qty) * Number(i.price_uzs))}`), ...(Number(s.discount_uzs) ? [`Chegirma: ${so(Number(s.discount_uzs))}`] : []), { b: `Jami: ${so(Number(s.total_uzs))}` }, ...(s.cashier_name ? [`Kassir: ${s.cashier_name}`] : []), `To'lov: ${s.payment === "card" ? "Karta" : "Naqd"}`] };
  }
  if (kind === "purchase") {
    const { data: p } = await supabaseAdmin.from("purchases").select("*, purchase_items(qty,price,products(name,unit))").eq("id", id).maybeSingle();
    if (!p) return null;
    const { data: sup } = p.supplier_id ? await supabaseAdmin.from("suppliers").select("name").eq("id", p.supplier_id).maybeSingle() : { data: null };
    const posted = p.status === "posted", paid = posted ? Number(p.paid ?? p.total) : 0, debt = posted ? Number(p.total) - paid : 0;
    const bal = p.supplier_id ? await supplierBalance(p.supplier_id) : [];
    return { title: `${p.status === "draft" ? "Ta'minotchiga buyurtma" : "Xarid hujjati"} ${p.number}`, reports: ["purchases", "suppliers"], createdBy: p.posted_by ?? p.created_by, createdAt: p.posted_at ?? p.created_at, caption: `📥 <b>Yangi xarid</b> — ${sup?.name ?? ""}\nJami: ${money(Number(p.total), p.currency)}\nTo'landi: ${money(paid, p.currency)}${debt > 0 ? `\n❗ Qarz: ${money(debt, p.currency)}` : ""}${balText(bal)}`,
      lines: [{ h: `Ta'minotchi: ${sup?.name ?? "-"}` }, `Sana: ${p.date}   Valyuta: ${p.currency}   Kurs: ${fmt(Number(p.rate))}`, ...(p.note ? [`Izoh: ${p.note}`] : []), { h: "Tovarlar" },
        ...p.purchase_items.map((i) => `${i.products?.name}  -  ${fmt(Number(i.qty))} ${i.products?.unit ?? ""} x ${money(Number(i.price), p.currency)} = ${money(Number(i.qty) * Number(i.price), p.currency)}`), { b: `Jami: ${money(Number(p.total), p.currency)}` }, ...(posted ? [`Qabul paytida to'langan: ${money(paid, p.currency)}`] : []), ...(debt > 0 ? [{ b: `Qabul paytidagi qarz: ${money(debt, p.currency)}` }] : []), ...balLines(bal), posted ? "Tovarlar markaziy omborga kirim qilindi." : p.status === "cancelled" ? "HUJJAT BEKOR QILINGAN." : "Buyurtma: tovar hali omborga kirmagan."] };
  }
  if (kind === "cash_doc") {
    const { data: d } = await supabaseAdmin.from("cash_docs").select("*, employees(name), suppliers(name)").eq("id", id).maybeSingle();
    if (!d) return null;
    if (d.supplier_id) {
      const bal = await supplierBalance(d.supplier_id), out = d.kind === "out";
      return { title: out ? "Ta'minotchiga to'lov" : "Ta'minotchidan qaytim", reports: ["suppliers"], createdBy: d.created_by, createdAt: d.created_at,
        caption: `${out ? "💸 <b>Ta'minotchiga to'lov</b>" : "💰 <b>Ta'minotchidan qaytim</b>"} — ${d.suppliers?.name ?? ""}\n${money(Number(d.amount), d.currency)}${balText(bal)}`,
        lines: [{ h: `Ta'minotchi: ${d.suppliers?.name ?? ""}` }, `Sana: ${d.date}`, ...(d.note ? [`Izoh: ${d.note}`] : []), { b: `Summa: ${money(Number(d.amount), d.currency)}` }, ...balLines(bal)] };
    }
    if (d.transfer_id) {
      const { data: pair } = await supabaseAdmin.from("cash_docs").select("kind,currency,amount,payment").eq("transfer_id", d.transfer_id);
      const acc = (x: { currency: string; payment: string } | undefined) => (!x ? "" : x.currency === "USD" ? "Dollar" : x.payment === "card" ? "Karta (so'm)" : "Naqd (so'm)");
      const o = pair?.find((x) => x.kind === "out"), i = pair?.find((x) => x.kind === "in"), swap = o?.currency !== i?.currency;
      const text = `${acc(o)}: -${money(Number(o?.amount ?? 0), o?.currency ?? "UZS")}`, text2 = `${acc(i)}: +${money(Number(i?.amount ?? 0), i?.currency ?? "UZS")}`;
      return { title: swap ? "Valyuta ayirboshlash" : "Pul ko'chirish", reports: ["cash"], createdBy: d.created_by, createdAt: d.created_at, caption: `🔁 <b>${swap ? "Valyuta ayirboshlash" : "Pul ko'chirish"}</b>\n${text}\n${text2}`, lines: [`Sana: ${d.date}`, text, text2, ...(d.note ? [`Izoh: ${d.note}`] : [])] };
    }
    const pay = d.category === "ish haqi", out = d.kind === "out";
    return { title: `${out ? "Chiqim" : "Kirim"} hujjati ${d.number}`, reports: out ? (pay ? ["advances", "payroll"] : ["expenses"]) : ["cash"], createdBy: d.created_by, createdAt: d.created_at,
      caption: `${out ? "💸 <b>Chiqim</b>" : "💰 <b>Kirim</b>"} — ${d.category}\n${money(Number(d.amount), d.currency)}${d.employees?.name ?? d.party ? `\n${d.employees?.name ?? d.party}` : ""}`,
      lines: [{ h: d.category }, `Sana: ${d.date}`, ...(d.branch_id ?? d.for_branch_id ? [`Filial: ${names.get((d.branch_id ?? d.for_branch_id)!) ?? ""}`] : []), `Hisob: ${d.currency === "USD" ? "dollar" : d.payment === "card" ? "karta" : "naqd"}`, ...(d.party ? [`${out ? "Kimga" : "Kimdan"}: ${d.party}`] : []), ...(d.employees?.name ? [`Xodim: ${d.employees.name}`] : []), ...(d.note ? [`Izoh: ${d.note}`] : []), { b: `Summa: ${money(Number(d.amount), d.currency)}` }] };
  }
  if (kind === "transfer") {
    const { data: t } = await supabaseAdmin.from("transfers").select("*, transfer_items(qty,products(name,unit))").eq("id", id).maybeSingle();
    if (!t) return null;
    return { title: "Filialga jo'natma", reports: ["stock", "branch_stock"], extra: [`branch:${t.to_branch}`], createdBy: t.created_by, createdAt: t.created_at,
      caption: `🚚 <b>Jo'natma</b>: ${names.get(t.from_branch)} → ${names.get(t.to_branch)}\n${t.transfer_items.length} xil tovar`,
      lines: [{ h: `${names.get(t.from_branch)} -> ${names.get(t.to_branch)}` }, `Sana: ${t.date}`, ...(t.note ? [`Izoh: ${t.note}`] : []), { h: "Tovarlar" }, ...t.transfer_items.map((i) => `${i.products?.name}  -  ${fmt(Number(i.qty))} ${i.products?.unit ?? ""}`)] };
  }
  if (kind === "inventory") {
    const { data: v } = await supabaseAdmin.from("inventories").select("*, inventory_items(system_qty,counted_qty,products(name,unit))").eq("id", id).maybeSingle();
    if (!v) return null;
    const diff = v.inventory_items.filter((i) => Number(i.counted_qty) !== Number(i.system_qty));
    const short = diff.filter((i) => Number(i.counted_qty) < Number(i.system_qty)).length;
    return { title: `Inventarizatsiya ${v.number}`, reports: ["stock", "branch_stock"], createdBy: v.posted_by ?? v.created_by, createdAt: v.posted_at ?? v.created_at,
      caption: `📋 <b>Inventarizatsiya</b> — ${names.get(v.branch_id)}\n${v.inventory_items.length} ta tovar sanaldi, ${diff.length} tasida farq (kamomad ${short}, ortiqcha ${diff.length - short})`,
      lines: [{ h: `Filial: ${names.get(v.branch_id)}` }, `Sana: ${v.date}`, ...(v.group_name ? [`Guruh: ${v.group_name}`] : []), ...(v.status === "cancelled" ? [{ b: "HUJJAT BEKOR QILINGAN" }] : v.status === "posted" ? [] : [{ b: "Hali tasdiqlanmagan" }]), { h: "Sanoq natijasi" }, ...v.inventory_items.map((i) => { const d = Number(i.counted_qty) - Number(i.system_qty); return `${i.products?.name}: tizimda ${fmt(Number(i.system_qty))}, sanaldi ${fmt(Number(i.counted_qty))}${d ? ` (farq ${d > 0 ? "+" : ""}${fmt(d)})` : ""}`; })] };
  }
  const { data: s } = await supabaseAdmin.from("cash_shifts").select("*").eq("id", id).maybeSingle();
  if (!s || s.status !== "closed" || !s.closed_at) return null;
  const exp = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out), diff = Number(s.closing_cash ?? 0) - exp;
  const { profit, cogs } = await shiftProfit(id);
  const rev = Number(s.cash_sales) + Number(s.card_sales);
  return { title: "Kun yakuni", reports: ["kun_yakuni"], createdBy: null, createdAt: s.closed_at, caption: `🔒 <b>Kun yakuni</b> — ${names.get(s.branch_id)} (PDF)`,
    lines: [{ h: `Filial: ${names.get(s.branch_id)}` }, `Ochildi: ${timeStr(s.opened_at)}   Yopildi: ${timeStr(s.closed_at)}`, `Cheklar: ${s.sales_count}`, `Naqd sotuv: ${so(Number(s.cash_sales))}`, `Karta sotuv: ${so(Number(s.card_sales))}`,
      { b: `Jami savdo: ${so(rev)}` }, `Tannarx: ${so(cogs)}`, { b: `Sof savdo foydasi: ${so(profit)}${rev > 0 ? ` (marja ${Math.round((profit / rev) * 100)}%)` : ""}` }, `Boshlang'ich naqd: ${so(Number(s.opening_cash))}`, `Chiqim: ${so(Number(s.cash_out))}`, `Kutilgan naqd: ${so(exp)}`, { b: `Kassadagi haqiqiy qoldiq: ${so(Number(s.closing_cash ?? 0))}` }, ...(Math.abs(diff) >= 1 ? [`${diff > 0 ? "Ortiqcha" : "Kamomad"}: ${so(Math.abs(diff))}`] : [])] };
}

/** Sends the PDF of a just-made action to the channels of matching sections. Only the author (or the system) may trigger it, and only within 15 min. */
export async function sendEventPdf(kind: EventKind, id: string, callerId: string | null) {
  const e = await buildEvent(kind, id);
  if (!e) return;
  if (Date.now() - new Date(e.createdAt).getTime() > 15 * 60e3) return;
  if (callerId && e.createdBy && e.createdBy !== callerId) return;
  const chats = await channelsFor(e.reports, e.extra);
  if (!chats.length) return;
  const pdf = await buildPdf(e.title, timeStr(e.createdAt), e.lines);
  const file = `${e.title.replace(/[^A-Za-z0-9]+/g, "_")}_${e.createdAt.slice(0, 10)}.pdf`;
  await Promise.all(chats.map((c) => sendPdf(c, pdf, file, e.caption)));
}

// ---------- daily PDF at 8:30 ----------
export async function dailyReportPdf(date: string) {
  const { start, end } = dayBounds(date);
  const [names, sales, docs, purch, { data: shifts }, { data: rateRow }, items, costs] = await Promise.all([
    branchNames(),
    allRows((a, b) => supabaseAdmin.from("sales").select("id,branch_id,total_uzs,payment").gte("created_at", start).lt("created_at", end).order("id").range(a, b)),
    allRows((a, b) => supabaseAdmin.from("cash_docs").select("kind,category,currency,amount,branch_id,for_branch_id,party,note,receipt_id,employees(name)").neq("category", "ko'chirish").eq("date", date).order("number").range(a, b)),
    allRows((a, b) => supabaseAdmin.from("purchases").select("total,currency,supplier_id").eq("status", "posted").eq("date", date).order("id").range(a, b)),
    supabaseAdmin.from("cash_shifts").select("*").gte("closed_at", start).lt("closed_at", end),
    supabaseAdmin.from("exchange_rates").select("rate").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    allRows((a, b) => supabaseAdmin.from("sale_items").select("qty,price_uzs,products(name,unit),sales!inner(created_at)").gte("sales.created_at", start).lt("sales.created_at", end).order("id").range(a, b)),
    allRows((a, b) => supabaseAdmin.from("sale_costs").select("cogs_uzs,sales!inner(created_at)").gte("sales.created_at", start).lt("sales.created_at", end).order("sale_id").range(a, b)),
  ]);
  const r = Number(rateRow?.rate ?? 12800), uzs = (a: number, c: string) => (c === "USD" ? a * r : a);
  const by = new Map<string, { cash: number; card: number; n: number }>();
  for (const s of sales ?? []) { const v = by.get(s.branch_id) ?? { cash: 0, card: 0, n: 0 }; v[s.payment === "card" ? "card" : "cash"] += Number(s.total_uzs); if (Number(s.total_uzs) > 0) v.n++; by.set(s.branch_id, v); }
  const total = (sales ?? []).reduce((a, s) => a + Number(s.total_uzs), 0);
  const checks = sales.filter((s) => Number(s.total_uzs) > 0).length;
  const cogs = (costs ?? []).reduce((a, c) => a + Number(c.cogs_uzs), 0);
  const top = new Map<string, { q: number; s: number; u: string }>();
  for (const i of items ?? []) { const k = i.products?.name ?? "-"; const v = top.get(k) ?? { q: 0, s: 0, u: i.products?.unit ?? "" }; v.q += Number(i.qty); v.s += Number(i.qty) * Number(i.price_uzs); top.set(k, v); }
  const out = (docs ?? []).filter((d) => d.kind === "out" && !d.receipt_id), inn = (docs ?? []).filter((d) => d.kind === "in" && !d.receipt_id);
  const outSum = out.reduce((a, d) => a + uzs(Number(d.amount), d.currency), 0);
  const lines: Line[] = [
    { h: "Umumiy" }, `Savdo: ${so(total)} (${checks} ta chek)`, ...(checks ? [`O'rtacha chek: ${so(total / checks)}`] : []),
    `Yalpi foyda: ${so(total - cogs)}${total ? ` (marja ${Math.round(((total - cogs) / total) * 100)}%)` : ""}`, `Chiqimlar: ${so(outSum)}`, { b: `Kun natijasi: ${so(total - cogs - outSum)}` },
    { h: "Filiallar bo'yicha" }, ...([...by].map(([b, v]) => `${names.get(b)}: ${so(v.cash + v.card)} (${v.n} chek) - naqd ${so(v.cash)}, karta ${so(v.card)}`)), ...(by.size ? [] : ["Savdo bo'lmadi."]),
    { h: "Eng ko'p sotilgan tovarlar" }, ...[...top].sort((a, b) => b[1].s - a[1].s).slice(0, 10).map(([k, v], i) => `${i + 1}. ${k} - ${fmt(v.q)} ${v.u}, ${so(v.s)}`),
    { h: "Kassa yakunlari" }, ...(shifts ?? []).map((s) => { const exp = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out), d = Number(s.closing_cash ?? 0) - exp; return `${names.get(s.branch_id)}: qoldiq ${so(Number(s.closing_cash ?? 0))}, kutilgan ${so(exp)}${Math.abs(d) >= 1 ? `, ${d > 0 ? "ortiqcha" : "kamomad"} ${so(Math.abs(d))}` : ""}`; }), ...(shifts?.length ? [] : ["Yopilgan smena yo'q."]),
    { h: "Chiqimlar" }, ...out.map((d) => `${d.category}${d.employees?.name ? ` (${d.employees.name})` : ""}${d.branch_id ?? d.for_branch_id ? ` - ${names.get((d.branch_id ?? d.for_branch_id)!)}` : ""}${d.party ? ` - ${d.party}` : ""}: ${money(Number(d.amount), d.currency)}${d.note ? ` - ${d.note}` : ""}`), ...(out.length ? [] : ["Chiqim yo'q."]),
    { h: "Kirimlar" }, ...inn.map((d) => `${d.category}: ${money(Number(d.amount), d.currency)}${d.note ? ` - ${d.note}` : ""}`), ...(inn.length ? [] : ["Kirim yo'q."]),
    { h: "Filiallardan depozitga qabul" }, ...(docs ?? []).filter((d) => d.receipt_id).map((d) => `${d.note ?? "Filialdan qabul"}: ${money(Number(d.amount), d.currency)}`),
    { h: "Xaridlar" }, `${purch?.length ?? 0} ta hujjat, jami ${so((purch ?? []).reduce((a, p) => a + uzs(Number(p.total), p.currency), 0))}`,
  ];
  return { pdf: await buildPdf("Kunlik hisobot", date, lines), caption: `📊 <b>Kunlik hisobot</b> — ${date}\nSavdo: ${so(total)}, chiqim: ${so(outSum)}` };
}

export async function sendDailyReport() {
  const date = tashkentDate(-1);
  const { pdf, caption } = await dailyReportPdf(date);
  const [chats, { data: links }, { data: owners }, { data: seos }] = await Promise.all([
    channelsFor(["today", "daily_pdf"]), supabaseAdmin.from("telegram_links").select("chat_id,user_id"),
    supabaseAdmin.from("user_roles").select("user_id").eq("role", "super_admin"), supabaseAdmin.from("staff").select("user_id").eq("role", "seo"),
  ]);
  const ok = new Set([...(owners ?? []), ...(seos ?? [])].map((x) => x.user_id));
  const targets = [...chats, ...(links ?? []).filter((l) => ok.has(l.user_id)).map((l) => String(l.chat_id))];
  await Promise.all([...new Set(targets)].map((c) => sendPdf(c, pdf, `Kunlik_hisobot_${date}.pdf`, caption)));
  return targets.length;
}

// ---------- daily product showcase for branch channels ----------
const TEMPLATES: ((p: { name: string; brand: string; price: string; desc: string; branch: string; phone: string }) => string)[] = [
  (p) => `🔥 <b>${p.name}</b>${p.brand}\n\n${p.desc}💰 Narxi: <b>${p.price}</b>\n\n📍 ${p.branch}${p.phone}`,
  (p) => `✨ Bugungi tavsiya!\n\n🛍 <b>${p.name}</b>${p.brand}\n${p.desc}\n💵 Atigi <b>${p.price}</b>\n\n🏪 ${p.branch} filialida sotuvda bor${p.phone}`,
  (p) => `📢 <b>${p.name}</b> do'konimizda!${p.brand}\n\n${p.desc}🏷 Sotuv narxi: <b>${p.price}</b>\n\nKeling, ko'ring, xarid qiling 👇\n📍 ${p.branch}${p.phone}`,
  (p) => `⭐️ Haftaning tanlovi\n\n<b>${p.name}</b>${p.brand}\n\n${p.desc}✅ Narx: <b>${p.price}</b>\n✅ Hozir mavjud\n\n🏬 ${p.branch}${p.phone}`,
  (p) => `🛒 Yangi kun — yangi xarid!\n\n<b>${p.name}</b>${p.brand}\n${p.desc}\n💸 <b>${p.price}</b>\n\n📌 Manzil: ${p.branch}${p.phone}`,
];
const dayNo = () => Math.floor((Date.now() + TZ) / 86400e3);

export async function sendBranchShowcase() {
  const { data: branches } = await supabaseAdmin.from("branches").select("id,name,phone,address").eq("is_central", false);
  let sent = 0;
  for (const [bi, b] of (branches ?? []).entries()) {
    const { data: ch } = await supabaseAdmin.from("telegram_targets").select("chat_id").eq("key", `branch:${b.id}`);
    if (!ch?.length) continue;
    const { data: st } = await supabaseAdmin.from("stock").select("product_id, products(name,brand,description,images,sale_price_uzs)").eq("branch_id", b.id).gt("qty", 0).order("product_id");
    const all = (st ?? []).filter((s) => s.products && Number(s.products.sale_price_uzs) > 0);
    const withImg = all.filter((s) => s.products!.images?.length);
    const pool = withImg.length ? withImg : all;
    if (!pool.length) continue;
    const p = pool[(dayNo() + bi) % pool.length]!.products!;
    const photos: Blob[] = [];
    for (const path of (p.images ?? []).slice(0, 5)) { const { data } = await supabaseAdmin.storage.from("product-images").download(path); if (data) photos.push(data); }
    const caption = TEMPLATES[(dayNo() + bi) % TEMPLATES.length]!({
      name: p.name, brand: p.brand ? `\n🏷 Brend: ${p.brand}` : "", price: so(Number(p.sale_price_uzs)),
      desc: p.description ? `${p.description.slice(0, 600)}\n\n` : "", branch: b.name, phone: `${b.address ? `\n🗺 ${b.address}` : ""}${b.phone ? `\n📞 ${b.phone}` : ""}`,
    });
    for (const c of ch) { await sendPhotos(c.chat_id, photos, caption); sent++; }
  }
  return sent;
}

/** Gross profit of one shift: sales (returns are negative rows) minus their cost. */
export async function shiftProfit(shiftId: string) {
  const { data } = await supabaseAdmin.from("sales").select("total_uzs, sale_costs(cogs_uzs)").eq("shift_id", shiftId);
  let rev = 0, cogs = 0;
  for (const r of data ?? []) { rev += Number(r.total_uzs); const c = r.sale_costs as unknown as { cogs_uzs: number } | { cogs_uzs: number }[] | null; cogs += Number((Array.isArray(c) ? c[0] : c)?.cogs_uzs ?? 0); }
  return { profit: rev - cogs, cogs };
}

/** New online order: text message to the Zinnur branch channels (key branch:<id>). Only for orders created in the last 15 minutes. */
export async function sendWebOrderNotice(orderId: string, customerId: string) {
  const db = supabaseAdmin as any;
  const { data: o } = await db.from("web_orders").select("id,number,customer_id,branch_id,delivery,region,district,address,phone2,note,total_uzs,status,created_at").eq("id", orderId).maybeSingle();
  if (!o || o.customer_id !== customerId || o.status !== "new" || Date.now() - new Date(o.created_at).getTime() > 15 * 60e3) return 0;
  const [{ data: c }, { data: items }, { data: ch }] = await Promise.all([
    db.from("customers").select("name,phone").eq("user_id", customerId).maybeSingle(),
    db.from("web_order_items").select("qty,price_uzs,products(name)").eq("order_id", orderId),
    supabaseAdmin.from("telegram_targets").select("chat_id").eq("key", `branch:${o.branch_id}`),
  ]);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = (items ?? []).map((i: any) => `• ${esc(i.products?.name ?? "")} × ${Number(i.qty)} = ${so(Number(i.qty) * Number(i.price_uzs))}`).join("\n");
  const text = `🛍 <b>Yangi onlayn buyurtma ZN-${String(o.number).padStart(5, "0")}</b>\n👤 ${esc(c?.name ?? "")} · ${esc(c?.phone ?? "")}${o.phone2 ? ` / ${esc(o.phone2)}` : ""}\n${o.delivery === "delivery" ? `🚚 Yetkazish: ${esc([o.region, o.district, o.address].filter(Boolean).join(", "))}` : "🏬 Do'kondan olib ketadi"}${o.note ? `\n💬 ${esc(o.note)}` : ""}\n\n${lines}\n\n💰 Jami: <b>${so(Number(o.total_uzs))}</b> (qabul qilganda naqd)\nERP → "Onlayn zakaz" bo'limida tasdiqlang.`;
  let n = 0;
  for (const t of ch ?? []) { await sendPhotos(t.chat_id, [], text); n++; }
  return n;
}
