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
  const secondSave = await (await saveDraft("Bewerkte versie.", firstSave.savedDraft.updatedAt)).json();
  assert.equal(secondSave.savedDraft.text, "Bewerkte versie.");
  assert.equal((await saveDraft("Verouderd tabblad", "")).status, 409);
  assert.equal((await saveDraft("x".repeat(12001), secondSave.savedDraft.updatedAt)).status, 400);
  const reopened = await (await api.GET(new Request(base + "&draftFor=chocolatier"))).json();
  assert.deepEqual(reopened.draft, secondSave.savedDraft);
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
