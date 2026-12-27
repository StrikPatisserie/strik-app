import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { clip, endPath, popGraphicsState, pushGraphicsState, rectangle, type PDFDocument, type PDFPage } from 'pdf-lib';
import type { CrateRow } from './crateOverview';

export function destinationIcon(row: Pick<CrateRow, 'kind'|'name'>): keyof typeof marks | null {
  if (row.kind === 'shop') return 'strik';
  if (row.kind === 'customer' && /^(?:ah|albert\s*heijn)(?:$|[\s.,:/()–—-])/i.test(row.name.trim())) return 'ah';
  return null;
}

// Both original marks are on one 1300 × 564 sheet. Use PDF clipping so the
// source stays intact, and embed it only once even on a multi-page print.
const marks = {
  ah: { left: 80, top: 103, width: 370, height: 320 },
  strik: { left: 725, top: 162, width: 493, height: 243 },
};

export async function packingIcons(doc: PDFDocument) {
  const image = await doc.embedPng(await readFile(join(process.cwd(),'app','oliebollenshop','verdeeliconen.png')));
  return function draw(page: PDFPage, icon: keyof typeof marks, cx: number, cy: number, size: number) {
    const box = marks[icon];
    const scale = Math.min(size / box.width, size * .72 / box.height);
    const w = box.width * scale, h = box.height * scale;
    const x = cx - w/2, y = page.getHeight() - cy - h/2;
    page.pushOperators(pushGraphicsState(), rectangle(x,y,w,h), clip(), endPath());
    page.drawImage(image, { x: x - box.left * scale, y: y - (image.height - box.top - box.height) * scale,
      width: image.width * scale, height: image.height * scale });
    page.pushOperators(popGraphicsState());
  };
}
