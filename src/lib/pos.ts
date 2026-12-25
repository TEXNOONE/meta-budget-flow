export type CartLine = { product_id: string; name: string; unit: string; price: number; qty: number; max: number };
export const lineSum = (l: { price: number; qty: number }) => Math.round(l.price * l.qty);
export const cartGross = (c: CartLine[]) => c.reduce((a, l) => a + lineSum(l), 0);

/** Adds `n` of a product, never past what the branch has. */
export function addToCart(cart: CartLine[], p: Omit<CartLine, "qty">, n = 1): CartLine[] {
  const ex = cart.find((l) => l.product_id === p.product_id);
  const qty = Math.min(p.max, (ex?.qty ?? 0) + n);
  if (qty <= 0) return cart;
  return ex ? cart.map((l) => (l === ex ? { ...l, ...p, qty } : l)) : [...cart, { ...p, qty }];
}
export const setCartQty = (cart: CartLine[], id: string, qty: number) => cart.map((l) => (l.product_id === id ? { ...l, qty: Math.max(0, Math.min(l.max, qty)) } : l)).filter((l) => l.qty > 0);

/** Banknote amounts a customer is likely to hand over for this total. */
export function cashHints(total: number): number[] {
  const up = [1000, 5000, 10000, 50000, 100000, 200000].map((n) => Math.ceil(total / n) * n);
  return [...new Set([total, ...up])].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 5);
}

export type PrinterSettings = { auto: boolean; width: 80 | 58; footer: string };
export const DEFAULT_PRINTER: PrinterSettings = { auto: true, width: 80, footer: "Xaridingiz uchun rahmat!" };
const KEY = "mtg-pos-printer-v1";
export function loadPrinter(): PrinterSettings {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<PrinterSettings>; return { auto: v.auto ?? true, width: v.width === 58 ? 58 : 80, footer: typeof v.footer === "string" ? v.footer : DEFAULT_PRINTER.footer }; } catch { return DEFAULT_PRINTER; }
}
export function savePrinter(s: PrinterSettings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

export type Receipt = {
  branch: { name: string; address: string | null; phone: string | null }; number: number; date: string; cashier: string | null; payment: string; returnOf: number | null;
  items: { name: string; unit: string; qty: number; price: number; list: number }[]; total: number; discount: number; given: number | null;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const num = (n: number) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(n).replace(/\s/g, " ");
const when = (iso: string) => { const t = new Date(new Date(iso).getTime() + 5 * 3600e3).toISOString(); return `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`; };

/** Receipt for a thermal printer. The paper is 80 or 58 mm wide; the printable part is 72 or 48 mm. */
export function receiptHtml(r: Receipt, s: PrinterSettings): string {
  const row = (a: string, b: string, cls = "") => `<div class="r ${cls}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const back = r.returnOf !== null, total = Math.abs(r.total);
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Chek ${r.number}</title><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{background:#fff;color:#000}
body{width:${s.width === 58 ? 48 : 72}mm;margin:0 auto;padding:1mm 0 6mm;font:${s.width === 58 ? 11 : 13}px/1.35 Arial,Helvetica,sans-serif}
h1{font-size:1.6em;text-align:center;line-height:1.15;overflow-wrap:anywhere}.c{text-align:center}.r{display:flex;justify-content:space-between;gap:3mm}.r span:last-child{white-space:nowrap;text-align:right}
hr{border:0;border-top:1px dashed #000;margin:1.5mm 0}.i{margin-bottom:1mm}.i b{display:block;overflow-wrap:anywhere}.t{font-size:1.45em;font-weight:700}.b{font-weight:700}
</style></head><body>
<h1>${esc(r.branch.name)}</h1>${r.branch.address ? `<p class="c">${esc(r.branch.address)}</p>` : ""}${r.branch.phone ? `<p class="c">Tel: ${esc(r.branch.phone)}</p>` : ""}
<hr>${back ? `<p class="c b">QAYTARISH CHEKI</p>` : ""}${row(`Chek №${r.number}`, when(r.date))}${back ? row("Asosiy chek", `№${r.returnOf}`) : ""}${r.cashier ? row("Kassir", r.cashier) : ""}
<hr>${r.items.map((i) => `<div class="i"><b>${esc(i.name)}</b>${row(`${num(i.qty)} ${i.unit} x ${num(Math.abs(i.list))}`, num(Math.round(i.qty * Math.abs(i.list))))}</div>`).join("")}
<hr>${r.discount > 0 ? row("Summa", num(total + r.discount)) + row("Chegirma", `-${num(r.discount)}`) : ""}${row(back ? "QAYTARILDI" : "JAMI", `${num(total)} so'm`, "t")}
${row("To'lov", r.payment === "card" ? "Karta" : "Naqd")}${r.given !== null && r.given > total ? row("Berildi", num(r.given)) + row("Qaytim", num(r.given - total), "b") : ""}
${s.footer.trim() ? `<hr><p class="c">${esc(s.footer.trim())}</p>` : ""}</body></html>`;
}

/** Sends a page to the printer from a hidden frame, sized to its own length so the paper is not wasted. */
export function printHtml(html: string): Promise<void> {
  return new Promise((done, fail) => {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;left:-10000px;top:0;width:400px;height:1000px;border:0";
    f.setAttribute("aria-hidden", "true"); f.title = "Chek";
    f.onload = () => {
      try {
        const w = f.contentWindow, d = f.contentDocument;
        if (!w || !d) throw new Error("Chek oynasi ochilmadi");
        const wide = d.body.offsetWidth > 230 ? 80 : 58, mm = Math.ceil((d.body.scrollHeight * 25.4) / 96) + 4;
        const st = d.createElement("style"); st.textContent = `@page{size:${wide}mm ${mm}mm;margin:0}`; d.head.append(st);
        w.onafterprint = () => setTimeout(() => f.remove(), 500);
        setTimeout(() => f.remove(), 120_000);
        w.focus(); w.print(); done();
      } catch (e) { f.remove(); fail(e instanceof Error ? e : new Error("Chek chiqmadi")); }
    };
    f.srcdoc = html; document.body.append(f);
  });
}
