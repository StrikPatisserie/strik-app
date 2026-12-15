import type { InvoiceSnapshot } from "./invoices";

type OrderRow = { article: string; description: string; quantity: number; unit: number | null; total: number | null; subtext?: boolean };
export type Entry = {
  id: string; customerName: string; delivery: string; rows: OrderRow[];
  subtotal: number | null; total: number | null; difference: number | null;
  notes: string; priceAgreement: string; invoiceInfo: string; importantNotes: string;
  paidInStore: boolean; fromWebshop?: boolean; paymentMethod?: "invoice" | "store"; warnings: string[];
};
type PriceRow = OrderRow & { unitIncl: number | null; rate: number };
const rounded = (value: number) => Math.sign(value) * Math.round(Math.abs(value));
const withVat = (net: number | null, rate: number) => net === null ? null : rounded(net * (100 + rate) / 100);
const cents = (dutch: string) => rounded(Number(dutch.replace(/\./g, "").replace(",", ".")) * 100);

export function entryPrices(entry: Entry, invoice: InvoiceSnapshot | null) {
  if (invoice && invoice.orderId === entry.id) {
    const rows: PriceRow[] = invoice.billing.rows.map(row => ({
      article: "", description: row.description, quantity: row.quantity, rate: row.vat,
      unit: rounded(row.unit / 100), total: row.net,
      unitIncl: row.unitGross === undefined ? rounded(row.unit * (100 + row.vat) / 10000) : rounded(row.unitGross / 100),
    }));
    return { rows, net: invoice.billing.net, gross: invoice.billing.gross, fromInvoice: true };
  }

  const rows: PriceRow[] = entry.rows.map(row => {
    const delivery = row.description.match(/^Bezorgkosten · .* · €\s*([\d.,]+) incl\. btw$/i);
    return { ...row, rate: 9, unitIncl: delivery ? cents(delivery[1]) : withVat(row.unit, 9) };
  });
  // Older corrected orders keep their inclusive voucher prices in the order text.
  const unpricedLines = entry.notes.split(/\r?\n/).filter(line => /^\d+\s*[×x]/.test(line.trim()));
  const explicitRows: PriceRow[] = [];
  for (const line of unpricedLines) {
    const match = line.trim().match(/^(\d+)\s*[×x]\s*(.+?) · €\s*([\d.,]+) p\.s\. incl\. (0|9|21)% btw$/i);
    if (!match) continue;
    const quantity = Number(match[1]), rate = Number(match[4]), unitIncl = cents(match[3]);
    explicitRows.push({ article: "", description: match[2], quantity, rate, unitIncl,
      unit: rounded(unitIncl * 100 / (100 + rate)), total: rounded(unitIncl * quantity * 100 / (100 + rate)) });
  }
  if (!rows.length && explicitRows.length && explicitRows.length === unpricedLines.length) {
    return { rows: explicitRows, net: entry.total, gross: explicitRows.reduce((n, row) => n + row.quantity * row.unitIncl!, 0), fromInvoice: false };
  }
  return { rows, net: entry.total, gross: withVat(entry.total, 9), fromInvoice: false };
}
