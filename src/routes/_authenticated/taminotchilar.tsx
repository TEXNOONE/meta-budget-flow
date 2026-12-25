import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { AppShell, useMe } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Pick, Table, errMsg } from "@/components/erp";
import { SupplierCard, SupplierForm, balCls, type Supplier } from "@/components/SupplierDialogs";
import { fmtMoney } from "@/lib/brand";
import { balanceText, digits } from "@/lib/supplier";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/taminotchilar")({
  head: () => ({ meta: [{ title: "Ta'minotchilar — MTG" }, { name: "description", content: "Tovar yetkazib beruvchilar ro'yxati." }] }),
  component: Page,
});

const HIDDEN = { contact_person: null, phone: null, email: null, address: null, inn: null, bank_account: null, payment_terms: null, notes: null };

function Page() {
  const me = useMe().data;
  const list = useQuery({
    queryKey: ["suppliers", me?.isOwner], enabled: !!me?.isMgr,
    queryFn: async (): Promise<Supplier[]> => {
      const [base, bal, pur] = await Promise.all([
        me?.isOwner ? supabase.from("suppliers").select("*").order("name") : supabase.rpc("supplier_names"),
        supabase.rpc("supplier_balances"),
        supabase.from("purchases").select("supplier_id, date, status").neq("status", "cancelled"),
      ]);
      const error = base.error ?? bal.error ?? pur.error;
      if (error) throw error;
      return (base.data ?? []).map((s) => {
        const ps = (pur.data ?? []).filter((p) => p.supplier_id === s.id), got = ps.filter((p) => p.status === "posted");
        return { ...HIDDEN, ...s, bal: (bal.data ?? []).filter((b) => b.supplier_id === s.id && (Number(b.purchased) > 0 || Math.abs(Number(b.balance)) > 0.005)), count: got.length, orders: ps.length - got.length, last: got.reduce<string | null>((a, p) => (!a || p.date > a ? p.date : a), null) };
      });
    },
  });
  const [flt, setFlt] = useState({ q: "", group: "all", bal: "all", arch: "no" });
  const [card, setCard] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const all = list.data ?? [];
  const groups = [...new Set(all.map((s) => s.group_name).filter((g): g is string => !!g))].sort();
  const q = flt.q.trim().toLowerCase(), qd = digits(q);
  const rows = all.filter((s) =>
    !!s.archived === (flt.arch === "yes") && (flt.group === "all" || s.group_name === flt.group) &&
    (flt.bal === "all" || (flt.bal === "debt" ? s.bal.some((b) => Number(b.balance) > 0.005) : flt.bal === "credit" ? s.bal.some((b) => Number(b.balance) < -0.005) : s.bal.every((b) => Math.abs(Number(b.balance)) <= 0.005))) &&
    (!q || [s.name, s.contact_person, s.inn, s.group_name].some((v) => v?.toLowerCase().includes(q)) || (qd.length >= 3 && digits(s.phone ?? "").includes(qd))));
  const sums = ["USD", "UZS"].map((c) => { const b = rows.flatMap((s) => s.bal).filter((x) => x.currency === c).map((x) => Number(x.balance)); return { c, owe: b.filter((x) => x > 0).reduce((a, x) => a + x, 0), due: -b.filter((x) => x < 0).reduce((a, x) => a + x, 0) }; }).filter((x) => x.owe > 0.005 || x.due > 0.005);
  const opened = all.find((s) => s.id === card), edited = form?.id ? all.find((s) => s.id === form.id) : null;
  return (
    <AppShell title="Ta'minotchilar" roles={["owner", "seo"]} actions={<Button variant="hero" disabled={!list.isSuccess} onClick={() => setForm({ id: null })}><Plus /> Ta'minotchi qo'shish</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" aria-label="Qidirish" placeholder="Nomi, telefon, STIR" value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} /></div>
        <Pick className="w-44" value={flt.bal} onChange={(v) => setFlt({ ...flt, bal: v })} options={[{ value: "all", label: "Hamma hisob" }, { value: "debt", label: "Qarzimiz bor" }, { value: "credit", label: "Haqdormiz" }, { value: "zero", label: "Hisob yopiq" }]} />
        {groups.length > 0 && <Pick className="w-44" value={flt.group} onChange={(v) => setFlt({ ...flt, group: v })} options={[{ value: "all", label: "Hamma guruh" }, ...groups.map((g) => ({ value: g, label: g }))]} />}
        <Pick className="w-36" value={flt.arch} onChange={(v) => setFlt({ ...flt, arch: v })} options={[{ value: "no", label: "Faol" }, { value: "yes", label: "Arxiv" }]} />
        {sums.length > 0 && <div className="ml-auto text-right text-sm">{sums.map((x) => <p key={x.c}>{x.owe > 0.005 && <>Jami qarzimiz: <b className="text-destructive">{fmtMoney(x.owe, x.c)}</b></>}{x.owe > 0.005 && x.due > 0.005 && " · "}{x.due > 0.005 && <>haqdormiz: <b className="text-emerald-700">{fmtMoney(x.due, x.c)}</b></>}</p>)}</div>}
      </div>
      {list.isError ? (
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-sm"><p className="font-semibold text-destructive">Ta'minotchilar yuklanmadi</p><p className="mb-3 text-muted-foreground">{errMsg(list.error)}</p><Button variant="outline" size="sm" onClick={() => void list.refetch()}>Qayta urinish</Button></div>
      ) : list.isPending ? <p className="p-8 text-center text-muted-foreground">Yuklanmoqda…</p> : (
        <Table head={["Nomi", "Guruh", ...(me?.isOwner ? ["Aloqa"] : []), "Xaridlar", "Oxirgi xarid", "Hisob-kitob"]} empty={rows.length === 0}>
          {rows.map((s) => (
            <tr key={s.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setCard(s.id)}>
              <td className="p-3"><button className="text-left font-semibold text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setCard(s.id); }}>{s.name}</button></td>
              <td className="p-3 text-xs">{s.group_name ?? "—"}</td>
              {me?.isOwner && <td className="p-3 text-sm">{s.contact_person && <p>{s.contact_person}</p>}{s.phone ? <a className="whitespace-nowrap text-muted-foreground hover:underline" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()}>{s.phone}</a> : !s.contact_person && "—"}</td>}
              <td className="p-3">{s.count} ta{s.orders > 0 && <p className="text-xs text-amber-800">{s.orders} ta buyurtma kutilmoqda</p>}</td>
              <td className="whitespace-nowrap p-3 text-xs">{s.last ?? "—"}</td>
              <td className="whitespace-nowrap p-3">{s.bal.length ? s.bal.map((b) => <p key={b.currency} className={`font-semibold ${balCls(Number(b.balance))}`}>{balanceText(Number(b.balance), b.currency)}</p>) : <span className="text-muted-foreground">—</span>}</td>
            </tr>
          ))}
        </Table>
      )}
      {opened && !form && <SupplierCard key={opened.id} s={opened} isOwner={!!me?.isOwner} onEdit={() => setForm({ id: opened.id })} onClose={() => setCard(null)} />}
      {form && <SupplierForm key={form.id ?? "new"} s={edited ?? null} all={all} onClose={() => setForm(null)} />}
      <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.suppliers} /></div>
    </AppShell>
  );
}
