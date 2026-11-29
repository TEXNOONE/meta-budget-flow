import { createFileRoute } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Eye, EyeOff, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel, Pick, errMsg } from "@/components/erp";
import { addTelegramChannel, deleteTelegramChannel, deleteTelegramSection, saveTelegramSection, getTelegramSettings, saveTelegramToken, testTelegramChannel } from "@/lib/telegram.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/telegram")({
  head: () => ({ meta: [{ title: "Telegram sozlamalari — MTG" }, { name: "description", content: "Telegram bot tokeni va kanallar." }] }),
  component: Page,
});

function Row({ k, label, items, head }: { k: string; label: string; head?: ReactNode; items: { id: string; chat_id: string }[] }) {
  const qc = useQueryClient();
  const [v, setV] = useState("");
  const addFn = useServerFn(addTelegramChannel), delFn = useServerFn(deleteTelegramChannel), testFn = useServerFn(testTelegramChannel);
  const done = (msg: string) => { qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success(msg); };
  const add = useMutation({ mutationFn: () => addFn({ data: { key: k, chatId: v.trim() } }), onSuccess: () => { setV(""); done("Kanal qo'shildi"); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => delFn({ data: { id } }), onSuccess: () => done("Kanal o'chirildi"), onError: (e) => toast.error(errMsg(e)) });
  const test = useMutation({ mutationFn: (id: string) => testFn({ data: { id } }), onSuccess: () => toast.success("Kanalga yuborildi"), onError: (e) => toast.error(errMsg(e)) });
  return (
    <details className="group mt-3 rounded-xl border bg-card">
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
function SectionForm({ init, reports, onDone }: { init?: { key: string; label: string; report: string | null }; reports: Opt[]; onDone: () => void }) {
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

function SectionHead({ sec, reports }: { sec: { key: string; label: string; report: string | null }; reports: Opt[] }) {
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

function Page() {
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();
  const getFn = useServerFn(getTelegramSettings), tokenFn = useServerFn(saveTelegramToken);
  const q = useQuery({ queryKey: ["tg-settings"], queryFn: () => getFn() });
  const [token, setToken] = useState(""), [show, setShow] = useState(false);
  const saveTok = useMutation({ mutationFn: () => tokenFn({ data: { token } }), onSuccess: (r) => { setToken(""); qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success(`${r.bot} ulandi`); }, onError: (e) => toast.error(errMsg(e)) });
  const d = q.data;
  return (
    <AppShell title="Telegram sozlamalari" roles={["owner"]}>
      <div className="grid gap-6">
        <Panel title="Bot tokeni">
          <p className="mb-3 text-sm text-muted-foreground">Hozirgi bot: <b className="text-foreground">{d?.bot ?? "ulanmagan"}</b>. Yangi token kiritsangiz, bot avtomatik qayta ulanadi. Saqlangan token ko'rsatilmaydi.</p>
          <Label>Yangi token (@BotFather'dan)</Label>
          <div className="mt-1 flex gap-2">
            <div className="relative flex-1">
              <Input type={show ? "text" : "password"} value={token} placeholder="123456789:AA…" onChange={(e) => setToken(e.target.value)} className="pr-10" />
              <button type="button" aria-label={show ? "Yashirish" : "Ko'rsatish"} onClick={() => setShow(!show)} className="absolute inset-y-0 right-2 text-muted-foreground">{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
            </div>
            <Button variant="hero" disabled={!token || saveTok.isPending} onClick={() => saveTok.mutate()}>Saqlash</Button>
          </div>
        </Panel>
        <Panel title="Bo'limlar bo'yicha kanallar" actions={!adding && <Button size="sm" variant="hero" onClick={() => setAdding(true)}><Plus /> Yangi bo'lim</Button>}>
          <p className="text-sm text-muted-foreground">Botni kanal yoki guruhga admin qilib qo'shing, so'ng kanal ID sini kiriting. Har bir bo'limga bir nechta kanal qo'shish yoki o'chirish mumkin. Bo'lim ustiga bosib, uning ichida kanallarni qo'shing, sinang yoki o'chiring.</p>
          {adding && d && <div className="border-t py-3"><SectionForm reports={d.reports} onDone={() => setAdding(false)} /></div>}
          {d?.sections.map((s) => <Row key={s.key} k={s.key} label={s.label} head={<SectionHead sec={s} reports={d.reports} />} items={d.channels[s.key] ?? []} />)}
          {d?.sections.length === 0 && <p className="py-3 text-sm">Bo'lim yo'q. "Yangi bo'lim" tugmasi bilan qo'shing.</p>}
        </Panel>
        <Panel title="Filiallar kanallari">
          <p className="text-sm text-muted-foreground">Har bir filial kanaliga kundalik tovar e'loni boradi. Filial ustiga bosib kanallarini oching. Yangi filial qo'shilsa, shu yerda avtomatik chiqadi.</p>
          {d?.branches.length === 0 && <p className="py-3 text-sm">Hali filial yo'q.</p>}
          {d?.branches.map((b) => <Row key={b.key} k={b.key} label={b.label} items={d.channels[b.key] ?? []} />)}
        </Panel>
      </div>
    </AppShell>
  );
}
