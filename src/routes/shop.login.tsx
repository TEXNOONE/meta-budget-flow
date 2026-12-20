import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { customerEmail, normalizePhone } from "@/lib/phone";
import { registerCustomer } from "@/lib/shop.functions";

type Mode = "signin" | "signup";
export const Route = createFileRoute("/shop/login")({
  validateSearch: (s: Record<string, unknown>): { mode: Mode; next: string } => ({
    mode: s["mode"] === "signup" ? "signup" : "signin",
    next: typeof s["next"] === "string" && /^\/shop(\/|$)/.test(s["next"]) ? s["next"] : "/shop",
  }),
  component: LoginPage,
});

function LoginPage() {
  const { mode, next } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const register = useServerFn(registerCustomer);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+998 ");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (!p) { toast.error("Telefon raqamini to'g'ri kiriting"); return; }
    setBusy(true);
    try {
      if (signup) await register({ data: { name, phone: p, password } });
      const { error } = await supabase.auth.signInWithPassword({ email: customerEmail(p), password });
      if (error) throw new Error("Telefon raqam yoki parol noto'g'ri");
      await qc.invalidateQueries({ queryKey: ["shop-customer"] });
      navigate({ to: next as "/shop", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xatolik yuz berdi");
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
        <h1 className="font-display text-2xl font-bold">{signup ? "Ro'yxatdan o'tish" : "Kirish"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{signup ? "Buyurtma berish va buyurtmalar tarixi uchun." : "Telefon raqamingiz va parolingiz bilan kiring."}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {signup && (
            <div className="space-y-1.5"><Label htmlFor="name">Ismingiz</Label><Input id="name" required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl" /></div>
          )}
          <div className="space-y-1.5"><Label htmlFor="phone">Telefon raqami</Label><Input id="phone" type="tel" inputMode="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-12 rounded-xl" /></div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Parol</Label>
            <div className="relative">
              <Input id="password" type={show ? "text" : "password"} required minLength={6} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kamida 6 ta belgi" className="h-12 rounded-xl pr-12" />
              <button type="button" aria-label={show ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
            </div>
          </div>
          <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{signup ? "Ro'yxatdan o'tish" : "Kirish"}</Button>
        </form>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {signup ? "Akkauntingiz bormi? " : "Akkauntingiz yo'qmi? "}
          <button type="button" className="font-semibold text-primary hover:underline" onClick={() => navigate({ to: "/shop/login", search: { mode: signup ? "signin" : "signup", next } })}>{signup ? "Kirish" : "Ro'yxatdan o'tish"}</button>
        </p>
      </div>
    </div>
  );
}
