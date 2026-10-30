// Brand name is a placeholder until the owner picks a final name.
export const BRAND = {
  name: "Targetly",
  tagline: "Targetologlar uchun boshqaruv markazi",
};

export const LEAD_STATUSES = [
  { value: "new", label: "Yangi" },
  { value: "contacted", label: "Bog'lanildi" },
  { value: "qualified", label: "Qiziqqan" },
  { value: "won", label: "Sotildi" },
  { value: "lost", label: "Rad etdi" },
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number]["value"];

export const statusLabel = (s: string) => LEAD_STATUSES.find((x) => x.value === s)?.label ?? s;

export const fmtMoney = (n: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(n || 0);

export const fmtNum = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n || 0));
