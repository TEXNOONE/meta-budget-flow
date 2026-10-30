import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GRAPH = "https://graph.facebook.com/v21.0";
const SCOPES = [
  "ads_read",
  "ads_management",
  "business_management",
  "leads_retrieval",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_ads",
].join(",");

async function getToken(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("meta_connections")
    .select("access_token")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Meta hisobi ulanmagan");
  return data.access_token;
}

async function graph(path: string, token: string, params: Record<string, string> = {}, method = "GET") {
  const url = new URL(GRAPH + path);
  const body = new URLSearchParams({ access_token: token, ...params });
  let res: Response;
  if (method === "GET") {
    body.forEach((v, k) => url.searchParams.set(k, v));
    res = await fetch(url);
  } else {
    res = await fetch(url, { method, body });
  }
  const json = (await res.json()) as any;
  if (!res.ok || json.error) {
    console.error(`Meta API [${res.status}]`, JSON.stringify(json));
    throw new Error(`Meta xatosi: ${json?.error?.message ?? res.status}`);
  }
  return json;
}

const presets = ["today", "yesterday", "last_7d", "last_14d", "last_30d", "this_month", "last_month", "maximum"];
const preset = (p?: string) => (p && presets.includes(p) ? p : "last_7d");
const actId = (id: string) => {
  const clean = String(id).replace(/^act_/, "");
  if (!/^\d+$/.test(clean)) throw new Error("Noto'g'ri hisob ID");
  return "act_" + clean;
};
const numId = (id: string) => {
  if (!/^\d+$/.test(String(id))) throw new Error("Noto'g'ri ID");
  return String(id);
};

function leadsFrom(actions?: { action_type: string; value: string }[]) {
  if (!actions) return 0;
  const a = actions.find((x) =>
    ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"].includes(x.action_type),
  );
  return a ? Number(a.value) : 0;
}

export const getMetaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("meta_connections")
      .select("fb_name, expires_at, created_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    return {
      appConfigured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
      connected: Boolean(data),
      fbName: data?.fb_name ?? null,
      expiresAt: data?.expires_at ?? null,
    };
  });

export const getMetaAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { origin: string }) => {
    const u = new URL(d.origin);
    if (u.protocol !== "https:" && u.hostname !== "localhost") throw new Error("Bad origin");
    return { origin: u.origin };
  })
  .handler(async ({ data, context }) => {
    const appId = process.env.META_APP_ID;
    if (!appId) throw new Error("Meta ilovasi sozlanmagan");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
    const redirectUri = data.origin + "/api/public/meta/callback";
    await supabaseAdmin
      .from("meta_oauth_states")
      .insert({ state, user_id: context.userId, redirect_uri: redirectUri });
    const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
    url.searchParams.set("client_id", appId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", SCOPES);
    return { url: url.toString() };
  });

export const disconnectMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("meta_connections").delete().eq("user_id", context.userId);
    return { ok: true };
  });

export const listAdAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const token = await getToken(context.userId);
    const r = await graph("/me/adaccounts", token, {
      fields: "id,name,account_status,currency,amount_spent,balance,spend_cap",
      limit: "100",
    });
    return (r.data ?? []) as {
      id: string;
      name: string;
      account_status: number;
      currency: string;
      amount_spent: string;
      balance: string;
      spend_cap?: string;
    }[];
  });

export const getAccountInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { accountId: string; datePreset?: string }) => d)
  .handler(async ({ data, context }) => {
    const token = await getToken(context.userId);
    const id = actId(data.accountId);
    const fields = "spend,impressions,clicks,ctr,cpc,cpm,reach,actions";
    const [total, daily] = await Promise.all([
      graph(`/${id}/insights`, token, { fields, date_preset: preset(data.datePreset) }),
      graph(`/${id}/insights`, token, {
        fields: "spend,clicks,actions",
        date_preset: preset(data.datePreset),
        time_increment: "1",
        limit: "100",
      }),
    ]);
    const t = total.data?.[0] ?? {};
    const leads = leadsFrom(t.actions);
    return {
      spend: Number(t.spend ?? 0),
      impressions: Number(t.impressions ?? 0),
      clicks: Number(t.clicks ?? 0),
      reach: Number(t.reach ?? 0),
      ctr: Number(t.ctr ?? 0),
      cpc: Number(t.cpc ?? 0),
      cpm: Number(t.cpm ?? 0),
      leads,
      cpl: leads ? Number(t.spend ?? 0) / leads : 0,
      daily: (daily.data ?? []).map((d: any) => ({
        date: d.date_start as string,
        spend: Number(d.spend ?? 0),
        clicks: Number(d.clicks ?? 0),
        leads: leadsFrom(d.actions),
      })),
    };
  });

