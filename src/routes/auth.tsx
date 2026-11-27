import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, Check, ArrowRight, Loader2, Boxes } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BRAND } from "@/lib/brand";
import { activateAccount, signInWithPhone } from "@/lib/staff.functions";

type Mode = "signin" | "activate" | "forgot";
export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ mode: (s["mode"] === "activate" || s["mode"] === "signup" ? "activate" : s["mode"] === "forgot" ? "forgot" : "signin") as Mode }),
  head: () => ({
    meta: [
      { title: `Kirish — ${BRAND.name}` },
      { name: "description", content: "MTG tizimiga kirish: email yoki telefon raqami va parol." },
      { property: "og:title", content: `Kirish — ${BRAND.name}` },
      { property: "og:description", content: "Savdo korxonasi uchun ERP tizimi." },
    ],
  }),
  component: AuthPage,
});

function PasswordInput({ id, value, onChange, autoComplete, placeholder }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} required minLength={6} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? "Kamida 6 ta belgi"} className="h-12 rounded-xl bg-card pr-12" />
      <button type="button" aria-label={show ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const activate = useServerFn(activateAccount);
  const phoneLogin = useServerFn(signInWithPhone);
  const [by, setBy] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent(true);
        return;
      }
      if (mode === "activate") {
        if (password !== password2) throw new Error("Parollar bir xil emas");
        const r = await activate({ data: { email, phone, password } });
        if (!r.ok) throw new Error(r.error);
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Parol o'rnatildi. Xush kelibsiz!");
      } else if (by === "phone") {
        const r = await phoneLogin({ data: { phone, password } });
        if (!r.ok) throw new Error(r.error);
        const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: "/dashboard" });
    } catch (err) {
      const msg = String((err as Error).message ?? "");
      toast.error(msg.includes("Invalid login") ? "Email yoki parol noto'g'ri" : msg);
    } finally {
      setLoading(false);
    }
  };

  const tab = (m: Mode, label: string) => (
    <Link to="/auth" search={{ mode: m }} className={`rounded-lg py-2 text-center transition ${mode === m ? "bg-card shadow-card" : "text-muted-foreground"}`}>{label}</Link>
  );

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-ink-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-hero opacity-70" />
        <Link to="/" className="relative flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Boxes className="size-5" /></span>
          {BRAND.name}
        </Link>
        <div className="relative space-y-8">
          <h2 className="text-4xl font-bold leading-tight">Butun savdo korxonangiz <span className="text-primary">bitta tizimda.</span></h2>
          <ul className="space-y-4 text-lg">
            {["Xarid → markaziy ombor → filial", "Filialda POS kassa va kun yakuni", "So'm va $ da pul oqimi", "Investitsiya bilan haqiqiy foyda"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-4" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm opacity-60">Faqat tashkilot egasi qo'shgan xodimlar kira oladi</p>
      </aside>

      <main className="flex items-center justify-center bg-hero px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
              <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Boxes className="size-5" /></span>
              {BRAND.name}
            </Link>
          </div>
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-secondary p-1 text-sm font-semibold">
            {tab("signin", "Kirish")}
            {tab("activate", "Birinchi kirish")}
          </div>
          <h1 className="text-3xl font-bold">{mode === "activate" ? "Parol o'rnating" : mode === "forgot" ? "Parolni tiklash" : "Tizimga kirish"}</h1>
          <p className="mt-2 text-muted-foreground">
            {mode === "activate" ? "Tashkilot egasi sizni qo'shgan email va telefon raqamini kiriting, so'ng o'zingizga parol o'ylab toping."
              : mode === "forgot" ? "Emailingizni kiriting — parolni yangilash havolasini yuboramiz."
              : "Email yoki telefon raqami va parolingiz bilan kiring."}
          </p>

          {mode === "forgot" && sent ? (
            <div className="mt-6 rounded-xl border bg-card p-5 text-sm">Agar bu email ro'yxatda bo'lsa, parolni yangilash havolasi yuborildi. Pochtangizni tekshiring.</div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              {mode === "signin" && (
                <div className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 text-xs font-semibold">
                  {(["email", "phone"] as const).map((b) => (
                    <button key={b} type="button" onClick={() => setBy(b)} className={`rounded-lg py-1.5 transition ${by === b ? "bg-ink text-ink-foreground" : "text-muted-foreground"}`}>{b === "email" ? "Email" : "Telefon raqami"}</button>
                  ))}
                </div>
              )}
              {(mode !== "signin" || by === "email") && (
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="siz@email.com" className="h-12 rounded-xl bg-card" />
                </div>
              )}
              {(mode === "activate" || (mode === "signin" && by === "phone")) && (
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Telefon raqami</Label>
                  <Input id="phone" type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" className="h-12 rounded-xl bg-card" />
                </div>
              )}
              {mode !== "forgot" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">{mode === "activate" ? "Yangi parol" : "Parol"}</Label>
                    {mode === "signin" && <Link to="/auth" search={{ mode: "forgot" }} className="text-xs font-semibold text-primary">Parolni unutdingizmi?</Link>}
                  </div>
                  <PasswordInput id="password" value={password} onChange={setPassword} autoComplete={mode === "activate" ? "new-password" : "current-password"} />
                </div>
              )}
              {mode === "activate" && (
                <div className="space-y-1.5">
                  <Label htmlFor="password2">Parolni takrorlang</Label>
                  <PasswordInput id="password2" value={password2} onChange={setPassword2} autoComplete="new-password" />
                </div>
              )}
              <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>
                {loading ? <Loader2 className="animate-spin" /> : <>{mode === "activate" ? "Parolni saqlash va kirish" : mode === "forgot" ? "Havolani yuborish" : "Kirish"} <ArrowRight /></>}
              </Button>
            </form>
          )}
          {mode === "forgot" && <p className="mt-6 text-center text-sm"><Link to="/auth" search={{ mode: "signin" }} className="font-semibold text-primary">Kirishga qaytish</Link></p>}
        </div>
      </main>
    </div>
  );
}
