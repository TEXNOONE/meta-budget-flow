import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Users, Wallet, Zap, Target, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${BRAND.name} — targetologlar uchun Meta reklama boshqaruvi` },
      { name: "description", content: "Meta kabinetlari, byudjet, lidlar oqimi va mijoz hisobotlari — targetolog uchun hammasi bitta joyda." },
      { property: "og:title", content: `${BRAND.name} — targetologlar uchun platforma` },
      { property: "og:description", content: "Byudjetni sozlang, lidlarni kuzating, mijozlarga hisobot bering." },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: Wallet, t: "Byudjet boshqaruvi", d: "Kampaniya va guruhlar byudjetini Ads Manager'ga kirmasdan o'zgartiring." },
  { icon: Users, t: "Lidlar oqimi", d: "Meta lid-formalaridan lidlar CRM'ga tushadi, statusini kuzating." },
  { icon: BarChart3, t: "Statistika", d: "Sarf, CPL, CTR, CPC — kunlik grafik bilan." },
  { icon: FileText, t: "Mijoz hisobotlari", d: "Har bir mijoz uchun byudjet va natijalar bitta kartada." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-hero">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Target className="size-5" /></span>
          {BRAND.name}
        </div>
        <div className="flex gap-2">
          <Button asChild variant="ghost"><Link to="/auth" search={{ mode: "signin" }}>Kirish</Link></Button>
          <Button asChild variant="ink"><Link to="/auth" search={{ mode: "signup" }}>Boshlash</Link></Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-4 py-1.5 text-sm font-semibold text-primary">
          <Zap className="size-4" /> Meta bilan to'g'ridan-to'g'ri ulanish
        </span>
        <h1 className="mx-auto mt-6 max-w-4xl text-5xl font-extrabold leading-[1.05] md:text-7xl">
          Targetolog uchun <span className="text-primary">havo va suvdek</span> zarur platforma
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Barcha reklama kabinetlari, byudjetlar, lidlar va mijozlar — bitta ekranda. Kamroq vaqt, ko'proq natija.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button asChild variant="hero" size="xl"><Link to="/auth" search={{ mode: "signup" }}>Bepul boshlash <ArrowRight /></Link></Button>
          <Button asChild variant="outline" size="xl" className="rounded-xl"><Link to="/auth" search={{ mode: "signin" }}>Hisobim bor</Link></Button>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 md:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.t} className="rounded-2xl border bg-card p-6 shadow-card">
            <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"><f.icon className="size-5" /></span>
            <h3 className="mt-4 text-lg font-bold">{f.t}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
