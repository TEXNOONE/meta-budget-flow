import { Link } from "@tanstack/react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { useAdAccount } from "@/hooks/use-ad-account";

export const PRESETS = [
  { v: "today", l: "Bugun" },
  { v: "yesterday", l: "Kecha" },
  { v: "last_7d", l: "7 kun" },
  { v: "last_30d", l: "30 kun" },
  { v: "this_month", l: "Shu oy" },
  { v: "last_month", l: "O'tgan oy" },
];

export function AccountPicker({ ad, preset, setPreset }: { ad: ReturnType<typeof useAdAccount>; preset: string; setPreset: (v: string) => void }) {
  if (!ad.status.data?.connected) return null;
  return (
    <>
      <Select value={ad.accountId ?? ""} onValueChange={ad.setAccountId}>
        <SelectTrigger className="w-56 bg-card"><SelectValue placeholder="Reklama kabineti" /></SelectTrigger>
        <SelectContent>
          {ad.accounts.data?.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={preset} onValueChange={setPreset}>
        <SelectTrigger className="w-32 bg-card"><SelectValue /></SelectTrigger>
        <SelectContent>{PRESETS.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
      </Select>
    </>
  );
}

export function ConnectMetaCta() {
  return (
    <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
      <h3 className="text-xl font-bold">Meta hisobingizni ulang</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Kampaniyalar, byudjet va statistikani ko'rish uchun Facebook hisobingizni ulang.</p>
      <Button asChild variant="hero" className="mt-5"><Link to="/meta" search={{}}>Meta'ni ulash</Link></Button>
    </div>
  );
}
