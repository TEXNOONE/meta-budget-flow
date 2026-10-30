import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ArrowRight, BadgeCheck, BarChart3, Bell, Check, ChevronRight, Clock, FileText, Lock, Phone, ShieldCheck, Sparkles, Target, TrendingUp, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${BRAND.name} — targetologlar uchun Meta reklama boshqaruvi` },
      {
        name: "description",
        content:
          "Meta reklama kabinetlari, byudjet boshqaruvi, lidlar oqimi va mijoz hisobotlari — bitta ekranda. Meta hisobingizni ulab, bir daqiqada ishni boshlang.",
      },
      { property: "og:type", content: "website" },
      { property: "og:title", content: `${BRAND.name} — targetologlar uchun boshqaruv markazi` },
      {
        property: "og:description",
        content:
          "Byudjetni sozlang, lidlarni kuzating, mijozlarga hisobot bering. Hammasi bitta joyda.",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const nav = [
  { href: "#imkoniyatlar", label: "Imkoniyatlar" },
  { href: "#qanday-ishlaydi", label: "Qanday ishlaydi" },
  { href: "#lidlarsiz", label: "Lidlar" },
  { href: "#savollar", label: "Savollar" },
];

const pains = [
  {
    icon: Clock,
    t: "Kunlab Ads Manager'da",
    d: "Har bir mijoz uchun kabinetga kirib, byudjetni qidirib, ko'rsatkichlarni qo'lda yig'ishga ketadigan vaqt.",
  },
  {
    icon: Bell,
    t: "Lidlar yo'qoladi",
    d: "Meta lid-formalaridagi nomerlar ko'chib qoladi, bog'lanish kechikadi, sotuv esa soviydi.",
  },
  {
    icon: FileText,
    t: "Mijozga hisobot qiyin",
    d: "Har oy oxirida ekran rasmlari va qo'lda yig'ilgan jadvallar — tartibsiz va ishonchsiz hisobot.",
  },
];

const features = [
  {
    icon: Wallet,
    t: "Byudjetni joyidan boshqaring",
    d: "Kampaniya va guruhlar byudjetini Ads Manager'ga qayta kirib o'zgartirish shart emas. Kunlik limitni bu yerdan belgilang.",
    big: true,
  },
  {
    icon: TrendingUp,
    t: "Sarf, CPL, CTR, CPC",
    d: "Kunlik grafik bilan: qancha sarfladingiz, bir lid necha turdi.",
  },
  {
    icon: Users,
    t: "Lidlar CRM'ga tushadi",
    d: "Meta lid-formalaridan kelgan nomerlar status bilan saqlanadi.",
  },
  {
    icon: BarChart3,
    t: "Har mijoz uchun hisobot",
    d: "Byudjet va natijalar bitta kartada — nusxalab mijozga yuboring.",
    big: true,
  },
  {
    icon: ShieldCheck,
    t: "Xavfsiz ulanish",
    d: "Meta kalitlari faqat serverda saqlanadi, brauzerga chiqmaydi.",
  },
];

const steps = [
  {
    n: "01",
    t: "Hisobingizni ulang",
    d: "Meta hisobini bir tugma bilan ulaysiz. Parol, token, kod yozish shart emas.",
  },
  {
    n: "02",
    t: "Kabinetni tanlang",
    d: "Reklama kabinetlaringiz ro'yxatdan ko'rinadi — keraklisini tanlab, davom etasiz.",
  },
  {
    n: "03",
    t: "Boshqaring",
    d: "Byudjetni sozlang, lidlar bilan ishlang, hisobotni yuboring. Hammasi bitta ekranda.",
  },
];

const faq = [
  {
    q: "Meta kalitini men kiritishim kerakmi?",
    a: "Yo'q. Platforma kalitlari (App ID va App Secret) super admin tomonidan bir marta kiritiladi. Siz faqat o'z Meta hisobingizni \"Meta hisobini ulash\" tugmasi orqali ulaysiz.",
  },
  {
    q: "Lidlar qayerdan keladi?",
    a: "Meta'dagi lid-formalaridan. Ularni bir tugma bilan CRM'ga yuklab olasiz va statusini (yangi, bog'lanildi, qiziqqan, sotildi) shu yerdan belgilaysiz.",
  },
  {
    q: "Nechta mijozni boshqara olaman?",
    a: "Har bir mijoz uchun alohida karta ochasiz. Lidlarni mijozga bog'lab, hisobotni tayyor holida nusxalab yuborasiz.",
  },
  {
    q: "Ma'lumotlarim xavfsizmi?",
    a: "Ha. Meta access token faqat server tomonidagi himoyalangan jadvalda saqlanadi va brauzerga uzatilmaydi. Hisobingizdan istalgan vaqtda foydalanishni bekor qilishingiz mumkin.",
  },
  {
    q: "Narx qancha?",
    a: "Hozircha loyiha test bosqichida — bepul ishlatasiz. To'lov tartibi keyin e'lon qilinadi.",
  },
];

function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
        <a href="#top" className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-pop">
            <Target className="size-5" />
          </span>
          {BRAND.name}
        </a>
        <nav className="hidden items-center gap-7 md:flex">
          {nav.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link to="/auth" search={{ mode: "signin" }}>
              Kirish
            </Link>
          </Button>
          <Button asChild variant="ink" size="sm" className="h-10 px-4">
            <Link to="/auth" search={{ mode: "signup" }}>
              Bepul boshlash
              <ChevronRight className="size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

function HeroMock() {
  return (
    <div className="relative mx-auto mt-16 max-w-5xl">
      <div className="absolute -inset-x-10 -top-8 bottom-0 rounded-[2.5rem] bg-primary-soft/60 blur-2xl" aria-hidden />
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-card">
        <div className="flex items-center gap-2 border-b border-border bg-secondary/60 px-4 py-3">
          <span className="size-2.5 rounded-full bg-destructive/60" />
          <span className="size-2.5 rounded-full bg-warning/60" />
          <span className="size-2.5 rounded-full bg-success/60" />
          <span className="ml-3 truncate text-xs font-medium text-muted-foreground">
            {BRAND.name} — bosh panel
          </span>
        </div>

        <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-[1.6fr_1fr]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { l: "Sarf", v: "$1 240" },
                { l: "Lidlar", v: "86" },
                { l: "CPL", v: "$14.4" },
                { l: "CTR", v: "2.1%" },
              ].map((k) => (
                <div key={k.l} className="rounded-xl border border-border bg-background p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {k.l}
                  </p>
                  <p className="mt-1 font-display text-xl font-bold">{k.v}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Kunlik sarf</p>
                <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                  +18%
                </span>
              </div>
              <div className="mt-3 flex h-24 items-end gap-1.5">
                {[38, 52, 44, 61, 70, 58, 78, 88, 66, 92, 74, 100].map((h, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-t bg-primary/25"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-sm font-semibold">Kunlik byudjet</p>
              <div className="mt-3 flex items-center gap-2">
                <span className="rounded-lg bg-secondary px-3 py-1.5 text-sm font-semibold">−10%</span>
                <span className="flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-center font-display text-lg font-bold">
                  $50
                </span>
                <span className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">
                  +10%
                </span>
              </div>
              <button
                type="button"
                className="mt-3 w-full rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-ink-foreground"
              >
                Saqlash
              </button>
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-sm font-semibold">Lidlar oqimi</p>
              <ul className="mt-3 space-y-2.5">
                {[
                  { n: "Aziz R.", s: "Yangi", c: "bg-primary-soft text-primary" },
                  { n: "Dilnoza K.", s: "Bog'lanildi", c: "bg-secondary text-secondary-foreground" },
                  { n: "Sardor T.", s: "Sotildi", c: "bg-success-soft text-success" },
                ].map((r) => (
                  <li key={r.n} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm">
                      <span className="grid size-6 place-items-center rounded-full bg-secondary text-[10px] font-bold">
                        {r.n.slice(0, 1)}
                      </span>
                      {r.n}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.c}`}>
                      {r.s}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section id="top" className="bg-hero">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-14 text-center md:pt-20">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-sm font-semibold shadow-card">
          <Sparkles className="size-4 text-primary" />
          Meta bilan to'g'ridan-to'g'ri ulanish
        </span>

        <h1 className="mx-auto mt-7 max-w-4xl text-4xl font-extrabold leading-[1.05] sm:text-6xl md:text-7xl">
          Targetolog uchun{" "}
          <span className="relative whitespace-nowrap text-primary">
            havo va suvdek
            <svg
              viewBox="0 0 300 12"
              preserveAspectRatio="none"
              className="absolute -bottom-1 left-0 h-2 w-full text-primary/40"
              aria-hidden
            >
              <path d="M2 8 C 80 2, 220 2, 298 8" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
            </svg>
          </span>{" "}
          zarur dastur
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Barcha reklama kabinetlari, byudjetlar, lidlar va mijozlar — bitta ekranda.
          Kabinetga qayta-qayta kirib vaqt sarflamang: ishni shu yerdan boshqaring.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Button asChild variant="hero" size="xl" className="px-8">
            <Link to="/auth" search={{ mode: "signup" }}>
              Bepul boshlash
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline" size="xl" className="rounded-xl border-border bg-card">
            <Link to="/auth" search={{ mode: "signin" }}>Hisobim bor</Link>
          </Button>
        </div>

        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {["Karta talab qilinmaydi", "Bir daqiqada ulanish", "Istalgan vaqtda bekor qilish"].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check className="size-4 text-success" />
              {t}
            </li>
          ))}
        </ul>

        <HeroMock />
      </div>
    </section>
  );
}

