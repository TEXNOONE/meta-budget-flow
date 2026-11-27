import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/telegram/cron")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const body = (await request.json().catch(() => ({}))) as { kind?: string };
        const m = await import("@/lib/telegram-events.server");
        if (body.kind === "daily") return Response.json({ sent: await m.sendDailyReport() });
        if (body.kind === "showcase") return Response.json({ sent: await m.sendBranchShowcase() });
        return Response.json({ error: "unknown kind" }, { status: 400 });
      },
    },
  },
});
