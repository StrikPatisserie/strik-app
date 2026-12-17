// Recognise an existing signature at the end of the letter, including the
// single-line version used in general templates. Keep a personal P.S. intact.
const closing = /(?:^|\n)[ \t]*(?:(?:(?:heel\s+)?veel\s+)?liefs[\s,!]*(?:van\s+)?)?roos\s*(?:&|en)\s*fien(?:[\s,.!]*(?:namens\s+(?:het\s+)?(?:management\s*)?team\s+(?:van\s+)?strik))?[\s,.!]*$/i;

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function paragraphs(text: string) {
  return text.split(/\n\s*\n/).filter(Boolean).map(part => `<p>${escapeHtml(part).replace(/\n/g, "<br>")}</p>`);
}

export function personalizeTemplate(value: string, name: string) {
  const firstName = name.trim().split(/\s+/)[0] || name;
  return value.replace(/\[voornaam\]|\{\{voornaam\}\}/gi, () => firstName);
}

function letterMarkup(text: string, year: number, recipient?: string) {
  let body = text.replace(/\r\n?/g, "\n").trim();
  let postscript = "";
  const ps = body.search(/\n[ \t]*p\.?s\.(?:\s|$)/i);
  if (ps >= 0 && closing.test(body.slice(0, ps))) {
    postscript = body.slice(ps).trim();
    body = body.slice(0, ps);
  }
  body = body.replace(closing, "").replace(/(?:^|\n)[ \t]*(?:(?:heel\s+)?veel\s+)?liefs[,! ]*$/i, "").trim();
  const greeting = body.match(/^(?:lieve|beste|hoi|hallo|dag) [^\n]{1,90}?(?:,|!)(?=[ \t]*\n|$)/i)?.[0];
  if (greeting) body = body.slice(greeting.length).trim();
  const sections = paragraphs(body);
  const ending = sections.pop() || "";
  return `<article class="letter">
  <header><img class="logo" src="/STRIK_LOGO_2021_BW.png" alt="Strik Patisserie Nijmegen" width="82" height="82"><span class="rule"></span><div class="letter-heading"><span class="season">Kerst ${year}</span>${recipient ? `<strong class="recipient">${escapeHtml(recipient)}</strong>` : ""}</div></header>
  ${greeting ? `<p class="greeting">${escapeHtml(greeting)}</p>` : ""}
  ${sections.join("")}
  <div${ending.length <= 550 ? ' class="ending"' : ""}>${ending}
    <footer><span class="ornament" aria-hidden="true"><img src="/evaluation-icons/kerst.svg" alt="" width="50" height="50"></span>
      <div><span class="love">Liefs,</span><strong>Roos &amp; Fien</strong><span class="team">namens team Strik</span></div>
    </footer>
  </div>
  ${paragraphs(postscript).join("")}
</article>`;
}

function printDocument(title: string, letters: string) {
  return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><link rel="stylesheet" href="/kerstbrieven/brief.css"></head>
<body><main>${letters}</main></body></html>`;
}

export function christmasLetterPage(text: string, name: string, year: number) {
  return printDocument(`Kerstbrief ${name} ${year}`, letterMarkup(text, year));
}

export function christmasLetterBatchPage(letters: {name: string; text: string; mode: "general" | "personal"}[], title: string, year: number) {
  return printDocument(`Kerstbrieven ${title} ${year}`, letters.map(letter =>
    letterMarkup(letter.mode === "general" ? personalizeTemplate(letter.text, letter.name) : letter.text, year, letter.name)
  ).join(""));
}

export async function showLetterDocument(letterWindow: Window, html: string, afterPrint?: () => void) {
  if (letterWindow.closed) return;
  const doc = letterWindow.document;
  doc.open();
  doc.write(html);
  const stylesheet = doc.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');
  const styled = new Promise<void>(resolve => {
    if (!stylesheet || stylesheet.sheet) { resolve(); return; }
    stylesheet.addEventListener("load", () => resolve(), { once: true });
    stylesheet.addEventListener("error", () => resolve(), { once: true });
  });
  doc.close();
  if (!afterPrint) return;
  let finishWaiting!: () => void;
  const closed = new Promise<void>(resolve => { finishWaiting = resolve; });
  letterWindow.addEventListener("pagehide", finishWaiting, { once: true });
  try {
    await Promise.race([styled, closed]);
    if (letterWindow.closed) return;
    const resources = [
      doc.fonts.load("11pt Gotham"), doc.fonts.load("600 11pt Gotham"), doc.fonts.load("26pt Butterscotch"),
      ...Array.from(doc.images, image => image.decode()),
    ];
    await Promise.race([Promise.allSettled(resources), closed]);
  } finally {
    letterWindow.removeEventListener("pagehide", finishWaiting);
  }
  if (letterWindow.closed || letterWindow.document !== doc) return;
  letterWindow.focus();
  letterWindow.print();
  afterPrint();
}
