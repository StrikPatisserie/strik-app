import { forecastCakeSizes } from "./salesArticles";
import type { SalesProduct } from "./forecast";

type Cake = { article: string; label: string; smallOnly?: boolean };
type Decoration = { name: string; perCake: number; approximate?: boolean };
type Group = { product: string; cakes: Cake[]; decorations: Decoration[] };
type ForecastRow = { currentProduct: SalesProduct; projection: number | null };
const one = (name: string): Decoration => ({ name, perCake: 1 });

const groups: Group[] = [
  { product: "Red Velvet", cakes: [{ article: "20100", label: "Red Velvet", smallOnly: true }],
    decorations: [one("Chocolade kerstbalstokje")] },
  { product: "Brownie Salty Caramel", cakes: [{ article: "20102", label: "Brownie", smallOnly: true }],
    decorations: [{ name: "Pure chocoladedriehoek", perCake: 6 }] },
  { product: "Framboyant", cakes: [{ article: "20101", label: "Framboyant", smallOnly: true }],
    decorations: [one("Chocoladester groot"), one("Chocoladester klein"), one("Ronde chocoladebal klein"), one("Schildje ‘Merry Christmas’")] },
  { product: "Kerstmarsepeintaarten", cakes: [{ article: "25831", label: "Marsepein chipolata" }, { article: "25832", label: "Marsepein kers/bitterkoek" }],
    decorations: [one("Chocoladeschild met kerstboompje")] },
  { product: "Kerstslagroomtaarten", cakes: [{ article: "25830", label: "Kerstslagroomtaart" }],
    decorations: [one("Chocoladeschild met kaarsje")] },
  { product: "Nougatinestertaart", cakes: [{ article: "20833", label: "Nougatinestertaart" }],
    decorations: [one("Chocolade kerstster XL")] },
  { product: "Kerstcheesecake", cakes: [{ article: "20106", label: "Kerstcheesecake", smallOnly: true }],
    decorations: [{ name: "Witte chocolade-crunchschots", perCake: 3, approximate: true }] },
  { product: "Kerstkroon", cakes: [{ article: "20830", label: "Kerstkroon" }],
    decorations: [{ name: "Melkchocoladerondje zonder opdruk", perCake: 6 }] },
];

export function chocolateDecorations(rows: ForecastRow[]) {
  return groups.map(group => {
    const parts = group.cakes.map(cake => {
      const variants = rows.filter(row => row.currentProduct.cashCode === cake.article)
        .map(row => ({ size: forecastCakeSizes(row.currentProduct)[0], quantity: row.projection }))
        .filter(row => !cake.smallOnly || row.size === "6-8")
        .sort((a, b) => parseInt(a.size || "0") - parseInt(b.size || "0"));
      const quantity = variants.length && variants.every(row => row.quantity !== null)
        ? variants.reduce((sum, row) => sum + (row.quantity ?? 0), 0) : null;
      return { label: cake.label, variants, quantity };
    });
    const cakes = parts.some(part => part.quantity === null) ? null : parts.reduce((sum, part) => sum + (part.quantity ?? 0), 0);
    return {
      product: group.product, smallOnly: !!group.cakes[0].smallOnly, parts, cakes,
      decorations: group.decorations.map(item => ({ ...item, total: cakes === null ? null : cakes * item.perCake })),
    };
  });
}
