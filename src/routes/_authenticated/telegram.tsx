import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, Send } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel, errMsg } from "@/components/erp";
import { getTelegramSettings, saveTelegramChannel, saveTelegramToken, testTelegramChannel } from "@/lib/telegram.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/telegram")({
  head: () => ({ meta: [{ title: "Telegram sozlamalari — MTG" }, { name: "description", content: "Telegram bot tokeni va kanallar." }] }),
  component: Page,
});

function Row({ k, label, value }: { k: string; label: string; value: string }) {
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const saveFn = useServerFn(saveTelegramChannel), testFn = useServerFn(testTelegramChannel);
  const save = useMutation({ mutationFn: () => saveFn({ data: { key: k, chatId: v.trim() } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["tg-settings"] }); toast.success("Saqlandi"); }, onError: (e) => toast.error(errMsg(e)) });
  const test = useMutation({ mutationFn: () => testFn({ data: { key: k } }), onSuccess: () => toast.success("Kanalga yuborildi"), onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="grid grid-cols-1 gap-2 border-t py-3 sm:grid-cols-[minmax(0,1fr)_16rem_auto] sm:items-center">
      <p className="min-w-0 font-semibold">{label}</p>
      <Input value={v} placeholder="-1001234567890 yoki @kanal" onChange={(e) => setV(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" variant="ink" disabled={v === value || save.isPending} onClick={() => save.mutate()}>Saqlash</Button>
        <Button size="sm" variant="outline" disabled={!value || test.isPending} onClick={() => test.mutate()}><Send /> Sinash</Button>
      </div>
    </div>
  );
}

function Page() {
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
        <Panel title="Bo'limlar bo'yicha kanallar">
          <p className="text-sm text-muted-foreground">Botni kanal yoki guruhga admin qilib qo'shing, so'ng kanal ID sini kiriting. "Sinash" shu bo'limning hozirgi hisobotini kanalga yuboradi.</p>
          {d?.sections.map((s) => <Row key={s.key} k={s.key} label={s.label} value={d.channels[s.key] ?? ""} />)}
        </Panel>
        <Panel title="Filiallar kanallari">
          <p className="text-sm text-muted-foreground">Har bir filialning kun yakuni hisoboti shu kanalga boradi. Yangi filial qo'shilsa, shu yerda avtomatik chiqadi.</p>
          {d?.branches.length === 0 && <p className="py-3 text-sm">Hali filial yo'q.</p>}
          {d?.branches.map((b) => <Row key={b.key} k={b.key} label={b.label} value={d.channels[b.key] ?? ""} />)}
        </Panel>
      </div>
    </AppShell>
  );
}
