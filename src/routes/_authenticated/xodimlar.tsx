import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { PayrollSheet } from "@/components/PayrollSheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BranchPick, Pick, Table, errMsg } from "@/components/erp";
import { ROLE_LABELS, STAFF_ROLES, type StaffRole } from "@/lib/erp";
import { createStaff, deleteStaff, listStaff, updatePhone, updateStaff } from "@/lib/staff.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/xodimlar")({
  head: () => ({ meta: [{ title: "Xodimlar va rollar — MTG" }, { name: "description", content: "Xodim qo'shish, lavozim va filial tayinlash." }] }),
  component: Page,
});

const blank = { name: "", email: "", phone: "", role: "", branch: "" };
function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const listFn = useServerFn(listStaff);
  const createFn = useServerFn(createStaff);
  const updateFn = useServerFn(updateStaff);
  const deleteFn = useServerFn(deleteStaff);
  const list = useQuery({ queryKey: ["staff-list"], enabled: !!me?.isOwner, refetchInterval: 60_000, queryFn: () => listFn() });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [edit, setEdit] = useState<Record<string, { phone: string; role: string; branch: string }>>({});
  const refresh = () => { qc.invalidateQueries({ queryKey: ["staff-list"] }); qc.invalidateQueries({ queryKey: ["employees"] }); };
  const add = useMutation({
    mutationFn: async () => {
      if (!f.role) throw new Error("Lavozimni tanlang");
      await createFn({ data: { name: f.name, email: f.email, phone: f.phone, role: f.role as StaffRole, branchId: f.branch || null } });
    },
    onSuccess: () => { refresh(); setOpen(false); setF(blank); toast.success("Xodim qo'shildi. Endi u «Birinchi kirish» orqali o'ziga parol o'rnatadi."); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const save = useMutation({
    mutationFn: async (uid: string) => {
      const v = edit[uid]!;
      if (!v.role) throw new Error("Lavozimni tanlang");
      await updateFn({ data: { userId: uid, phone: v.phone, role: v.role as StaffRole, branchId: v.branch || null } });
    },
    onSuccess: (_, uid) => { refresh(); setEdit(({ [uid]: _x, ...rest }) => rest); toast.success("Saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (uid: string) => deleteFn({ data: { userId: uid } }),
    onSuccess: () => { refresh(); toast.success("Xodim o'chirildi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const phoneFn = useServerFn(updatePhone);
  const savePhone = useMutation({
    mutationFn: (x: { uid: string; phone: string }) => phoneFn({ data: { userId: x.uid, phone: x.phone } }),
    onSuccess: (_r, x) => { const { [x.uid]: _, ...rest } = edit; setEdit(rest); qc.invalidateQueries(); toast.success("Telefon saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = [...(list.data ?? [])].sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
  return (
    <AppShell title="Xodimlar va rollar" roles={["owner"]} actions={<Button variant="hero" onClick={() => setOpen(true)}><Plus /> Xodim qo'shish</Button>}>
      <Tabs defaultValue="staff">
      <TabsList className="mb-4"><TabsTrigger value="staff">Xodimlar va rollar</TabsTrigger><TabsTrigger value="pay">Ish haqi tabeli</TabsTrigger></TabsList>
      <TabsContent value="pay"><PayrollSheet embedded /></TabsContent>
      <TabsContent value="staff">
      <p className="mb-4 text-sm text-muted-foreground">Tizimga faqat siz qo'shgan xodimlar kira oladi. Xodim «Birinchi kirish» bo'limida shu email va telefon raqamini kiritib, o'ziga parol o'rnatadi.</p>
      <Table head={["Xodim", "Telefon", "Lavozim", "Filial", "Holat", "Oxirgi kirish", ""]} empty={rows.length === 0}>
        {rows.map((u) => {
          const v = edit[u.id] ?? { phone: u.phone ?? "", role: u.role ?? "", branch: u.branch_id ?? "" };
          const set = (k: keyof typeof v, val: string) => setEdit({ ...edit, [u.id]: { ...v, [k]: val } });
          if (u.isOwner) return (
            <tr key={u.id} className="border-t bg-primary-soft/40">
              <td className="p-3"><p className="font-semibold">{u.full_name ?? "—"}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
              <td className="p-3"><div className="flex gap-2"><Input className="h-9 w-44" value={v.phone} placeholder="+998…" onChange={(e) => set("phone", e.target.value)} /><Button size="sm" variant="ink" disabled={!edit[u.id] || savePhone.isPending} onClick={() => savePhone.mutate({ uid: u.id, phone: v.phone })}>Saqlash</Button></div></td>
              <td className="p-3 font-semibold text-primary">Tashkilot egasi</td>
              <td className="p-3 text-xs">Barcha filiallar</td>
              <td className="p-3 text-xs">Faol</td>
              <td className="p-3 text-xs"><Seen at={u.last_seen_at} /></td>
              <td className="p-3 text-xs text-muted-foreground">Faqat telefon o'zgaradi</td>
            </tr>
          );
          return (
            <tr key={u.id} className="border-t">
              <td className="p-3"><p className="font-semibold">{u.full_name ?? "—"}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
              <td className="p-3"><Input className="h-9 w-44" value={v.phone} placeholder="+998…" onChange={(e) => set("phone", e.target.value)} /></td>
              <td className="p-3"><Pick value={v.role} onChange={(x) => set("role", x)} options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} placeholder="Lavozim yo'q" className="w-48" /></td>
              <td className="p-3">{v.role === "seo" ? <span className="text-xs text-muted-foreground">Barcha filiallar va markaziy ombor</span> : <BranchPick value={v.branch} onChange={(x) => set("branch", x)} className="w-44" />}</td>
              <td className="p-3 text-xs"><span className="font-semibold text-emerald-600">Faol</span>{!u.activated && <span className="block text-[11px] text-muted-foreground">«Birinchi kirish»da parol o'rnatadi</span>}</td>
              <td className="p-3 text-xs"><Seen at={u.last_seen_at} /></td>
              <td className="p-3 whitespace-nowrap">
                <Button size="sm" variant="ink" disabled={!edit[u.id] || save.isPending} onClick={() => save.mutate(u.id)}>Saqlash</Button>
                <Button size="icon" variant="ghost" aria-label="O'chirish" onClick={() => confirm(`${u.email} butunlay o'chirilsinmi?`) && del.mutate(u.id)}><Trash2 /></Button>
              </td>
            </tr>
          );
        })}
      </Table>
      </TabsContent>
      </Tabs>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yangi xodim</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label>Ism familiya</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div><Label>Telefon raqami</Label><Input type="tel" placeholder="+998 90 123 45 67" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div><Label>Lavozim</Label><Pick value={f.role} onChange={(v) => setF({ ...f, role: v })} options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} className="w-full" /></div>
            {f.role !== "seo" && <div><Label>Filial</Label><BranchPick value={f.branch} onChange={(v) => setF({ ...f, branch: v })} className="w-full" /></div>}
          </div>
          <DialogFooter><Button variant="hero" disabled={add.isPending} onClick={() => add.mutate()}>Qo'shish</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function ago(ms: number) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${Math.max(m, 1)} daqiqa oldin`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return `${Math.floor(h / 24)} kun oldin`;
}
function Seen({ at }: { at?: string | null }) {
  if (!at) return <span className="text-muted-foreground">Hali kirmagan</span>;
  const diff = Date.now() - new Date(at).getTime();
  const online = diff < 2.5 * 60000;
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${online ? "animate-pulse bg-emerald-500" : "bg-destructive"}`} />
      {online ? <span className="font-semibold text-emerald-600">Onlayn</span> : <span>Chiqib ketgan · {ago(diff)}</span>}
    </span>
  );
}
