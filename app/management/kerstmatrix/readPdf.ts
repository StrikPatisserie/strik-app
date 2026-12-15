import { parseMatrix, type Cell } from "./matrix";

export async function readMatrixPdf(bytes: Uint8Array) {
  const canvas = await import("@napi-rs/canvas");
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.DOMMatrix ||= canvas.DOMMatrix;
  globals.ImageData ||= canvas.ImageData;
  globals.Path2D ||= canvas.Path2D;
  const { getDocument, Util } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({data:bytes, useSystemFonts:true, isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 1500) throw new Error("Te veel pagina’s.");
    const pages: Cell[][] = [];
    for (let i=1; i<=pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({scale:1});
      const {items} = await page.getTextContent();
      const cells: Cell[] = [];
      for (const item of items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const [a,b,,,x,y] = Util.transform(viewport.transform, item.transform);
        cells.push({text:item.str.trim(),x,y,width:item.width,vertical:Math.abs(b)>Math.abs(a)});
      }
      pages.push(cells);
      page.cleanup();
    }
    return parseMatrix(pages);
  } finally { await task.destroy(); }
}
