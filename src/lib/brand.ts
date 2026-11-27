export const BRAND = {
  name: "MTG",
  tagline: "Savdo korxonasi uchun ERP tizimi",
};

export type Currency = "USD" | "UZS";

export const fmtUZS = (n: number) => `${new Intl.NumberFormat("ru-RU").format(Math.round(n || 0))} so'm`;
export const fmtUSD = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n || 0);
export const fmtMoney = (n: number, currency: string = "UZS") => (currency === "USD" ? fmtUSD(n) : fmtUZS(n));
export const fmtNum = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round((n || 0) * 100) / 100);
