import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const MAX_IMAGES = 5;
const W = 1080, H = 1440; // 3:4

/** Center-crops any image to 3:4 and scales it to 1080×1440 JPEG. */
async function toPortrait(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const target = W / H;
  let sw = bmp.width, sh = bmp.height;
  if (sw / sh > target) sw = sh * target; else sh = sw / target;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, W, H);
  return new Promise((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("Rasmni o'qib bo'lmadi"))), "image/jpeg", 0.88));
}

export function useImageUrls(paths: string[]) {
  return useQuery({
    queryKey: ["product-img", paths], enabled: paths.length > 0, staleTime: 50 * 60e3,
    queryFn: async () => {
      const { data } = await supabase.storage.from("product-images").createSignedUrls(paths, 3600);
      return Object.fromEntries((data ?? []).map((d) => [d.path ?? "", d.signedUrl]));
    },
  });
}

export function ProductThumb({ path }: { path?: string | undefined }) {
  const u = useImageUrls(path ? [path] : []).data?.[path ?? ""];
  return <div className="aspect-[3/4] w-10 overflow-hidden rounded-md bg-muted">{u && <img src={u} alt="" className="size-full object-cover" />}</div>;
}

export function ImagesEditor({ value, onChange, onBusy }: { value: string[]; onChange: (v: string[]) => void; onBusy: (b: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => onBusy(busy), [busy, onBusy]);
  const urls = useImageUrls(value).data ?? {};
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files].slice(0, MAX_IMAGES - value.length);
    if (files.length > list.length) toast.error(`Ko'pi bilan ${MAX_IMAGES} ta rasm`);
    setBusy(true);
    const added: string[] = [];
    try {
      for (const f of list) {
        if (!f.type.startsWith("image/")) continue;
        const blob = await toPortrait(f);
        const path = `${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("product-images").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        added.push(path);
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : "Rasm yuklanmadi"); }
    onChange([...value, ...added]);
    setBusy(false);
    if (ref.current) ref.current.value = "";
  };
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {value.map((p, i) => (
          <div key={p} className="relative aspect-[3/4] overflow-hidden rounded-lg border bg-muted">
            {urls[p] && <img src={urls[p]} alt={`Rasm ${i + 1}`} className="size-full object-cover" />}
            {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">Asosiy</span>}
            <button type="button" aria-label="Rasmni olib tashlash" onClick={() => onChange(value.filter((x) => x !== p))} className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"><X className="size-3" /></button>
          </div>
        ))}
        {value.length < MAX_IMAGES && (
          <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted">
            <ImagePlus className="size-5" />{busy ? "Yuklanmoqda…" : "Rasm qo'shish"}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
      <p className="mt-1 text-xs text-muted-foreground">1 tadan {MAX_IMAGES} tagacha rasm. Har biri avtomatik 3:4 nisbatda 1080×1440 piksel qilib saqlanadi. Birinchisi asosiy rasm.</p>
    </div>
  );
}
