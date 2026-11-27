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

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ id: "", name: "", phone: "", notes: "" });
  const list = useQuery({
    queryKey: ["suppliers", me?.isOwner],
    enabled: !!me?.isMgr,
    queryFn: async () => {
      if (me?.isOwner) return ((await supabase.from("suppliers").select("*").order("name")).data ?? []).map((s) => ({ ...s, full: true }));
      return ((await supabase.rpc("supplier_names")).data ?? []).map((s) => ({ ...s, phone: null, notes: null, full: false }));
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Nomini kiriting");
      const row = { name: f.name.trim(), phone: f.phone || null, notes: f.notes || null };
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
    <AppShell title="Ta'minotchilar" roles={["owner", "seo"]} actions={<Button variant="hero" onClick={() => { setF({ id: "", name: "", phone: "", notes: "" }); setOpen(true); }}><Plus /> Ta'minotchi qo'shish</Button>}>
      {!me?.isOwner && <p className="mb-4 text-sm text-muted-foreground">Siz ta'minotchilarning faqat nomini ko'rasiz.</p>}
      <Table head={me?.isOwner ? ["Nomi", "Telefon", "Izoh", ""] : ["Nomi"]} empty={rows.length === 0}>
        {rows.map((s) => (
          <tr key={s.id} className="border-t">
            <td className="p-3 font-semibold">{s.name}</td>
            {me?.isOwner && <>
              <td className="p-3">{s.phone ?? "—"}</td>
              <td className="p-3 text-xs text-muted-foreground">{s.notes ?? "—"}</td>
              <td className="p-3 whitespace-nowrap text-right">
                <Button size="sm" variant="ghost" onClick={() => { setF({ id: s.id, name: s.name, phone: s.phone ?? "", notes: s.notes ?? "" }); setOpen(true); }}>Tahrirlash</Button>
                <Button size="icon" variant="ghost" onClick={() => confirm("O'chirilsinmi?") && del.mutate(s.id)}><Trash2 /></Button>
              </td>
            </>}
          </tr>
        ))}
      </Table>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{f.id ? "Ta'minotchini tahrirlash" : "Yangi ta'minotchi"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nomi</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Telefon</Label><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div><Label>Izoh</Label><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