function Pains() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <p className="text-center font-display text-sm font-bold uppercase tracking-[0.2em] text-primary">
        Nima uchun
      </p>
      <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold sm:text-4xl">
        Targetolog kunini nimaye eyib qo'yadi
      </h2>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {pains.map((p) => (
          <div key={p.t} className="rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="grid size-11 place-items-center rounded-xl bg-secondary text-foreground">
              <p.icon className="size-5" />
            </span>
            <h3 className="mt-4 text-lg font-bold">{p.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="imkoniyatlar" className="border-y border-border bg-secondary/40 py-20">
      <div className="mx-auto max-w-6xl px-5">
        <div className="max-w-2xl">
          <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-primary">
            Imkoniyatlar
          </p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">
            Kerakli hamma asbob bitta joyda
          </h2>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.t}
              className={`rounded-2xl border border-border bg-card p-6 shadow-card ${
                f.big ? "lg:col-span-2" : ""
              }`}
            >
              <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold">{f.t}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Steps() {
  return (
    <section id="qanday-ishlaydi" className="mx-auto max-w-6xl px-5 py-20">
      <div className="max-w-2xl">
        <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-primary">
          Qanday ishlaydi
        </p>
        <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Uch qadamda ishga kirishasiz</h2>
      </div>

      <ol className="mt-12 grid gap-4 md:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n} className="relative rounded-2xl border border-border bg-card p-6 shadow-card">
            <span className="font-display text-4xl font-extrabold text-primary-soft">{s.n}</span>
            <h3 className="mt-2 text-lg font-bold">{s.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
          </li>
        ))}
      </ol>

      <div className="mt-10">
        <Button asChild variant="hero" size="lg" className="px-8">
          <Link to="/auth" search={{ mode: "signup" }}>
            Hisob yaratish
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </section>
  );
}

