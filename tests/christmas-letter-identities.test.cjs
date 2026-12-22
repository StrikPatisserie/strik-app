const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

function load(file, imports) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, require: (name) => imports[name], process: { env: {} }, URL });
  return exports;
}

test("correcting a profile preserves personal notes and separates letters for the same first name", async () => {
  const folder = "app/management/kerstbrieven/";
  const types = load(folder + "christmasLettersTypes.ts", {});
  const history = load("app/lib/historicalChristmasLetters.ts", {
    "server-only": {},
    "../management/kerstbrieven/historicalChristmasLetters.generated.json": [
      { id: "bakery-letter", recipient: "Lys", year: 2022 },
      { id: "shop-letter", recipient: "Lysanne", year: 2025 },
      { id: "unassigned", recipient: "Lys", year: 2021 },
    ],
    "../management/kerstbrieven/historicalChristmasLetters2025.generated.json": [],
  });
  let state = types.normalizeChristmasLettersState({
    knownTamigoEmployees: [{ id: "shop", name: "Lysanne Rutten", currentlyActive: true }],
    manualEmployees: [
      { id: "bakery", name: "Lysanne", location: "Bakkerij", activeForLetters: false },
      { id: "chocolatier", name: "Kinberly", role: "Chocolatier" },
    ],
    historicalLetterOwners: { "bakery-letter": "bakery", "shop-letter": "shop" },
    notesByYear: { 2026: { chocolatier: [{ id: "note", text: "Test" }] } },
  });
  const api = load("app/api/christmas-letters/route.ts", {
    "next/server": { NextResponse: Response },
    "../../lib/auth/access": { hasFullAccess: () => true },
    "../../lib/auth/session": { getCurrentProfile: () => ({}) },
    "../../tamigoApi": { getChristmasLetterTamigoEmployees: () => [] },
    "../../lib/christmasLettersStorage": {
      readChristmasLettersState: () => state,
      writeChristmasLettersState: (updated) => state = types.normalizeChristmasLettersState(updated),
    },
    "../../lib/historicalChristmasLetters": history,
    "../../management/kerstbrieven/christmasLetterBatch": load(folder + "christmasLetterBatch.ts", {"./christmasLettersTypes": types}),
    "../../management/kerstbrieven/christmasLettersTypes": types,
  });
  const base = "https://example.test/api/christmas-letters?year=2026";
  function edit(employeeId, fields) {
    return api.POST(new Request(base, { method: "POST", body: JSON.stringify({ action: "update-employee", employeeId, ...fields }) }));
  }
  assert.equal((await edit("chocolatier", { name: " " })).status, 400);
  const updated = await (await edit("chocolatier", { name: "Kimberly" })).json();
  const person = updated.employees.find((employee) => employee.id === "chocolatier");
  assert.equal(person.name, "Kimberly");
  assert.equal(person.notes[0].id, "note");
  assert.equal(person.role, "Chocolatier");
  const saveDraft = (text, baseUpdatedAt) => api.POST(new Request(base, {
    method: "POST",
    body: JSON.stringify({ action: "save-draft", year: 2026, employeeId: "chocolatier", text, baseUpdatedAt }),
  }));
  const firstSave = await (await saveDraft("Eerste versie.", "")).json();
  assert.equal(firstSave.savedDraft.text, "Eerste versie.");
  const longLetter = "Lieve collega,\n\n" + "Dank je wel! ".repeat(1200) + "\n\nOok de laatste alinea blijft staan. 🎄";
  const secondSave = await (await saveDraft(longLetter, firstSave.savedDraft.updatedAt)).json();
  assert.equal(secondSave.savedDraft.text, longLetter);
  assert.equal((await saveDraft("Verouderd tabblad", "")).status, 409);
  const tooLong = "x".repeat(types.MAX_CHRISTMAS_LETTER_LENGTH + 1);
  assert.equal((await saveDraft(tooLong, secondSave.savedDraft.updatedAt)).status, 400);
  const saveTemplate = text => api.POST(new Request(base, {
    method: "POST",
    body: JSON.stringify({ action: "save-category-template", year: 2026, category: "hulp-winkel", text }),
  }));
  const template = longLetter.padEnd(types.MAX_CHRISTMAS_LETTER_LENGTH, "x");
  assert.equal((await saveTemplate(template)).status, 200);
  assert.equal((await saveTemplate(tooLong)).status, 400);
  assert.equal(state.categoryTemplatesByYear[2026]["hulp-winkel"].text, template);
  const reopened = await (await api.GET(new Request(base + "&draftFor=chocolatier"))).json();
  assert.deepEqual(reopened.draft, secondSave.savedDraft);
  const employee = types.findChristmasEmployee(state, "chocolatier");
  const {name, category} = types.christmasEmployeeProfile(state, employee);
  const postGroup = (action, recipients) => api.POST(new Request(base, { method: "POST", body: JSON.stringify({ action, recipients, year: 2026 }) }));
  const snapshot = JSON.stringify(state);
  const prepared = await postGroup("prepare-print-batch", [{id: employee.id, name, category, mode:"personal"}]);
  assert.equal(prepared.status, 200);
  assert.match(prepared.headers.get("cache-control"), /no-store/);
  const {letters} = await prepared.json();
  assert.equal(letters[0].text, secondSave.savedDraft.text);
  assert.equal(JSON.stringify(state), snapshot);
  const receipts = letters.map(({text, ...receipt}) => receipt);
  assert.equal((await postGroup("confirm-print-batch", receipts)).status, 200);
  assert.equal((await postGroup("confirm-print-batch", receipts)).status, 409);
  assert.equal(state.draftsByYear[2026][employee.id].printCount, 1);
  assert.equal(state.draftsByYear[2026][employee.id].text, longLetter);
  const renamed = await (await edit("shop", { name: "Lysanne", location: "Lent" })).json();
  assert.equal(state.knownTamigoEmployees[0].name, "Lysanne Rutten");
  assert.equal(renamed.employees.find((e) => e.id === "shop").location, "Lent");
  assert.equal(renamed.employees.find((e) => e.id === "bakery").activeForLetters, false);
  for (const [id, letter, year] of [["shop", "shop-letter", 2025], ["bakery", "bakery-letter", 2022]]) {
    assert.deepEqual(renamed.employees.find((e) => e.id === id).previousYears, [year]);
    const response = await api.GET(new Request(base + "&historyFor=other-name&employeeId=" + id));
    assert.deepEqual((await response.json()).letters.map((entry) => entry.id), [letter]);
  }
  assert.equal((await api.GET(new Request(base + "&historyFor=Lysanne"))).status, 404);
});

