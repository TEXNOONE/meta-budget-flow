import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Yangi parol — MTG" }, { name: "robots", content: "noindex" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "PASSWORD_RECOVERY" || s) setReady(true); });
    supabase.auth.getSession().then(({ data: d }) => { if (d.session) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Parol yangilandi");
    navigate({ to: "/dashboard" });
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-hero px-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-card">
        <h1 className="text-2xl font-bold">Yangi parol o'rnating</h1>
        {!ready ? (
          <p className="mt-3 text-sm text-muted-foreground">Havola tekshirilmoqda… Agar bu sahifani pochtadagi havola orqali ochmagan bo'lsangiz, <Link to="/auth" search={{ mode: "forgot" }} className="font-semibold text-primary">qaytadan so'rang</Link>.</p>
        ) : (
          <form onSubmit={save} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pw">Yangi parol</Label>
              <div className="relative">
                <Input id="pw" type={show ? "text" : "password"} required minLength={6} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-12 rounded-xl pr-12" />
                <button type="button" aria-label={show ? "Parolni yashirish" : "Parolni ko'rsatish"} onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
              </div>
            </div>
            <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : "Saqlash"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