export const listCampaigns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { accountId: string; datePreset?: string }) => d)
  .handler(async ({ data, context }) => {
    const token = await getToken(context.userId);
    const r = await graph(`/${actId(data.accountId)}/campaigns`, token, {
      fields: `id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(${preset(data.datePreset)}){spend,impressions,clicks,ctr,cpc,actions}`,
      limit: "100",
    });
    return (r.data ?? []).map((c: any) => {
      const i = c.insights?.data?.[0] ?? {};
      const leads = leadsFrom(i.actions);
      const spend = Number(i.spend ?? 0);
      return {
        id: c.id as string,
        name: c.name as string,
        status: c.status as string,
        effectiveStatus: c.effective_status as string,
        objective: c.objective as string,
        dailyBudget: c.daily_budget ? Number(c.daily_budget) / 100 : null,
        lifetimeBudget: c.lifetime_budget ? Number(c.lifetime_budget) / 100 : null,
        spend,
        impressions: Number(i.impressions ?? 0),
        clicks: Number(i.clicks ?? 0),
        ctr: Number(i.ctr ?? 0),
        cpc: Number(i.cpc ?? 0),
        leads,
        cpl: leads ? spend / leads : 0,
      };
    });
  });

export const listAdsets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { campaignId: string; datePreset?: string }) => d)
  .handler(async ({ data, context }) => {
    const token = await getToken(context.userId);
    const r = await graph(`/${numId(data.campaignId)}/adsets`, token, {
      fields: `id,name,status,daily_budget,lifetime_budget,insights.date_preset(${preset(data.datePreset)}){spend,clicks,actions}`,
      limit: "100",
    });
    return (r.data ?? []).map((a: any) => {
      const i = a.insights?.data?.[0] ?? {};
      const leads = leadsFrom(i.actions);
      const spend = Number(i.spend ?? 0);
      return {
        id: a.id as string,
        name: a.name as string,
        status: a.status as string,
        dailyBudget: a.daily_budget ? Number(a.daily_budget) / 100 : null,
        lifetimeBudget: a.lifetime_budget ? Number(a.lifetime_budget) / 100 : null,
        spend,
        clicks: Number(i.clicks ?? 0),
        leads,
        cpl: leads ? spend / leads : 0,
      };
    });
  });

export const updateMetaObject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; status?: "ACTIVE" | "PAUSED"; dailyBudget?: number }) => {
    if (d.status && !["ACTIVE", "PAUSED"].includes(d.status)) throw new Error("Bad status");
    if (d.dailyBudget !== undefined && !(d.dailyBudget > 0 && d.dailyBudget < 1_000_000))
      throw new Error("Byudjet noto'g'ri");
    return d;
  })
  .handler(async ({ data, context }) => {
    const token = await getToken(context.userId);
    const params: Record<string, string> = {};
    if (data.status) params.status = data.status;
    if (data.dailyBudget !== undefined) params.daily_budget = String(Math.round(data.dailyBudget * 100));
    await graph(`/${numId(data.id)}`, token, params, "POST");
    return { ok: true };
  });

export const importMetaLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const token = await getToken(context.userId);
    const pages = await graph("/me/accounts", token, { fields: "id,name,access_token", limit: "50" });
    const rows: any[] = [];
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    for (const p of pages.data ?? []) {
      let forms: any;
      try {
        forms = await graph(`/${p.id}/leadgen_forms`, p.access_token, { fields: "id,name", limit: "50" });
      } catch {
        continue;
      }
      for (const f of forms.data ?? []) {
        const leads = await graph(`/${f.id}/leads`, p.access_token, {
          fields: "id,created_time,field_data,campaign_name,ad_name",
          filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]),
          limit: "200",
        }).catch(() => ({ data: [] }));
        for (const l of leads.data ?? []) {
          const fd: Record<string, string> = {};
          for (const x of l.field_data ?? []) fd[x.name] = x.values?.[0] ?? "";
          rows.push({
            user_id: context.userId,
            meta_lead_id: l.id,
            name: fd.full_name || fd.first_name || fd.name || "Meta lid",
            phone: fd.phone_number || fd.phone || null,
            email: fd.email || null,
            source: "meta",
            campaign: l.campaign_name || f.name,
            created_at: l.created_time,
          });
        }
      }
    }
    if (rows.length) {
      const { error } = await context.supabase
        .from("leads")
        .upsert(rows, { onConflict: "user_id,meta_lead_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
    return { imported: rows.length };
  });
