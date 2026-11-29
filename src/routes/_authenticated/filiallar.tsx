import { BranchTelegram } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Table, errMsg, useBranches, useStock } from "@/components/erp";
import { fmtNum, fmtUZS } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/filiallar")({
  head: () => ({ meta: [{ title: "Filiallar — MTG" }, { name: "description", content: "Filiallar va ulardagi tovar qoldiqlari." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const branches = useBranches();
  const [sel, setSel] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [addr, setAddr] = useState<string | null>(null);
  const all = branches.data ?? [];
  const visible = me?.isMgr || me?.role === "warehouse" || me?.role === "accountant" ? all : all.filter((b) => b.id === me?.branchId || b.is_central);
  useEffect(() => { if (!sel && visible[0]) setSel(me?.branchId ?? visible[0].id); }, [visible, sel, me?.branchId]);
  const stock = useStock(sel);
  const add = useMutation({
    mutationFn: async () => { if (!name.trim()) throw new Error("Nomini kiriting"); const { error } = await supabase.from("branches").insert({ name: name.trim() }); if (error) throw error; },
    onSuccess: () => { setName(""); qc.invalidateQueries({ queryKey: ["branches"] }); toast.success("Filial qo'shildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("branches").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches"] }),
    onError: (e) => toast.error("O'chirib bo'lmadi: filialda hujjatlar bor. " + errMsg(e)),
  });
  const savePhone = useMutation({
    mutationFn: async () => { const { error } = await supabase.from("branches").update({ phone: (phone ?? cur?.phone ?? "").trim() || null, address: (addr ?? cur?.address ?? "").trim() || null }).eq("id", sel); if (error) throw error; },
    onSuccess: () => { setPhone(null); setAddr(null); qc.invalidateQueries({ queryKey: ["branches"] }); toast.success("Filial ma'lumotlari saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cur = all.find((b) => b.id === sel);
  const rows = (stock.data ?? []).filter((s) => Number(s.qty) !== 0);
  return (
    <AppShell title="Filiallar" actions={me?.isMgr && <div className="flex gap-2"><Input placeholder="Yangi filial nomi" value={name} onChange={(e) => setName(e.target.value)} className="w-56" /><Button variant="hero" onClick={() => add.mutate()}><Plus /> Qo'shish</Button></div>}>
      <div className="mb-6 flex flex-wrap gap-2">
        {visible.map((b) => (
          <div key={b.id} className={`flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-semibold transition ${sel === b.id ? "bg-ink text-ink-foreground" : "bg-card"}`}>
            <button onClick={() => { setSel(b.id); setPhone(null); setAddr(null); }}>{b.name}{b.is_central && " ★"}</button>
            {me?.isOwner && !b.is_central && <button aria-label="O'chirish" onClick={() => confirm(`${b.name} o'chirilsinmi?`) && del.mutate(b.id)} className="opacity-60 hover:opacity-100"><Trash2 className="size-3.5" /></button>}
          </div>
        ))}
      </div>
      {me?.isOwner && cur && !cur.is_central && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{cur.name}:</span>
          <Input className="w-52" aria-label="Filial telefoni" placeholder="Telefon: +998 90 123 45 67" value={phone ?? cur.phone ?? ""} onChange={(e) => setPhone(e.target.value)} />
          <Input className="w-72" aria-label="Filial manzili" placeholder="Manzil: Qo'qon sh., Turkiston ko'chasi 12" value={addr ?? cur.address ?? ""} onChange={(e) => setAddr(e.target.value)} />
          <Button size="sm" variant="ink" disabled={(phone === null && addr === null) || savePhone.isPending} onClick={() => savePhone.mutate()}>Saqlash</Button>
          <span className="text-xs text-muted-foreground">Telegram kanalidagi tovar e'lonlarida ko'rsatiladi.</span>
        </div>
      )}
      {cur && !cur.is_central && <div className="mb-4"><BranchTelegram branchId={cur.id} name={cur.name} /></div>}
      <Table head={["Tovar", "Soni", "Sotuv narxi"]} empty={rows.length === 0}>
        {rows.map((s) => <tr key={s.product_id} className="border-t"><td className="p-3 font-semibold">{s.products?.name}</td><td className="p-3">{fmtNum(Number(s.qty))} {s.products?.unit}</td><td className="p-3">{fmtUZS(Number(s.products?.sale_price_uzs ?? 0))}</td></tr>)}
      </Table>
    </AppShell>
  );
}
