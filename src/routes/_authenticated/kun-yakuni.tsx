import { TelegramSections, PAGE_REPORTS } from "@/components/TelegramChannels";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { AppShell, useMe } from "@/components/AppShell";
import { Table, useOpenShift } from "@/components/erp";
import { ShiftClose } from "@/components/PosTabs";
import { DaySettlement } from "@/components/DaySettlement";
import { DocPdf } from "@/components/DocPdf";
import { Button } from "@/components/ui/button";
import { getDayEnd } from "@/lib/day-end.functions";
import { fmtUZS } from "@/lib/brand";

const dayEndQuery = (userId: string) => queryOptions({
  queryKey: ["day-end", userId],
  queryFn: () => getDayEnd(),
});

export const Route = createFileRoute("/_authenticated/kun-yakuni")({
  head: () => ({ meta: [
    { title: "Kun yakuni — MTG" },
    { name: "description", content: "Filial kassa yakunlari, haqiqiy naqd va karta qabul qilish va umumiy kunni yopish." },
    { property: "og:title", content: "Kun yakuni — MTG" },
    { property: "og:description", content: "Barcha filial hisobotlari va markaziy depozitga qabul qilingan pullar." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(dayEndQuery(context.user.id)); },
  component: Page,
  errorComponent: DayEndError,
  notFoundComponent: () => <p>Kun yakuni hisoboti topilmadi.</p>,
});

function DayEndError() {
  const router = useRouter();
  return <div role="alert" className="p-6"><p>Kun yakuni hisobotlari yuklanmadi.</p><Button className="mt-3" onClick={() => router.invalidate()}>Qayta urinish</Button></div>;
}

function Page() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(dayEndQuery(user.id));
  return <AppShell title="Kun yakuni" roles={["owner", "seo", "cashier", "branch_manager"]}>
    {data.manager ? <DaySettlement data={data} /> : <BranchDayEnd data={data} />}
    <div className="mt-6"><TelegramSections reports={PAGE_REPORTS.dayEnd} /></div>
  </AppShell>;
}

function BranchDayEnd({ data }: { data: Awaited<ReturnType<typeof getDayEnd>> }) {
  const me = useMe().data;
  const branch = me?.branchId ?? "";
  const shift = useOpenShift(branch);
  const names = new Map(data.branches.map((b) => [b.id, b.name]));
  return <>
    {shift.data ? <ShiftClose branch={branch} shift={shift.data} /> : <p className="mb-4 text-muted-foreground">Ochiq smena yo'q.</p>}
    <h2 className="mb-3 mt-6 font-display text-lg font-bold">Kunlik sotuv hisobotlari</h2>
    <Table head={["Sana", "Filial", "Naqd", "Karta", "Kutilgan naqd", "Kassir sanagan naqd", "Farq", ""]} empty={data.shifts.length === 0}>
      {data.shifts.map((s) => {
        const expected = Number(s.opening_cash) + Number(s.cash_sales) - Number(s.cash_out);
        const diff = Number(s.closing_cash ?? 0) - expected;
        return <tr key={s.id} className="border-t">
          <td className="p-3 text-xs">{new Date(s.closed_at ?? s.opened_at).toLocaleDateString("uz-UZ", { timeZone: "Asia/Tashkent" })}</td>
          <td className="p-3">{names.get(s.branch_id)}</td><td className="p-3">{fmtUZS(Number(s.cash_sales))}</td><td className="p-3">{fmtUZS(Number(s.card_sales))}</td>
          <td className="p-3">{fmtUZS(expected)}</td><td className="p-3">{fmtUZS(Number(s.closing_cash ?? 0))}</td>
          <td className={`p-3 font-semibold ${diff < 0 ? "text-destructive" : "text-foreground"}`}>{fmtUZS(diff)}</td><td className="p-2"><DocPdf kind="shift" id={s.id} /></td>
        </tr>;
      })}
    </Table>
  </>;
}
