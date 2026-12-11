// Current Bake-it receipts. Suffixes are scoped to their printed parent article.
// Historical Cash-it sales and debtor exports can use different numbers.
const verified: Record<string, Record<string, string>> = {
  "20100": { "686": "6-8", "687": "10" },
  "20101": { "686": "6-8", "689": "12", "690": "12" },
  "20102": { "686": "6-8", "689": "12" },
  "20106": { "686": "6-8", "689": "12", "690": "12" },
  "20202": { "638": "6-8", "640": "10-12" },
  "20203": { "658": "6-8", "660": "10-12" },
  "20305": { "690": "12" },
  "20701": { "234": "8" },
  "25250": { "110": "10-12" },
  "25252": { "110": "10-12", "920": "14-16" },
  "25253": { "110": "10-12" },
  "25300": { "109": "4-6", "110": "10-12" },
  "25831": { "209": "6-8" },
  "30101": { "201": "8", "202": "10-12" },
  "30102": { "201": "8", "202": "10-12" },
  "30103": { "026": "cut14", "201": "8", "202": "10-12" },
  "30106": { "026": "cut14" },
  "30107": { "026": "cut14" },
  "30108": { "026": "cut14" },
  "30801": { "201": "8", "202": "10-12" },
};
export const verifiedCakeSize = (parent: string, suffix: string): string | undefined => verified[parent]?.[suffix];
export const cakeArticle = (code: string) => /^(?:20|25|30)\d{3}$/.test(code);
const normalize = (value: string) => value.toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();

export function cakeSize(label: string) {
  const clean = normalize(label);
  if (/^(?:gesneden\s+(?:in\s+)?)?14\s+punten\b/.test(clean)) return "cut14";
  const match = clean.match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*(?:personen|pers|p)\b/);
  if (!match) return;
  return match[2] ? match[1] + "-" + match[2] : match[1];
}

// Read the size field immediately following the catalog title, before customer notes.
export function printedCakeSize(description: string, catalogName: string) {
  const text = normalize(description);
  const title = normalize(catalogName);
  if (!title || !text.startsWith(title + " ")) return;
  return cakeSize(text.slice(title.length).trimStart());
}

export function cakeSizesOverlap(first: string, second: string): boolean {
  if (first === second) return true;
  if (first === "cut14" || second === "cut14") return false;
  const [a, b = a] = first.split("-").map(Number);
  const [c, d = c] = second.split("-").map(Number);
  return a <= d && c <= b;
}

export function acceptsCakeSize(target: string, actual: string): boolean {
  if (target === actual) return true;
  if (!/^\d+$/.test(actual) || !target.includes("-")) return false;
  const [min, max] = target.split("-").map(Number);
  return Number(actual) >= min && Number(actual) <= max;
}
