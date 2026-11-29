import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, Plus } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel, errMsg } from "@/components/erp";
import { getTelegramSettings, saveTelegramToken } from "@/lib/telegram.functions";
import { ALL_PAGE_REPORTS, Row, SectionForm, SectionHead } from "@/components/TelegramChannels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/telegram")({
  head: () => ({ meta: [{ title: "Telegram sozlamalari — MTG" }, { name: "description", content: "Telegram bot tokeni va kanallar." }] }),
  component: Page,
});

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
        <Panel title="Kanallar qayerda?">
          <p className="text-sm text-muted-foreground">Har bir kanal o'z bo'limida sozlanadi: ta'minotchilar — «Ta'minotchilar», xarid — «Xarid», ombor — «Markaziy ombor», hisobotlar — «Oylik hisobot», kassa va chiqimlar — «Pul oqimi», kun yakuni — «Kun yakuni», ish haqi — «Ish haqi tabeli», filial kanali — «Filiallar» sahifasida shu filial ichida.</p>
        </Panel>
        <Panel title="Boshqa bo'limlar" actions={!adding && <Button size="sm" variant="hero" onClick={() => setAdding(true)}><Plus /> Yangi bo'lim</Button>}>
          {adding && d && <div className="border-t py-3"><SectionForm reports={d.reports.filter((r) => !ALL_PAGE_REPORTS.includes(r.value))} onDone={() => setAdding(false)} /></div>}
          {d?.sections.filter((s) => !s.report || !ALL_PAGE_REPORTS.includes(s.report)).map((s) => <Row key={s.key} k={s.key} label={s.label} head={<SectionHead sec={s} reports={d.reports} />} items={d.channels[s.key] ?? []} />)}
        </Panel>
      </div>
    </AppShell>
  );
}
