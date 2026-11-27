import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Table, errMsg } from "@/components/erp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/taminotchilar")({
  head: () => ({ meta: [{ title: "Ta'minotchilar — MTG" }, { name: "description", content: "Tovar yetkazib beruvchilar ro'yxati." }] }),
  component: Page,
});

const BLANK = { id: "", name: "", contact_person: "", phone: "", email: "", address: "", inn: "", bank_account: "", payment_terms: "", notes: "" };
const FIELDS: { k: Exclude<keyof typeof BLANK, "id" | "name" | "notes">; label: string; ph?: string }[] = [
  { k: "contact_person", label: "Mas'ul shaxs" }, { k: "phone", label: "Telefon", ph: "+998 90 123 45 67" }, { k: "email", label: "Email" },
  { k: "inn", label: "STIR (INN)" }, { k: "address", label: "Manzil" }, { k: "bank_account", label: "Bank hisob raqami" },
  { k: "payment_terms", label: "To'lov shartlari", ph: "Masalan: 50% oldindan, 30 kun muddat" },
];

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(BLANK);
  const list = useQuery({
    queryKey: ["suppliers", me?.isOwner],
    enabled: !!me?.isMgr,
    queryFn: async () => {
      if (me?.isOwner) return ((await supabase.from("suppliers").select("*").order("name")).data ?? []).map((s) => ({ ...s, full: true }));
      return ((await supabase.rpc("supplier_names")).data ?? []).map((s) => ({ ...s, phone: null, notes: null, contact_person: null, email: null, address: null, inn: null, bank_account: null, payment_terms: null, full: false }));
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Nomini kiriting");
      if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Email noto'g'ri");
      if (f.inn && !/^\d{9}$/.test(f.inn)) throw new Error("STIR 9 ta raqamdan iborat bo'lsin");
      const n = (v: string) => v.trim() || null;
      const row = { name: f.name.trim(), contact_person: n(f.contact_person), phone: n(f.phone), email: n(f.email), address: n(f.address), inn: n(f.inn), bank_account: n(f.bank_account), payment_terms: n(f.payment_terms), notes: n(f.notes) };
      const { error } = f.id ? await supabase.from("suppliers").update(row).eq("id", f.id) : await supabase.from("suppliers").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["suppliers"] }); setOpen(false); toast.success("Saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("suppliers").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suppliers"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = list.data ?? [];
  return (
    <AppShell title="Ta'minotchilar" roles={["owner", "seo"]} actions={<Button variant="hero" onClick={() => { setF(BLANK); setOpen(true); }}><Plus /> Ta'minotchi qo'shish</Button>}>
      {!me?.isOwner && <p className="mb-4 text-sm text-muted-foreground">Siz ta'minotchilarning faqat nomini ko'rasiz.</p>}
      <Table head={me?.isOwner ? ["Nomi", "Aloqa", "Rekvizitlar", "To'lov shartlari", ""] : ["Nomi"]} empty={rows.length === 0}>
        {rows.map((s) => (
          <tr key={s.id} className="border-t">
            <td className="p-3 font-semibold">{s.name}</td>
            {me?.isOwner && <>
              <td className="p-3 text-sm">{s.contact_person && <p className="font-medium">{s.contact_person}</p>}<p>{s.phone ?? "—"}</p>{s.email && <p className="text-xs text-muted-foreground">{s.email}</p>}</td>
              <td className="p-3 text-xs text-muted-foreground">{s.inn && <p>STIR: {s.inn}</p>}{s.bank_account && <p>H/r: {s.bank_account}</p>}{s.address && <p>{s.address}</p>}{!s.inn && !s.bank_account && !s.address && "—"}</td>
              <td className="p-3 text-xs">{s.payment_terms ?? "—"}{s.notes && <p className="text-muted-foreground">{s.notes}</p>}</td>
              <td className="p-3 whitespace-nowrap text-right">
                <Button size="sm" variant="ghost" onClick={() => { setF({ ...BLANK, ...Object.fromEntries(Object.entries(s).filter(([k]) => k in BLANK).map(([k, v]) => [k, v ?? ""])), id: s.id, name: s.name }); setOpen(true); }}>Tahrirlash</Button>
                <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(s.id)}><Trash2 /></Button>
              </td>
            </>}
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{f.id ? "Ta'minotchini tahrirlash" : "Yangi ta'minotchi"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Kompaniya nomi</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map((x) => <div key={x.k} className={x.k === "payment_terms" || x.k === "address" ? "sm:col-span-2" : ""}><Label>{x.label}</Label><Input value={f[x.k]} placeholder={x.ph} onChange={(e) => setF({ ...f, [x.k]: e.target.value })} /></div>)}
            </div>
            <div><Label>Izoh</Label><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