test("a group print uses the selected year's assigned letters and registers the whole selection exactly once", () => {
  const folder = "app/management/kerstbrieven/";
  const types = load(folder + "christmasLettersTypes.ts", {});
  const { prepareLetterBatch, confirmLetterBatch } = load(folder + "christmasLetterBatch.ts", {"./christmasLettersTypes": types});
  const { christmasLetterBatchPage } = load(folder + "christmasLetterPage.ts", {});
  const group = "hulp-winkel";
  const person = (id, name, mode) => ({id, name, category: group, mode});
  const people = [person("a", "Sam Noord", "general"), person("b", "Sam Zuid", "personal")];
  const template = { text: "Lieve [voornaam],\n\nBedankt {{voornaam}}!", updatedAt: "v1", printCount: 0 };
  const draft = { text: "Hoi Sam,\n\nJouw eigen brief met <kerstwens>.", updatedAt: "v2", printCount: 1 };
  const state = {
    ...types.emptyChristmasLettersState(),
    manualEmployees: [...people.map(p => ({...p, activeForLetters:true})), {...person("c","Oud","general"), activeForLetters:false}],
    employeeOverrides: {a:{letterModeByYear:{2026:"general"}}},
    categoryTemplatesByYear: {2026:{[group]:template}},
    draftsByYear: {2026:{b:draft}},
  };
  const letters = prepareLetterBatch(state, 2026, people);
  const html = christmasLetterBatchPage(letters, "Hulp winkel", 2026);
  assert.equal((html.match(/<article class="letter">/g) || []).length, 2);
  assert.match(html, /Sam Noord<\/strong>/);
  assert.match(html, /Sam Zuid<\/strong>/);
  assert.match(html, /Lieve Sam,/);
  assert.match(html, /Bedankt Sam!/);
  assert.match(html, /Jouw eigen brief met &lt;kerstwens&gt;/);
  assert.throws(() => prepareLetterBatch(state, 2025, people));
  assert.throws(() => prepareLetterBatch(state, 2026, [people[0], people[0]]));
  assert.throws(() => prepareLetterBatch(state, 2026, [person("c","Oud","general")]));
  const receipts = Array.from(letters, ({id, name, category, mode, revision, printCount}) => ({id, name, category, mode, revision, printCount}));
  assert.throws(() => confirmLetterBatch(state, 2026, letters, [receipts[0], {...receipts[1],revision:"ouder"}], "nu"));
  assert.equal(state.generalPrintsByYear[2026], undefined);
  const saved = confirmLetterBatch(state, 2026, letters, receipts, "nu");
  assert.equal(saved.generalPrintsByYear[2026].a.printCount, 1);
  assert.equal(saved.draftsByYear[2026].b.printCount, 2);
  assert.equal(saved.draftsByYear[2026].b.text, draft.text);
  assert.equal(saved.employeeOverrides.b.stageByYear[2026], "Geprint");
  assert.throws(() => confirmLetterBatch(saved, 2026, prepareLetterBatch(saved,2026,people), receipts, "later"));
});
