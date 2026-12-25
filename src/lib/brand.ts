export const BRAND = {
  name: "MTG",
  tagline: "Savdo korxonasi uchun ERP tizimi",
};

export type Currency = "USD" | "UZS";

export const fmtUZS = (n: number) => `${new Intl.NumberFormat("ru-RU").format(Math.round(n || 0))} so'm`;
export const fmtUSD = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n || 0);
export const fmtMoney = (n: number, currency: string = "UZS") => (currency === "USD" ? fmtUSD(n) : fmtUZS(n));
export const fmtNum = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round((n || 0) * 100) / 100);

/** Dates are written out by hand: browsers have no Uzbek month names and print "2026 M12 26". Always Tashkent time. */
const tashkent = (d: string | Date) => new Date(new Date(d).getTime() + 5 * 3600e3).toISOString();
export const fmtDate = (d: string | Date) => tashkent(d).slice(0, 10).split("-").reverse().join(".");
export const fmtDateTime = (d: string | Date) => `${fmtDate(d)} ${tashkent(d).slice(11, 16)}`;
