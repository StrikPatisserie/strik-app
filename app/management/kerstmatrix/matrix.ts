export type MatrixArticle = { code: string; name: string; total: number; shop: number; named: number };
export type MatrixSnapshot = { revision: number; delivery: string; printed: string; namedOrders: number; distinctNames: number; items: MatrixArticle[] };
export const matrixKey = (delivery: string) => "kerst_verdeelmatrix_" + delivery;

export type Cell = { text: string; x: number; y: number; width: number; vertical: boolean };

function requireMatrix(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function quantity(text: string) {
  if (text === "-") return 0;
  requireMatrix(/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(text), "Onleesbare hoeveelheid.");
  return Math.round(Number(text.replaceAll(".", "").replace(",", ".")) * 1000);
}

// A page block ('Volgorde') contains the same customer columns over several pages.
// Each article's TOTAAL is for the entire report, even when printed in multiple blocks.
export function parseMatrix(pages: Cell[][]): MatrixSnapshot {
  const groups = new Map<number, string[]>();
  const named = new Set<string>();
  const names = new Set<string>();
  const items = new Map<string, MatrixArticle>();
  const seen = new Set<string>();
  let printed = "", delivery = "";
  for (const [index, cells] of pages.entries()) {
    const find = (pattern: RegExp) => cells.find(c => pattern.test(c.text));
    const total = find(/^TOTAAL$/i), article = find(/^Artikel$/), order = find(/^Volgorde\s*:/);
    const footer = find(/^Afdrukdatum:/i);
    const stamp = footer?.text.match(/(\d{1,2}) december (\d{4}) (\d\d:\d\d:\d\d)/i);
    const date = find(/^24\/12\/\d{4}$/)?.text;
    requireMatrix(order && total && article && footer && stamp && date && find(/^custom_verdeelmatrix 24-12$/i), "Onbekende verdeelmatrix.");
    const newPrinted = stamp[2] + "-12-" + stamp[1].padStart(2, "0") + "T" + stamp[3];
    requireMatrix(find(new RegExp("^Pagina:\\s*" + (index + 1) + " van " + pages.length + "$", "i")), "Onvolledige paginareeks.");
    requireMatrix((!printed || newPrinted === printed) && (!delivery || delivery === date.slice(-4) + "-12-24"), "Verschillende rapporten in één bestand.");
    printed = newPrinted;
    delivery = date.slice(-4) + "-12-24";
    const group = Number(cells.find(c => Math.abs(c.y - order.y) < 1 && c.x > order.x && /^\d+$/.test(c.text))?.text);
    requireMatrix(Number.isInteger(group) && group > 0, "Kolomgroep ontbreekt.");

    const body = cells.filter(c => !c.vertical && c.y > article.y + 2 && c.y < footer.y - 2);
    const codeLines = body.filter(c => Math.abs(c.x - article.x) < 2).sort((a,b) => a.y - b.y);
    const codes: Cell[] = [];
    for (const [i, line] of codeLines.entries()) {
      const previousLine = codeLines[i - 1];
      // Bake-it wraps a long article number at the right edge of the code column.
      const continuesCode = previousLine && previousLine.width >= 48 &&
        line.y - previousLine.y > 10 && line.y - previousLine.y < 13 &&
        !body.some(c => c.x > article.x + 5 && Math.abs(c.y - line.y) < 4);
      if (continuesCode) {
        requireMatrix(/^\d+$/.test(line.text), "Ongeldige voortzetting van het artikelnummer.");
        codes[codes.length - 1].text += line.text;
      } else {
        codes.push({...line});
      }
    }
    requireMatrix(codes.length > 0 && codes.every(c => /^\d+(?:\.\d+)?$/.test(c.text)), "Artikelnummer ontbreekt.");
    const firstLine = body.filter(c => c.x >= total.x - 12 && Math.abs(c.y - codes[0].y) < 4).sort((a,b) => a.x - b.x);
    requireMatrix(firstLine.length >= 2, "Klantkolommen ontbreken.");
    const edges = firstLine.map(c => c.x + c.width);
    const headers = edges.slice(1).map((right, i) => cells
      .filter(c => c.vertical && c.y < article.y && c.x > edges[i] && c.x <= right + 1)
      .sort((a,b) => b.x - a.x).map(c => c.text).join(" ").trim());
    if (groups.has(group)) requireMatrix(JSON.stringify(groups.get(group)) === JSON.stringify(headers), "Kolomkoppen zijn gewijzigd binnen een groep.");
    groups.set(group, headers);

    for (const [row, code] of codes.entries()) {
      const rowCells = body.filter(c => c.y >= code.y - 1 && c.y < (codes[row + 1]?.y ?? footer.y) - 1);
      const values = rowCells.filter(c => c.x >= total.x - 12).sort((a,b) => a.x - b.x);
      requireMatrix(values.length === edges.length && values.every((c,i) => Math.abs(c.x + c.width - edges[i]) < 2), "Onvolledige artikelregel.");
      const rowId = group + "/" + code.text;
      requireMatrix(!seen.has(rowId), "Artikel komt dubbel voor binnen dezelfde kolomgroep.");
      seen.add(rowId);
      const name = rowCells.filter(c => c.x > article.x + 5 && c.x < total.x - 12)
        .sort((a,b) => a.y - b.y || a.x - b.x).map(c => c.text).join(" ");
      const overall = quantity(values[0].text);
      const item = items.get(code.text) ?? {code:code.text, name, total:overall, shop:0, named:0};
      requireMatrix(name && item.name === name && item.total === overall, "Artikelgegevens of totaalkolom verschillen.");
      headers.forEach((header, i) => {
        const amount = quantity(values[i+1].text);
        if (!amount) return;
        requireMatrix(header, "Besteld aantal zonder klantkolom.");
        if (/^kerstklant\b/i.test(header)) item.shop += amount;
        else {
          item.named += amount;
          named.add(group + "/" + i);
          names.add(header.replace(/\s+/g, " ").trim().toLocaleLowerCase("nl"));
        }
      });
      items.set(code.text, item);
    }
  }
  requireMatrix(items.size && groups.size === Math.max(...groups.keys()), "De matrix is onvolledig.");
  for (const item of items.values()) {
    requireMatrix(item.total === item.shop + item.named, "De bestelkolommen sluiten niet aan op het artikeltotaal.");
    item.shop /= 1000; item.named /= 1000; item.total /= 1000;
  }
  return {revision:1, delivery, printed, namedOrders:named.size, distinctNames:names.size, items:[...items.values()].sort((a,b) => b.total - a.total || a.name.localeCompare(b.name, "nl"))};
}
