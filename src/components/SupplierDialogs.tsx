import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getSupplierPdf, notifyEvent } from "@/lib/telegram.functions";
import { CURRENCIES, Pick, errMsg } from "@/components/erp";
import { fmtMoney } from "@/lib/brand";
import { tashkentToday } from "@/lib/purchase";
import { balanceText, duplicateOf, opName, statement } from "@/lib/supplier";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type Bal = { currency: string; purchased: number; paid: number; balance: number };
export type Supplier = {
  id: string; name: string; archived: boolean; group_name: string | null; contact_person: string | null; phone: string | null; email: string | null; address: string | null; inn: string | null;
  bank_account: string | null; payment_terms: string | null; notes: string | null; bal: Bal[]; count: number; last: string | null; orders: number;
};
type Key = "group_name" | "contact_person" | "phone" | "email" | "inn" | "address" | "bank_account" | "payment_terms" | "notes";
const FIELDS: { k: Key; label: string; ph?: string; wide?: boolean }[] = [
  { k: "group_name", label: "Guruh", ph: "Masalan: kimyo, qadoq" }, { k: "contact_person", label: "Mas'ul shaxs" }, { k: "phone", label: "Telefon", ph: "+998 90 123 45 67" }, { k: "email", label: "Email" },
  { k: "inn", label: "STIR (INN)" }, { k: "bank_account", label: "Bank hisob raqami" }, { k: "address", label: "Manzil", wide: true },
  { k: "payment_terms", label: "To'lov shartlari", ph: "Masalan: 50% oldindan, 30 kun muddat", wide: true }, { k: "notes", label: "Izoh", wide: true },
];
export const balCls = (n: number) => (n > 0.005 ? "text-destructive" : n < -0.005 ? "text-emerald-700" : "text-muted-foreground");

