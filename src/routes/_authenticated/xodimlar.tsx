import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { BranchPick, Pick, Table, errMsg } from "@/components/erp";
import { ROLE_LABELS, STAFF_ROLES, type StaffRole } from "@/lib/erp";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/xodimlar")({
  head: () => ({ meta: [{ title: "Xodimlar va rollar — MTG" }, { name: "description", content: "Xodimlarga lavozim va filial tayinlash." }] }),
  component: Page,
});

function Page() {
  const me = useMe().data;
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ["profiles"], enabled: !!me?.isOwner, queryFn: async () => (await supabase.from("profiles").select("id, email, full_name, created_at").order("created_at")).data ?? [] });
  const staff = useQuery({ queryKey: ["staff"], enabled: !!me?.isOwner, queryFn: async () => (await supabase.from("staff").select("*")).data ?? [] });
  const [edit, setEdit] = useState<Record<string, { role: string; branch: string }>>({});
  const save = useMutation({
    mutationFn: async (uid: string) => {
      const v = edit[uid]; if (!v?.role) throw new Error("Lavozimni tanlang");
      const row = { role: v.role as StaffRole, branch_id: v.branch || null };
      const ex = (staff.data ?? []).find((s) => s.user_id === uid);
      const { error } = ex ? await supabase.from("staff").update(row).eq("user_id", uid) : await supabase.from("staff").insert({ ...row, user_id: uid });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff"] }); toast.success("Lavozim saqlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: async (uid: string) => { const { error } = await supabase.from("staff").delete().eq("user_id", uid); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff"] }); toast.success("Lavozim olib tashlandi"); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const rows = (users.data ?? []).filter((u) => u.id !== me?.id);
  return (
    <AppShell title="Xodimlar va rollar" roles={["owner"]}>
      <p className="mb-4 text-sm text-muted-foreground">Xodim avval saytda ro'yxatdan o'tadi, so'ng shu yerda unga lavozim va filial tayinlaysiz. Har bir xodim faqat o'z lavozimiga tegishli bo'limlarni ko'radi.</p>
      <Table head={["Xodim", "Lavozim", "Filial", ""]} empty={rows.length === 0}>
        {rows.map((u) => {
          const s = (staff.data ?? []).find((x) => x.user_id === u.id);
          const v = edit[u.id] ?? { role: s?.role ?? "", branch: s?.branch_id ?? "" };
          const set = (k: "role" | "branch", val: string) => setEdit({ ...edit, [u.id]: { ...v, [k]: val } });
          return (
            <tr key={u.id} className="border-t">
              <td className="p-3"><p className="font-semibold">{u.full_name ?? "—"}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
              <td className="p-3"><Pick value={v.role} onChange={(x) => set("role", x)} options={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} placeholder="Lavozim yo'q" className="w-52" /></td>
              <td className="p-3"><BranchPick value={v.branch} onChange={(x) => set("branch", x)} /></td>
              <td className="p-3 whitespace-nowrap">
                <Button size="sm" variant="ink" disabled={!edit[u.id]} onClick={() => save.mutate(u.id)}>Saqlash</Button>
                {s && <Button size="sm" variant="ghost" onClick={() => confirm("Lavozim olib tashlansinmi?") && remove.mutate(u.id)}>Olib tashlash</Button>}
              </td>
            </tr>
          );
        })}
      </Table>
    </AppShell>
  );
}
