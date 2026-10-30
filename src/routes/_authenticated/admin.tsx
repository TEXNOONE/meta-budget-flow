import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, Stat, useMe } from "@/components/AppShell";
import { adminDeleteUser, adminListUsers } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Super admin — Targetly" }] }),
  component: Admin,
});

function Admin() {
  const me = useMe();
  const qc = useQueryClient();
  const listFn = useServerFn(adminListUsers);
  const delFn = useServerFn(adminDeleteUser);
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => listFn(), enabled: !!me.data?.isAdmin });
  const del = useMutation({
    mutationFn: (userId: string) => delFn({ data: { userId } }),
    onSuccess: () => { toast.success("Foydalanuvchi o'chirildi"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me.data && !me.data.isAdmin) return <AppShell title="Super admin"><p>Ruxsat yo'q.</p></AppShell>;
  const u = users.data ?? [];
  return (
    <AppShell title="Super admin">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat accent label="Foydalanuvchilar" value={u.length} />
        <Stat label="Meta ulaganlar" value={u.filter((x) => x.metaConnected).length} />
        <Stat label="Jami lidlar" value={u.reduce((s, x) => s + x.leads, 0)} />
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Foydalanuvchi</th><th className="p-3">Ro'yxatdan o'tgan</th><th className="p-3">Meta</th><th className="p-3">Mijozlar</th><th className="p-3">Lidlar</th><th /></tr>
          </thead>
          <tbody>
            {u.map((x) => (
              <tr key={x.id} className="border-t">
                <td className="p-3"><p className="font-semibold">{x.full_name ?? "—"} {x.isAdmin && <span className="ml-1 rounded bg-primary-soft px-1.5 text-xs text-primary">admin</span>}</p><p className="text-xs text-muted-foreground">{x.email}</p></td>
                <td className="p-3 text-xs">{new Date(x.created_at).toLocaleDateString("uz-UZ")}</td>
                <td className="p-3">{x.metaConnected ? "✅" : "—"}</td>
                <td className="p-3">{x.clients}</td>
                <td className="p-3">{x.leads}</td>
                <td className="p-3">{!x.isAdmin && <Button size="icon" variant="ghost" onClick={() => confirm(`${x.email} o'chirilsinmi?`) && del.mutate(x.id)}><Trash2 /></Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
