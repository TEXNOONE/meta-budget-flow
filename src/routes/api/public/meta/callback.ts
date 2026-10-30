import { createFileRoute } from "@tanstack/react-router";

const GRAPH = "https://graph.facebook.com/v21.0";

export const Route = createFileRoute("/api/public/meta/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const back = (q: string) =>
          new Response(null, { status: 302, headers: { Location: `/meta?${q}` } });
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return back("error=" + encodeURIComponent(url.searchParams.get("error_description") ?? "bekor qilindi"));

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: st } = await supabaseAdmin
          .from("meta_oauth_states")
          .select("*")
          .eq("state", state)
          .maybeSingle();
        if (!st) return back("error=state");
        await supabaseAdmin.from("meta_oauth_states").delete().eq("state", state);
        if (Date.now() - new Date(st.created_at).getTime() > 15 * 60 * 1000) return back("error=expired");

        const appId = process.env["META_APP_ID"]!;
        const secret = process.env["META_APP_SECRET"]!;
        const t1 = new URL(GRAPH + "/oauth/access_token");
        t1.searchParams.set("client_id", appId);
        t1.searchParams.set("client_secret", secret);
        t1.searchParams.set("redirect_uri", st.redirect_uri);
        t1.searchParams.set("code", code);
        const r1 = await fetch(t1);
        const j1 = (await r1.json()) as any;
        if (!r1.ok || !j1.access_token) {
          console.error("Meta token exchange failed", r1.status, JSON.stringify(j1));
          return back("error=" + encodeURIComponent(j1?.error?.message ?? "token"));
        }

        const t2 = new URL(GRAPH + "/oauth/access_token");
        t2.searchParams.set("grant_type", "fb_exchange_token");
        t2.searchParams.set("client_id", appId);
        t2.searchParams.set("client_secret", secret);
        t2.searchParams.set("fb_exchange_token", j1.access_token);
        const j2 = (await (await fetch(t2)).json()) as any;
        const token = j2.access_token ?? j1.access_token;
        const expiresIn = Number(j2.expires_in ?? j1.expires_in ?? 0);

        const me = (await (await fetch(`${GRAPH}/me?fields=id,name&access_token=${token}`)).json()) as any;
        await supabaseAdmin.from("meta_connections").upsert({
          user_id: st.user_id,
          access_token: token,
          fb_user_id: me.id ?? null,
          fb_name: me.name ?? null,
          expires_at: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
        });
        return back("connected=1");
      },
    },
  },
});
