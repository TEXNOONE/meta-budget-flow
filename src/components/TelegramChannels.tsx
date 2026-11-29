import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/components/AppShell";
import { Panel, Pick, errMsg } from "@/components/erp";
import { addTelegramChannel, deleteTelegramChannel, deleteTelegramSection, saveTelegramSection, getTelegramSettings, testTelegramChannel } from "@/lib/telegram.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Report types shown on each page's Telegram panel. */
export const PAGE_REPORTS = {
  suppliers: ["suppliers", "owed", "debts"],
  purchases: ["purchases"],
  stock: ["stock", "branch_stock"],
  reports: ["month", "today", "daily_pdf"],
  cash: ["cash", "expenses", "advances"],
  dayEnd: ["kun_yakuni", "branches"],
  payroll: ["payroll"],
} as const;
export const ALL_PAGE_REPORTS: string[] = Object.values(PAGE_REPORTS).flat();

function useTg(enabled: boolean) {
  const getFn = useServerFn(getTelegramSettings);
  return useQuery({ queryKey: ["tg-settings"], enabled, queryFn: () => getFn() });
}

export function Row({ k, label, items, head }: { k: string; label: string; head?: ReactNode; items: { id: string; chat_id: string }[] }) {
  const qc = useQueryClient();
  const [v, setV] = useState("");
  const addFn = useServerFn(addTelegramChannel), delFn = useServerFn(deleteTelegramChannel), testFn = useServerFn(testTelegramChannel);
  const done = (msg: string) => { qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success(msg); };
  const add = useMutation({ mutationFn: () => addFn({ data: { key: k, chatId: v.trim() } }), onSuccess: () => { setV(""); done("Kanal qo'shildi"); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => delFn({ data: { id } }), onSuccess: () => done("Kanal o'chirildi"), onError: (e) => toast.error(errMsg(e)) });
  const test = useMutation({ mutationFn: (id: string) => testFn({ data: { id } }), onSuccess: () => toast.success("Kanalga yuborildi"), onError: (e) => toast.error(errMsg(e)) });
  return (
    <details open className="group mt-3 rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3">
        <span className="min-w-0 truncate font-semibold">{label}</span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"><span className={`rounded-full px-2 py-0.5 font-semibold ${items.length ? "bg-primary-soft text-primary" : "bg-muted"}`}>{items.length} ta kanal</span><span className="transition-transform group-open:rotate-180">▾</span></span>
      </summary>
      <div className="grid gap-2 border-t px-4 py-3">
      {head}
      {items.map((c) => (
        <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg bg-muted/50 px-3 py-1.5">
          <span className="min-w-0 truncate font-mono text-sm">{c.chat_id}</span>
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="outline" disabled={test.isPending} onClick={() => test.mutate(c.id)}><Send /> Sinash</Button>
            <Button size="icon" variant="ghost" aria-label="Kanalni o'chirish" disabled={del.isPending} onClick={() => confirm(`${c.chat_id} kanali o'chirilsinmi?`) && del.mutate(c.id)}><Trash2 /></Button>
          </div>
        </div>
      ))}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input value={v} placeholder="-1001234567890, -100…_mavzu yoki @kanal" onChange={(e) => setV(e.target.value)} />
        <Button size="sm" variant="ink" disabled={!v.trim() || add.isPending} onClick={() => add.mutate()}><Plus /> Qo'shish</Button>
      </div>
      </div>
    </details>
  );
}

type Opt = { value: string; label: string };
const NONE = "none";
export function SectionForm({ init, reports, onDone }: { init?: { key: string; label: string; report: string | null }; reports: Opt[]; onDone: () => void }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(saveTelegramSection);
  const [label, setLabel] = useState(init?.label ?? ""), [report, setReport] = useState(init?.report ?? NONE);
  const save = useMutation({
    mutationFn: () => saveFn({ data: { key: init?.key ?? null, label, report: report === NONE ? null : report } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success("Bo'lim saqlandi"); onDone(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
      <Input value={label} placeholder="Bo'lim nomi" onChange={(e) => setLabel(e.target.value)} />
      <Pick value={report} onChange={setReport} options={[{ value: NONE, label: "Hisobotsiz" }, ...reports]} className="w-full" />
      <div className="flex gap-1">
        <Button size="sm" variant="ink" disabled={!label.trim() || save.isPending} onClick={() => save.mutate()}><Check /> Saqlash</Button>
        <Button size="icon" variant="ghost" aria-label="Bekor qilish" onClick={onDone}><X /></Button>
      </div>
    </div>
  );
}

export function SectionHead({ sec, reports }: { sec: { key: string; label: string; report: string | null }; reports: Opt[] }) {
  const qc = useQueryClient();
  const delFn = useServerFn(deleteTelegramSection);
  const [editing, setEditing] = useState(false);
  const del = useMutation({ mutationFn: () => delFn({ data: { key: sec.key } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success("Bo'lim o'chirildi"); }, onError: (e) => toast.error(errMsg(e)) });
  if (editing) return <SectionForm init={sec} reports={reports} onDone={() => setEditing(false)} />;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <div className="min-w-0"><p className="truncate font-semibold">{sec.label}</p><p className="text-xs text-muted-foreground">{reports.find((r) => r.value === sec.report)?.label ?? "Hisobotsiz"}</p></div>
      <div className="flex shrink-0 gap-1">
        <Button size="icon" variant="ghost" aria-label="Bo'limni tahrirlash" onClick={() => setEditing(true)}><Pencil /></Button>
        <Button size="icon" variant="ghost" aria-label="Bo'limni o'chirish" disabled={del.isPending} onClick={() => confirm(`«${sec.label}» bo'limi va uning kanallari o'chirilsinmi?`) && del.mutate()}><Trash2 /></Button>
      </div>
    </div>
  );
}


/** Owner-only panel with the Telegram sections (and their channels) belonging to this page. */
export function TelegramSections({ reports, title = "Telegram kanallari" }: { reports: readonly string[]; title?: string }) {
  const me = useMe().data;
  const q = useTg(!!me?.isOwner);
  const [adding, setAdding] = useState(false);
  const d = q.data;
  if (!me?.isOwner || !d) return null;
  const opts = d.reports.filter((r) => reports.includes(r.value));
  const secs = d.sections.filter((s) => s.report && reports.includes(s.report));
  return (
    <Panel title={title} actions={!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> Bo'lim</Button>}>
      <p className="text-sm text-muted-foreground">Shu bo'limga tegishli Telegram xabarlari boradigan kanallar. Botni kanalga admin qiling va ID ni kiriting.</p>
      {adding && <div className="mt-3"><SectionForm reports={opts} onDone={() => setAdding(false)} /></div>}
      {secs.map((s) => <Row key={s.key} k={s.key} label={s.label} head={<SectionHead sec={s} reports={d.reports} />} items={d.channels[s.key] ?? []} />)}
      {secs.length === 0 && !adding && <p className="mt-3 text-sm">Hali kanal bo'limi yo'q.</p>}
    </Panel>
  );
}

/** Owner-only channel list of one branch (showcase posts). */
export function BranchTelegram({ branchId, name }: { branchId: string; name: string }) {
  const me = useMe().data;
  const q = useTg(!!me?.isOwner);
  if (!me?.isOwner || !q.data) return null;
  const key = `branch:${branchId}`;
  return <Row k={key} label={`${name} — Telegram kanali`} items={q.data.channels[key] ?? []} />;
}