function Leads() {
  return (
    <section id="lidlarsiz" className="border-y border-border bg-ink py-20 text-ink-foreground">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-primary">
            Lidlar oqimi
          </p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">
            Har bir nomer o'z holicha qolmaydi
          </h2>
          <p className="mt-4 max-w-lg text-ink-foreground/70">
            Meta lid-formalaridan kelgan nomerlar CRM'ga tushadi. Kim bilan bog'lanish,
            kim qiziqqan, kim sotilgan — bittasida ko'rinib turadi.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "Bir tugma bilan Meta'dan lidlarni yuklab olish",
              "Status belgilash: yangi, bog'lanildi, qiziqqan, sotildi",
              "Lidni mijozga bog'lab, hisobotni tayyor holida yuborish",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-sm">
                <BadgeCheck className="mt-0.5 size-5 shrink-0 text-primary" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-border/40 bg-ink-foreground/5 p-5">
          <div className="flex items-center justify-between border-b border-ink-foreground/10 pb-3">
            <p className="text-sm font-semibold">Bugungi lidlar</p>
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
              12 yangi
            </span>
          </div>
          <ul className="mt-4 space-y-3">
            {[
              { n: "Aziz Rahimov", p: "+998 90 123 45 67", s: "Yangi", c: "bg-primary-soft text-primary" },
              { n: "Dilnoza Karimova", p: "+998 91 234 56 78", s: "Bog'lanildi", c: "bg-secondary text-secondary-foreground" },
              { n: "Sardor Tursunov", p: "+998 93 345 67 89", s: "Sotildi", c: "bg-success-soft text-success" },
              { n: "Malika Yusupova", p: "+998 97 456 78 90", s: "Qiziqqan", c: "bg-secondary text-secondary-foreground" },
            ].map((r) => (
              <li key={r.n} className="flex items-center justify-between gap-3 rounded-xl bg-ink-foreground/5 px-3 py-2.5">
                <span className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-full bg-primary/20 text-primary">
                    <Phone className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{r.n}</span>
                    <span className="block text-xs text-ink-foreground/60">{r.p}</span>
                  </span>
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${r.c}`}>{r.s}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Security() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-7 shadow-card">
          <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
            <Lock className="size-5" />
          </span>
          <h3 className="mt-4 text-xl font-bold">Kalitlar faqat serverda</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Meta bilan bog'lanish kalitlari foydalanuvchilarga ko'rsatilmaydi va brauzerga
            uzatilmaydi. Ularni faqat platforma administratori kiritadi.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-7 shadow-card">
          <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
            <ShieldCheck className="size-5" />
          </span>
          <h3 className="mt-4 text-xl font-bold">Nazorat sizda</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Ulangan hisobingizni istalgan vaqtda uzib qo'yasiz. Ruxsatlar faqat reklama
            ma'lumotlarini o'qish va boshqarish bilan chegaralangan.
          </p>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="savollar" className="border-t border-border bg-secondary/40 py-20">
      <div className="mx-auto max-w-3xl px-5">
        <h2 className="text-center text-3xl font-extrabold sm:text-4xl">Ko'p beriladigan savollar</h2>
        <Accordion type="single" collapsible className="mt-10">
          {faq.map((f, i) => (
            <AccordionItem key={f.q} value={`item-${i}`} className="border-b border-border">
              <AccordionTrigger className="text-left text-base font-semibold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-14 text-center text-ink-foreground shadow-pop">
        <div className="absolute inset-0 bg-hero opacity-90" aria-hidden />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold sm:text-4xl">
            Bugun boshlang — ertaga hisobot tayyor
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-ink-foreground/70">
            Meta hisobingizni ulang va birinchi kampaniyangizni shu yerdan boshqaring.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="hero" size="xl" className="px-8">
              <Link to="/auth" search={{ mode: "signup" }}>
                Bepul boshlash
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="xl" className="rounded-xl border-ink-foreground/25 bg-transparent text-ink-foreground hover:bg-ink-foreground/10">
              <Link to="/auth" search={{ mode: "signin" }}>Kirish</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
        <div className="flex items-center gap-2 font-display font-bold">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Target className="size-4" />
          </span>
          {BRAND.name}
        </div>
        <p className="text-sm text-muted-foreground">{BRAND.tagline}</p>
        <div className="flex gap-4 text-sm text-muted-foreground">
          <a href="#imkoniyatlar" className="hover:text-foreground">Imkoniyatlar</a>
          <a href="#savollar" className="hover:text-foreground">Savollar</a>
          <Link to="/auth" search={{ mode: "signup" }} className="hover:text-foreground">
            Boshlash
          </Link>
        </div>
      </div>
    </footer>
  );
}

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
        <Hero />
        <Pains />
        <Features />
        <Steps />
        <Leads />
        <Security />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
