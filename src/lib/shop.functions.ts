import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { allRows } from "./all-rows";
import { customerEmail, normalizePhone } from "./phone";

export type ShopProduct = { id: string; name: string; brand: string | null; description: string | null; price: number; unit: string; qty: number; images: string[] };
export type ShopCatalog = { shop: { name: string; phone: string | null; address: string | null } | null; products: ShopProduct[] };

let cache: { at: number; data: ShopCatalog } | null = null;

export const shopCatalog = createServerFn({ method: "GET" }).handler(async (): Promise<ShopCatalog> => {
  if (cache && Date.now() - cache.at < 30_000) return cache.data;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data: bid, error } = await db.rpc("zinnur_branch");
  if (error) throw new Error("Do'kon ma'lumoti yuklanmadi");
  if (!bid) return { shop: null, products: [] };
  const [{ data: b }, st] = await Promise.all([
    db.from("branches").select("name,phone,address").eq("id", bid).maybeSingle(),
    allRows<any>((x, y) => db.from("stock").select("qty, products(id,name,brand,description,unit,sale_price_uzs,images)").eq("branch_id", bid).gt("qty", 0).order("product_id").range(x, y)),
  ]);
  const rows = st.filter((s) => s.products && Number(s.products.sale_price_uzs) > 0);
  const paths = [...new Set(rows.flatMap((s) => (s.products.images ?? []) as string[]))];
  const urlOf = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabaseAdmin.storage.from("product-images").createSignedUrls(paths, 6 * 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlOf.set(s.path, s.signedUrl);
  }
  const products: ShopProduct[] = rows.map((s) => ({
    id: s.products.id, name: s.products.name, brand: s.products.brand ?? null, description: s.products.description ?? null,
    price: Number(s.products.sale_price_uzs), unit: s.products.unit ?? "dona", qty: Number(s.qty),
    images: ((s.products.images ?? []) as string[]).map((p) => urlOf.get(p)).filter((u): u is string => !!u),
  })).sort((a, b2) => a.name.localeCompare(b2.name));
  const data = { shop: { name: "Zinnur", phone: b?.phone ?? null, address: b?.address ?? null }, products };
  cache = { at: Date.now(), data };
  return data;
});

export const registerCustomer = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    name: z.string().trim().min(2, "Ismingizni kiriting").max(80),
    phone: z.string().max(30),
    password: z.string().min(6, "Parol kamida 6 ta belgi").max(72),
  }).parse(d))
  .handler(async ({ data }) => {
    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("Telefon raqami noto'g'ri");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: dup } = await db.from("customers").select("user_id").eq("phone", phone).maybeSingle();
    if (dup) throw new Error("Bu raqam ro'yxatdan o'tgan. Kirish tugmasini bosing");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: customerEmail(phone), password: data.password, email_confirm: true, user_metadata: { full_name: data.name } });
    if (error || !u.user) {
      console.error("registerCustomer createUser", error);
      throw new Error(error?.message.includes("already") ? "Bu raqam ro'yxatdan o'tgan. Kirish tugmasini bosing" : `Ro'yxatdan o'tib bo'lmadi (${error?.message ?? "auth"})`);
    }
    const { error: e2 } = await db.from("customers").insert({ user_id: u.user.id, name: data.name, phone });
    if (e2) { console.error("registerCustomer insert", e2); await supabaseAdmin.auth.admin.deleteUser(u.user.id); throw new Error(`Ro'yxatdan o'tib bo'lmadi (${e2.message})`); }
    return { email: customerEmail(phone) };
  });

export const notifyWebOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { sendWebOrderNotice } = await import("./telegram-events.server");
    try { await sendWebOrderNotice(data.id, context.userId); } catch (e) { console.error("web order notice", e); }
    return { ok: true };
  });

/** True when the request came in on the shop's own host (zinnur.<domain>), so "/" can open the shop instead of the ERP landing page. */
export const isShopHost = createServerFn({ method: "GET" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const h = getRequest().headers;
  return (h.get("x-forwarded-host") ?? h.get("host") ?? "").toLowerCase().startsWith("zinnur.");
});
