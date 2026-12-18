const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, imports) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText;
  vm.runInNewContext(code, {exports, require: name => imports[name], Response, URL, URLSearchParams});
  return exports;
}
const access = load("app/lib/auth/access.ts", {});
const shops = load("app/management/notities/notesApi.ts", {});
async function query(profile, source, method = "GET", search = "", origin) {
  const calls = [];
  const route = load("app/api/teamgegevens/[bron]/route.ts", {
    "@/app/lib/auth/access": access,
    "@/app/lib/auth/session": {getCurrentProfile: async () => profile},
    "@/app/management/notities/notesApi": shops,
    "@/app/lib/interneWordpress.server": {fetchInternalRecord: async (name, params) => {
      calls.push([name, params.toString()]);
      return Response.json([]);
    }},
  });
  const result = await route[method](new Request("https://team.example/api/teamgegevens/" + source + search, {
    method, headers: origin ? {Origin: origin} : {},
  }), {params: Promise.resolve({bron: source})});
  return {status: result.status, calls};
}
test("internal WordPress resources require the matching staff role before any data is requested", async () => {
  const shop = {active:true, role:"winkel", store:"lent", permissions:{}};
  const manager = {active:true, role:"management", permissions:{}};
  for (const resource of ["bookings","notes","team-agenda","wedding-cakes"]) {
    assert.deepEqual(await query(null,resource), {status:401, calls:[]});
  }
  assert.equal((await query(shop,"wedding-cakes")).status,403);
  assert.equal((await query(shop,"notes","GET","?winkel=lent")).status,403);
  assert.equal((await query(shop,"team-agenda","PUT")).status,403);
  assert.equal((await query(manager,"notes","PUT","?winkel=lent","https://elsewhere.example")).status,403);
  assert.equal((await query(manager,"other")).status,404);
  assert.deepEqual(await query(shop,"team-agenda"),{status:200,calls:[["team-agenda",""]]});
  assert.deepEqual(await query(manager,"notes","GET","?winkel=lent&extra=ignore"),{status:200,calls:[["notes","winkel=lent"]]});
});
