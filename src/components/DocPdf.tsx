import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { getDocPdf } from "@/lib/telegram.functions";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/components/erp";

type Kind = "sale" | "purchase" | "cash_doc" | "transfer" | "inventory" | "shift";

/** Print / download buttons for a saved document's PDF. */
export function DocPdf({ kind, id }: { kind: Kind; id: string }) {
  const fn = useServerFn(getDocPdf);
  const [busy, setBusy] = useState(false);
  const run = async (print: boolean) => {
    const w = print ? window.open("", "_blank") : null;
    setBusy(true);
    try {
      const r = await fn({ data: { kind, id } });
      const bin = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bin], { type: "application/pdf" }));
      if (w) w.location.href = url;
      else { const a = document.createElement("a"); a.href = url; a.download = r.filename; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { w?.close(); toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <span className="inline-flex">
      <Button size="icon" variant="ghost" aria-label="Pechat qilish" title="Pechat qilish" disabled={busy} onClick={() => run(true)}><Printer /></Button>
      <Button size="icon" variant="ghost" aria-label="PDF yuklab olish" title="PDF yuklab olish" disabled={busy} onClick={() => run(false)}><Download /></Button>
    </span>
  );
}
