import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Check, ArrowRight, Loader2, Target } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BRAND } from "@/lib/brand";
import { ACCOUNT_TYPES, fetchHome, type AccountType } from "@/lib/account";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ mode: s["mode"] === "signup" ? "signup" : "signin" }) as { mode: "signin" | "signup" },
  head: () => ({
    meta: [
      { title: `Kirish va ro'yxatdan o'tish — ${BRAND.name}` },
      { name: "description", content: "30 soniyada hisob oching va Meta reklamalaringizni boshqarishni boshlang." },
      { property: "og:title", content: `Kirish — ${BRAND.name}` },
      { property: "og:description", content: "Targetologlar uchun Meta reklama boshqaruv platformasi." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const isSignup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [type, setType] = useState<AccountType>("targetolog");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isSignup) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name, account_type: type } },
        });
        if (error) throw error;
        toast.success("Hisob yaratildi! Xush kelibsiz 🎉");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: await fetchHome() });
    } catch (err: any) {
      const msg = String(err.message ?? "");
      toast.error(
        msg.includes("Invalid login") ? "Email yoki parol noto'g'ri" : msg.includes("already") ? "Bu email allaqachon ro'yxatdan o'tgan" : msg,
      );
    } finally {
      setLoading(false);
    }
  };

  const google = async (): Promise<void> => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) { toast.error("Google orqali kirib bo'lmadi"); return; }
    if (r.redirected) return;
    navigate({ to: await fetchHome() });
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-ink-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-hero opacity-70" />
        <Link to="/" className="relative flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Target className="size-5" /></span>
          {BRAND.name}
        </Link>
        <div className="relative space-y-8">
          <h2 className="text-4xl font-bold leading-tight">
            Har bir so'm reklama byudjeti <span className="text-primary">nazorat ostida.</span>
          </h2>
          <ul className="space-y-4 text-lg">
            {["Meta kabinetlari bir ekranda", "Lidlar avtomatik CRM'ga tushadi", "Byudjetni bir bosishda o'zgartiring", "Mijozlarga tayyor hisobot"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-4" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm opacity-60">Bepul boshlang · Karta talab qilinmaydi</p>
      </aside>

      <main className="flex items-center justify-center bg-hero px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
              <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Target className="size-5" /></span>
              {BRAND.name}
            </Link>
          </div>
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-secondary p-1 text-sm font-semibold">
            <Link to="/auth" search={{ mode: "signin" }} className={`rounded-lg py-2 text-center transition ${!isSignup ? "bg-card shadow-card" : "text-muted-foreground"}`}>Kirish</Link>
            <Link to="/auth" search={{ mode: "signup" }} className={`rounded-lg py-2 text-center transition ${isSignup ? "bg-card shadow-card" : "text-muted-foreground"}`}>Ro'yxatdan o'tish</Link>
          </div>
          <h1 className="text-3xl font-bold">{isSignup ? "Bepul hisob oching" : "Qaytganingizdan xursandmiz"}</h1>
          <p className="mt-2 text-muted-foreground">
            {isSignup ? "30 soniya — va birinchi kampaniyangizni boshqarasiz." : "Kabinetingizga kiring va natijalarni ko'ring."}
          </p>

          <Button type="button" variant="outline" size="xl" className="mt-6 w-full rounded-xl" onClick={google}>
            <svg viewBox="0 0 24 24" className="size-5"><path fill="currentColor" d="M21.8 10.2H12v3.9h5.6c-.5 2.5-2.7 4.1-5.6 4.1a6.2 6.2 0 1 1 4-10.9l2.9-2.8A10.2 10.2 0 1 0 12 22.2c5.9 0 9.9-4.1 9.9-10 0-.7 0-1.3-.1-2z" /></svg>
            Google orqali davom etish
          </Button>
          <div className="my-6 flex items-center gap-3 text-xs uppercase text-muted-foreground"><span className="h-px flex-1 bg-border" />yoki<span className="h-px flex-1 bg-border" /></div>

          <form onSubmit={submit} className="space-y-4">
            {isSignup && (
              <div className="space-y-1.5">
                <Label>Siz kimsiz?</Label>
                <div className="grid grid-cols-2 gap-2">
                  {ACCOUNT_TYPES.map((t) => (
                    <button key={t.value} type="button" onClick={() => setType(t.value)} className={`rounded-xl border p-3 text-left transition ${type === t.value ? "border-primary bg-card ring-2 ring-primary" : "bg-card"}`}>
                      <p className="font-semibold">{t.label}</p>
                      <p className="text-xs text-muted-foreground">{t.hint}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {isSignup && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Ismingiz</Label>
                <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Abdulatif" className="h-12 rounded-xl bg-card" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="siz@email.com" className="h-12 rounded-xl bg-card" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Parol</Label>
              <div className="relative">
                <Input id="password" type={show ? "text" : "password"} required minLength={6} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kamida 6 ta belgi" className="h-12 rounded-xl bg-card pr-12" />
                <button type="button" aria-label={show ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground">
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>
            <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <>{isSignup ? "Bepul boshlash" : "Kirish"} <ArrowRight /></>}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isSignup ? "Hisobingiz bormi? " : "Hali hisobingiz yo'qmi? "}
            <Link to="/auth" search={{ mode: isSignup ? "signin" : "signup" }} className="font-semibold text-primary">
              {isSignup ? "Kirish" : "Bepul ro'yxatdan o'ting"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
