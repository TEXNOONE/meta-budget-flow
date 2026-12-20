import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowRight, Boxes, Truck, Warehouse, Store, ScanBarcode, Wallet, CalendarDays, PiggyBank, FileBarChart, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { isShopHost } from "@/lib/shop.functions";

export const Route = createFileRoute("/")({
  beforeLoad: async () => { if (await isShopHost()) throw redirect({ to: "/shop", replace: true }); },
  head: () => ({
    meta: [
      { title: "MTG — savdo korxonasi uchun ERP tizimi" },
      { name: "description", content: "Xarid, markaziy ombor, filiallar, POS kassa, so'm va $ da pul oqimi, ish haqi va investitsiyani hisobga olgan foyda hisoboti." },
      { property: "og:title", content: "MTG — savdo korxonasi uchun ERP" },
      { property: "og:description", content: "Ta'minotchidan filial kassasigacha — butun savdo bitta tizimda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Truck, t: "Xarid", d: "Ta'minotchidan $ yoki so'mda xarid — tovar markaziy omborga tushadi." },
  { icon: Warehouse, t: "Markaziy ombor", d: "Qoldiqlar va filiallarga jo'natish hujjatlari." },
  { icon: Store, t: "Filiallar", d: "Har bir filial markaziy omborda nima nechta borligini ko'radi." },
  { icon: ScanBarcode, t: "POS kassa", d: "Chakana savdo so'mda, naqd va karta, kun yakuni hisoboti." },
  { icon: Wallet, t: "Pul oqimi", d: "Kirim/chiqim hujjatlari, so'm va dollar kassasi, kurs." },
  { icon: CalendarDays, t: "Ish haqi tabeli", d: "Ishlagan kunlar, bonus va ushlanmalar." },
  { icon: PiggyBank, t: "Investitsiya", d: "Kiritilgan sarmoya va jihozlarga sarf." },
  { icon: FileBarChart, t: "Oylik hisobot", d: "Sof foyda va investitsiyaga nisbatan haqiqiy foyda." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-hero">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Boxes className="size-5" /></span>{BRAND.name}
          </Link>
          <div className="flex gap-2">
            <Button asChild variant="ghost"><Link to="/auth" search={{ mode: "signin" }}>Kirish</Link></Button>
            <Button asChild variant="hero"><Link to="/auth" search={{ mode: "activate" }}>Birinchi kirish</Link></Button>
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-6 pb-16 pt-20 text-center">
        <p className="mx-auto mb-5 w-fit rounded-full border bg-card px-4 py-1.5 text-xs font-semibold">{BRAND.tagline}</p>
        <h1 className="mx-auto max-w-4xl text-5xl font-bold leading-tight md:text-6xl">Ta'minotchidan filial kassasigacha — <span className="text-primary">butun savdo bitta tizimda</span></h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">Xarid, ombor, filiallar, POS kassa, pul oqimi va oylik foyda. Har bir xodim faqat o'z lavozimiga tegishli bo'limni ko'radi.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Button asChild variant="hero" size="xl"><Link to="/auth" search={{ mode: "signin" }}>Tizimga kirish <ArrowRight /></Link></Button>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.t} className="rounded-2xl border bg-card p-6 shadow-card">
            <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><f.icon className="size-5" /></span>
            <p className="mt-4 font-display text-lg font-bold">{f.t}</p>
            <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
          </div>
        ))}
      </section>
      <section className="bg-ink py-20 text-ink-foreground">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <ShieldCheck className="mx-auto size-10 text-primary" />
          <h2 className="mt-4 text-4xl font-bold">Haqiqiy foyda — investitsiyadan keyin</h2>
          <p className="mx-auto mt-4 max-w-2xl opacity-80">20 000 $ investitsiya, 1 000 $ jihozga sarflandi, oy sof foydasi 1 500 $. MTG korxona qiymatini 20 500 $ deb hisoblaydi va haqiqiy foydani <b className="text-primary">500 $</b> deb ko'rsatadi.</p>
        </div>
      </section>
      <footer className="py-8 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} {BRAND.name}</footer>
    </div>
  );
}