export function SupplierForm({ s, all, onClose }: { s: Supplier | null; all: Supplier[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(s?.name ?? "");
  const [f, setF] = useState(() => Object.fromEntries(FIELDS.map(({ k }) => [k, s?.[k] ?? ""])) as Record<Key, string>);
  const [dup, setDup] = useState("");
  const groups = [...new Set(all.map((x) => x.group_name).filter((x): x is string => !!x))];
  const save = useMutation({
    mutationFn: async (force: boolean) => {
      if (!name.trim()) throw new Error("Nomini kiriting");
      if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) throw new Error("Email noto'g'ri");
      if (f.inn.trim() && !/^\d{9}$/.test(f.inn.trim())) throw new Error("STIR 9 ta raqamdan iborat bo'lsin");
      const same = duplicateOf({ id: s?.id ?? "", name, phone: f.phone, inn: f.inn }, all);
      if (same && !force) { setDup(same.name); return false; }
      const n = (k: Key) => f[k].trim() || null;
      const row = { name: name.trim(), group_name: n("group_name"), contact_person: n("contact_person"), phone: n("phone"), email: n("email"), inn: n("inn"), address: n("address"), bank_account: n("bank_account"), payment_terms: n("payment_terms"), notes: n("notes") };
      const { error } = s ? await supabase.from("suppliers").update(row).eq("id", s.id) : await supabase.from("suppliers").insert(row);
      if (error) throw error;
      return true;
    },
    onSuccess: (ok) => { if (!ok) return; qc.invalidateQueries(); toast.success("Saqlandi"); onClose(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{s ? "Ta'minotchini tahrirlash" : "Yangi ta'minotchi"}</DialogTitle><DialogDescription>Faqat nomi majburiy, qolganini keyin to'ldirsangiz ham bo'ladi.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="s-name">Kompaniya nomi</Label><Input id="s-name" value={name} onChange={(e) => { setName(e.target.value); setDup(""); }} /></div>
          {FIELDS.map((x) => <div key={x.k} className={x.wide ? "sm:col-span-2" : ""}><Label htmlFor={`s-${x.k}`}>{x.label}</Label><Input id={`s-${x.k}`} list={x.k === "group_name" ? "s-groups" : undefined} value={f[x.k]} placeholder={x.ph} onChange={(e) => { setF({ ...f, [x.k]: e.target.value }); setDup(""); }} /></div>)}
          <datalist id="s-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        {dup && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Bunday ta'minotchi bor: <b>{dup}</b> (nomi, telefoni yoki STIR bir xil). Baribir saqlansinmi?</p>}
        <DialogFooter><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate(!!dup)}>{dup ? "Baribir saqlash" : "Saqlash"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayBox({ s, onDone }: { s: Supplier; onDone: () => void }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyEvent);
  const debtOf = (c: string) => Number(s.bal.find((b) => b.currency === c)?.balance ?? 0);
  // Start from the currency we owe in, with the whole debt filled in.
  const cur = debtOf("USD") > 0 || debtOf("UZS") <= 0 ? "USD" : "UZS";
  const amt = (kind: string, c: string) => { const d = kind === "out" ? debtOf(c) : -debtOf(c); return d > 0.005 ? String(Math.round(d * 100) / 100) : ""; };
  const [f, setF] = useState({ kind: "out", currency: cur, amount: amt("out", cur), date: tashkentToday(), note: "" });
  const extra = f.kind === "out" ? Number(f.amount) - Math.max(0, debtOf(f.currency)) : 0;
  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(f.amount);
      if (!(amount > 0)) throw new Error("Summani kiriting");
      if (!f.date || f.date > tashkentToday()) throw new Error("Sana kelajakda bo'lmaydi");
      const { data, error } = await supabase.from("cash_docs").insert({ kind: f.kind, category: "xarid", currency: f.currency, amount, date: f.date, supplier_id: s.id, note: f.note.trim() || `${f.kind === "out" ? "To'lov" : "Qaytim"}: ${s.name}` }).select("id").single();
      if (error) throw error;
      notify({ data: { kind: "cash_doc", id: data.id } }).catch(() => {});
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success("Saqlandi"); onDone(); }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="rounded-xl border p-3">
      <div className="grid items-end gap-3 sm:grid-cols-5">
        <div className="sm:col-span-2"><Label>Turi</Label><Pick className="w-full" value={f.kind} onChange={(v) => setF({ ...f, kind: v, amount: amt(v, f.currency) })} options={[{ value: "out", label: "Ta'minotchiga to'lov" }, { value: "in", label: "Ta'minotchidan qaytim" }]} /></div>
        <div><Label>Valyuta</Label><Pick className="w-full" value={f.currency} onChange={(v) => setF({ ...f, currency: v, amount: amt(f.kind, v) })} options={CURRENCIES} /></div>
        <div><Label htmlFor="pay-sum">Summa</Label><Input id="pay-sum" type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
        <div><Label htmlFor="pay-date">Sana</Label><Input id="pay-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div className="sm:col-span-3"><Label htmlFor="pay-note">Izoh</Label><Input id="pay-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="flex gap-2 sm:col-span-2"><Button variant="hero" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</Button><Button variant="ghost" onClick={onDone}>Yopish</Button></div>
      </div>
      {extra > 0.005 && <p className="mt-2 text-sm font-semibold text-amber-800">Qarzdan {fmtMoney(extra, f.currency)} ko'p: ortig'i avans bo'lib turadi.</p>}
    </div>
  );
}

/** Supplier card: balance, statement with a period, details. */
export function SupplierCard({ s, isOwner, onEdit, onClose }: { s: Supplier; isOwner: boolean; onEdit: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pdf = useServerFn(getSupplierPdf);
  const [tab, setTab] = useState<"money" | "info">("money");
  const [pay, setPay] = useState(false);
  const [per, setPer] = useState({ from: "", to: "" });
  const ops = useQuery({ queryKey: ["supplier-statement", s.id], queryFn: async () => { const { data, error } = await supabase.rpc("supplier_statement", { _supplier: s.id }); if (error) throw error; return data; } });
  const parts = statement(ops.data ?? [], per.from, per.to);
  const open = s.bal.some((b) => Math.abs(Number(b.balance)) > 0.005);
  const archive = useMutation({
    mutationFn: async () => { const { error } = await supabase.from("suppliers").update({ archived: !s.archived }).eq("id", s.id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries(); toast.success(s.archived ? "Arxivdan qaytarildi" : "Arxivga o'tkazildi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async () => { const { error } = await supabase.from("suppliers").delete().eq("id", s.id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries(); toast.success("O'chirildi"); onClose(); }, onError: (e) => toast.error(errMsg(e)),
  });
  const save = useMutation({
    mutationFn: async () => {
      const r = await pdf({ data: { id: s.id, ...per } });
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0))], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = r.filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }, onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-1 max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{s.name}{s.archived && " (arxivda)"}</DialogTitle>
          <DialogDescription>{[s.group_name, s.contact_person, s.phone].filter(Boolean).join(" · ") || `${s.count} ta xarid`}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          {s.bal.length ? s.bal.map((b) => <div key={b.currency}><p className={`text-lg font-bold ${balCls(Number(b.balance))}`}>{balanceText(Number(b.balance), b.currency)}</p><p className="text-xs text-muted-foreground">xarid {fmtMoney(Number(b.purchased), b.currency)} · to'langan {fmtMoney(Number(b.paid), b.currency)}</p></div>) : <p className="text-muted-foreground">Hali hisob-kitob yo'q</p>}
          <div className="ml-auto flex flex-wrap gap-2">
            {!s.archived && <Button variant="outline" onClick={() => navigate({ to: "/xarid", search: { supplier: s.id } })}>Yangi xarid</Button>}
            <Button variant="hero" onClick={() => setPay(!pay)}>To'lov</Button>
          </div>
        </div>
        {pay && <PayBox s={s} onDone={() => setPay(false)} />}
        <div className="flex gap-1 border-b">
          {([["money", "Hisob-kitob"], ["info", "Ma'lumotlar"]] as const).map(([k, l]) => <button key={k} className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {tab === "money" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div><Label htmlFor="st-from">Sanadan</Label><Input id="st-from" className="w-40" type="date" value={per.from} onChange={(e) => setPer({ ...per, from: e.target.value })} /></div>
              <div><Label htmlFor="st-to">Sanagacha</Label><Input id="st-to" className="w-40" type="date" value={per.to} onChange={(e) => setPer({ ...per, to: e.target.value })} /></div>
              <Button className="ml-auto" variant="outline" disabled={save.isPending || !ops.data?.length} onClick={() => save.mutate()}><Download /> Akt sverka (PDF)</Button>
            </div>
            {ops.isError ? <p className="text-sm text-destructive">Yuklanmadi: {errMsg(ops.error)}</p> : ops.isPending ? <p className="text-sm text-muted-foreground">Yuklanmoqda…</p> : !parts.length ? <p className="p-6 text-center text-sm text-muted-foreground">Bu davrda hisob-kitob yo'q.</p> : parts.map((p) => (
              <div key={p.currency} className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2 pl-3">Sana</th><th className="p-2">Hujjat</th><th className="p-2 text-right">Qarz oshdi</th><th className="p-2 text-right">Qarz kamaydi</th><th className="p-2 pr-3 text-right">Qoldiq</th></tr></thead>
                  <tbody>
                    {per.from && <tr className="border-t text-muted-foreground"><td className="p-2 pl-3" colSpan={4}>Davr boshiga</td><td className="p-2 pr-3 text-right">{fmtMoney(p.opening, p.currency)}</td></tr>}
                    {p.rows.map((o, i) => (
                      <tr key={i} className="border-t">
                        <td className="whitespace-nowrap p-2 pl-3 text-xs">{o.date}</td>
                        <td className="p-2">{o.purchase_id ? <button className="font-medium text-primary hover:underline" onClick={() => navigate({ to: "/xarid", search: { doc: o.purchase_id ?? "" } })}>{opName(o)}</button> : <span className="font-medium">{opName(o)}</span>}{o.note && <p className="text-xs text-muted-foreground">{o.note}</p>}</td>
                        <td className="whitespace-nowrap p-2 text-right">{o.delta > 0 ? fmtMoney(o.delta, p.currency) : ""}</td>
                        <td className="whitespace-nowrap p-2 text-right">{o.delta < 0 ? fmtMoney(-o.delta, p.currency) : ""}</td>
                        <td className="whitespace-nowrap p-2 pr-3 text-right font-semibold">{fmtMoney(o.balance, p.currency)}</td>
                      </tr>
                    ))}
                    <tr className="border-t bg-muted/50 font-bold"><td className="p-2 pl-3" colSpan={2}>Jami</td><td className="p-2 text-right">{fmtMoney(p.plus, p.currency)}</td><td className="p-2 text-right">{fmtMoney(p.minus, p.currency)}</td><td className={`p-2 pr-3 text-right ${balCls(p.closing)}`}>{fmtMoney(p.closing, p.currency)}</td></tr>
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        ) : isOwner ? (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">{FIELDS.map(({ k, label, wide }) => <div key={k} className={wide ? "sm:col-span-2" : ""}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{k === "phone" && s.phone ? <a className="text-primary hover:underline" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>{s.phone}</a> : s[k] || "—"}</dd></div>)}</dl>
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button variant="outline" onClick={onEdit}>Tahrirlash</Button>
              <Button variant="outline" disabled={archive.isPending} onClick={() => { if (s.archived || !open || confirm("Bu ta'minotchi bilan hisob hali yopilmagan. Baribir arxivga o'tkazilsinmi?")) archive.mutate(); }}>{s.archived ? "Arxivdan qaytarish" : "Arxivga o'tkazish"}</Button>
              {s.count + s.orders === 0 && !ops.data?.length && ops.isSuccess && <Button variant="ghost" className="text-destructive" disabled={del.isPending} onClick={() => confirm(`${s.name} butunlay o'chirilsinmi?`) && del.mutate()}>O'chirish</Button>}
            </div>
          </div>
        ) : <p className="text-sm text-muted-foreground">Aloqa va rekvizitlarni faqat tashkilot egasi ko'radi.</p>}
      </DialogContent>
    </Dialog>
  );
}
