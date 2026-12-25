import { useEffect, useRef, useState } from "react";

/** Live barcode reading with the phone camera. The same code is reported again only after a short pause. */
export function BarcodeCamera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef(onCode);
  const [err, setErr] = useState("");
  useEffect(() => { cb.current = onCode; }, [onCode]);
  useEffect(() => {
    let stop: (() => void) | undefined, dead = false, last = "", at = 0;
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (dead || !video.current) return;
        const c = await new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 250 }).decodeFromConstraints({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } }, video.current, (r) => {
          if (!r || dead) return;
          const code = r.getText(), now = Date.now();
          const again = code === last && now - at < 1500;
          last = code; at = now; // the pause restarts while the code stays in view, so one look is one piece
          if (!again) cb.current(code);
        });
        if (dead) c.stop(); else stop = () => c.stop();
      } catch (e) {
        const n = (e as { name?: string }).name;
        if (!dead) setErr(n === "NotAllowedError" ? "Kameraga ruxsat berilmagan. Brauzer sozlamalarida shu saytga kamerani yoqing." : n === "NotFoundError" ? "Bu qurilmada kamera topilmadi." : "Kamera ochilmadi. Shtrix kodni yozib qidiring.");
      }
    })();
    return () => { dead = true; stop?.(); };
  }, []);
  if (err) return <p className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive">{err}</p>;
  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline className="h-44 w-full object-cover sm:h-64" />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 bg-red-500/80" />
      <p className="absolute inset-x-0 bottom-1 text-center text-xs text-white">Shtrix kodni qizil chiziqqa to'g'rilang</p>
    </div>
  );
}
