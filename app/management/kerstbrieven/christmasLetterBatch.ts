import {
  christmasEmployeeProfile, employeeLetterMode, findChristmasEmployee,
  type ChristmasLetterCategory, type ChristmasLetterMode, type ChristmasLettersState,
} from "./christmasLettersTypes";

export type LetterRecipient = { id: string; name: string; category: ChristmasLetterCategory; mode: ChristmasLetterMode };
export type BatchLetter = LetterRecipient & { text: string; revision: string; printCount: number };
export type PrintReceipt = Omit<BatchLetter, "text">;

export function prepareLetterBatch(state: ChristmasLettersState, year: number, recipients: unknown): BatchLetter[] {
  if (!Array.isArray(recipients) || !recipients.length) throw Error("Kies ten minste één medewerker.");
  const seen = new Set<string>();
  return recipients.map(row => {
    if (!row || typeof row.id !== "string" || seen.has(row.id)) throw Error("Ongeldige medewerkersselectie.");
    seen.add(row.id);
    const employee = findChristmasEmployee(state, row.id);
    if (!employee) throw Error("De medewerkerslijst is gewijzigd. Open de lijst opnieuw.");
    const { name, category } = christmasEmployeeProfile(state, employee);
    const active = state.employeeOverrides[row.id]?.activeForLetters ??
      ("currentlyActive" in employee ? employee.currentlyActive : employee.activeForLetters);
    const mode = employeeLetterMode(state, row.id, category, year);
    if (!active || row.name !== name || row.mode !== mode || row.category !== category) {
      throw Error(`De briefkeuze voor ${name} is gewijzigd. Open de lijst opnieuw.`);
    }
    const draft = mode === "general" ? state.categoryTemplatesByYear[year]?.[category] : state.draftsByYear[year]?.[row.id];
    if (!draft?.text.trim()) throw Error(`De brief voor ${name} is leeg.`);
    const record = state.generalPrintsByYear[year]?.[row.id];
    const printCount = mode === "personal" ? draft.printCount : record?.templateUpdatedAt === draft.updatedAt ? record.printCount : 0;
    return { id: row.id, name, category, mode, text: draft.text, revision: draft.updatedAt, printCount };
  });
}

// The existing state store commits these changes together and checks its revision.
export function confirmLetterBatch(state: ChristmasLettersState, year: number, letters: BatchLetter[], receipts: unknown, now: string): ChristmasLettersState {
  if (!Array.isArray(receipts) || receipts.length !== letters.length) throw Error("De afdrukselectie klopt niet.");
  const drafts = { ...state.draftsByYear[year] };
  const prints = { ...state.generalPrintsByYear[year] };
  const overrides = { ...state.employeeOverrides };
  for (const [index, letter] of letters.entries()) {
    const receipt = receipts[index];
    if (receipt?.id !== letter.id || receipt.revision !== letter.revision || receipt.printCount !== letter.printCount) {
      throw Error(`De brief of afdrukstatus van ${letter.name} is veranderd. Controleer de groep opnieuw.`);
    }
    if (letter.mode === "general") {
      prints[letter.id] = { printedAt: now, printCount: letter.printCount + 1, templateUpdatedAt: letter.revision };
    } else {
      drafts[letter.id] = { ...drafts[letter.id], printedAt: now, printCount: letter.printCount + 1 };
    }
    const override = overrides[letter.id];
    overrides[letter.id] = { ...override, stageByYear: { ...override?.stageByYear, [year]: "Geprint" } };
  }
  return { ...state, employeeOverrides: overrides, draftsByYear: { ...state.draftsByYear, [year]: drafts }, generalPrintsByYear: { ...state.generalPrintsByYear, [year]: prints } };
}
