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
