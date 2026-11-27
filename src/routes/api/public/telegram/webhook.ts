import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { checkSecret, handleUpdate } = await import("@/lib/telegram.server");
        if (!(await checkSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? ""))) return new Response("Unauthorized", { status: 401 });
        try { await handleUpdate(await request.json()); } catch (e) { console.error("telegram webhook", e); }
        return Response.json({ ok: true });
      },
    },
  },
});
