import { createFileRoute } from "@tanstack/react-router";
import { PayrollSheet } from "@/components/PayrollSheet";

export const Route = createFileRoute("/_authenticated/tabel")({
  head: () => ({ meta: [{ title: "Ish haqi tabeli — MTG" }, { name: "description", content: "Xodimlar ish kunlari va oylik hisob-kitobi." }] }),
  component: () => <PayrollSheet />,
});
