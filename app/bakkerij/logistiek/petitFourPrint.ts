export const PETIT_FOUR_MINT = "#c3d3bc";
export type PetitFourDesign = {
  number: string;
  caption: string;
  widthCm: number;
  quantity: number;
  shape: "square" | "round";
};

export function petitFourDesignError(design: PetitFourDesign): string {
  if (!design.number.trim() || design.number.trim().length > 12) return "Vul een cijfer of kort getal in (maximaal 12 tekens).";
  if (design.caption.trim().length > 32) return "Houd de tekst kort: maximaal 32 tekens.";
  if (!Number.isFinite(design.widthCm) || design.widthCm < 1 || design.widthCm > 4) return "Kies een breedte van 1 tot en met 4 cm.";
  if (!Number.isSafeInteger(design.quantity) || design.quantity < 1 || design.quantity > 1000) return "Kies een heel aantal van 1 tot en met 1.000 prints.";
  if (!["square", "round"].includes(design.shape)) return "Kies rond of vierkant.";
  return "";
}

export function petitFourPrintLayout(design: PetitFourDesign) {
  const error = petitFourDesignError(design);
  if (error) throw new Error(error);
  const sizeMm = design.widthCm * 10;
  const gapMm = 1;
  // A4 with 10 mm margins; reserve a little extra vertical room for rounding.
  const columns = Math.floor((190 + gapMm) / (sizeMm + gapMm));
  const rows = Math.floor((275 + gapMm) / (sizeMm + gapMm));
  const perPage = columns * rows;
  const pages = Array.from({ length: Math.ceil(design.quantity / perPage) }, (_, index) => Math.min(perPage, design.quantity - index * perPage));
  return { sizeMm, gapMm, columns, rows, perPage, pages };
}

let fontReady: Promise<FontFace> | undefined;
async function loadPrintFont() {
  if (!fontReady) fontReady = new FontFace("StrikPrintGotham", 'url("/fonts/Gotham%20Bold.otf")', { weight: "800" }).load()
    .then(font => { document.fonts.add(font); return font; })
    .catch(error => { fontReady = undefined; throw error; });
  return fontReady;
}

export async function renderPetitFourDesign(design: PetitFourDesign): Promise<string> {
  const error = petitFourDesignError(design);
  if (error) throw new Error(error);
  await loadPrintFont();
  // Rasterize the actual Strik font at 600 dpi: print windows need no external
  // font and the mint background also prints when browser backgrounds are off.
  const side = Math.ceil(design.widthCm / 2.54 * 600);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Het printvoorbeeld kon niet worden gemaakt.");
  context.fillStyle = PETIT_FOUR_MINT;
  if (design.shape === "round") {
    context.beginPath(); context.arc(side / 2, side / 2, side / 2, 0, Math.PI * 2); context.fill();
  } else context.fillRect(0, 0, side, side);
  context.fillStyle = "#263b30";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  const line = (text: string, maximumSize: number, centerY: number, maxWidth: number) => {
    let size = maximumSize;
    context.font = `800 ${size}px StrikPrintGotham`;
    const width = context.measureText(text).width;
    if (width > maxWidth) size *= maxWidth / width;
    context.font = `800 ${size}px StrikPrintGotham`;
    const metrics = context.measureText(text);
    context.fillText(text, side / 2, centerY + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
  };
  const caption = design.caption.trim();
  line(design.number.trim(), side * .58, side * (caption ? .42 : .5), side * .78);
  if (caption) line(caption, side * .15, side * .73, side * .70);
  return canvas.toDataURL("image/png");
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function createPetitFourPrintHtml(design: PetitFourDesign, image: string) {
  const layout = petitFourPrintLayout(design);
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image)) throw new Error("Het printvoorbeeld ontbreekt. Probeer opnieuw.");
  const label = escapeHtml([design.number.trim(), design.caption.trim()].filter(Boolean).join(" "));
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Petitfourprint · ${label}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #edf1e9; color: #263b30; font-family: Arial, sans-serif; }
    header { padding: 22px; background: #fffdf8; border-bottom: 1px solid #d6dfd0; }
    h1 { font-size: 22px; margin: 0 0 8px; } p { font-size: 13px; line-height: 1.6; margin: 5px 0; }
    button { border: 0; border-radius: 24px; padding: 12px 24px; margin: 12px 8px 0 0; background: #c3d3bc; color: #263b30; font: bold 14px Arial; cursor: pointer; }
    button:disabled { opacity: .4; cursor: wait; }
    .print-page { display: grid; grid-template-columns: repeat(${layout.columns}, ${layout.sizeMm}mm); grid-auto-rows: ${layout.sizeMm}mm; gap: ${layout.gapMm}mm; align-content: start; width: 190mm; margin: 24px auto; background: white; box-shadow: 0 4px 24px #263b3015; }
    .tile { display: block; width: ${layout.sizeMm}mm; height: ${layout.sizeMm}mm; }
    @media print {
      body { background: white; } header { display: none; }
      .print-page { margin: 0; box-shadow: none; break-after: page; page-break-after: always; }
      .print-page:last-child { break-after: auto; page-break-after: auto; }
      .tile { break-inside: avoid; page-break-inside: avoid; }
    }
  </style></head><body><header><h1>${label} · ${design.quantity} petitfourprints</h1>
    <p>${design.widthCm.toLocaleString("nl-NL")} × ${design.widthCm.toLocaleString("nl-NL")} cm · ${design.shape === "round" ? "rond" : "vierkant"} · ${layout.pages.length} ${layout.pages.length === 1 ? "A4-vel" : "A4-vellen"}</p>
    <p>Print op <strong>100% / ware grootte</strong>, zonder kop- en voetteksten. Dit losse ontwerp verandert geen bestellingen of printstatussen.</p>
    <button onclick="window.close()">Terug naar ontwerp</button><button id="print-design" disabled onclick="window.print()">Afdrukken</button><p id="status" role="status">Prints laden…</p>
  </header><main>${layout.pages.map(count => `<section class="print-page">${Array.from({ length: count }, () => `<img class="tile" src="${image}" alt="${label}">`).join("")}</section>`).join("")}</main>
  <script>
    function ready() {
      var images = Array.from(document.querySelectorAll('main img'));
      var valid = images.every(function(image) { return image.complete && image.naturalWidth > 0; });
      document.getElementById('print-design').disabled = !valid;
      document.getElementById('status').textContent = valid ? 'Klaar om af te drukken' : 'Prints nog niet geladen. Open het printvel opnieuw als dit blijft staan.';
    }
    document.querySelectorAll('main img').forEach(function(image) { image.addEventListener('load', ready); image.addEventListener('error', ready); });
    ready();
  </script></body></html>`;
}
