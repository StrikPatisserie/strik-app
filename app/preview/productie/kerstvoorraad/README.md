# Local Christmas stock overview

Open `/preview/productie?view=kerstvoorraad` with the development server running.
The production menu now opens a holiday chooser first. Its local counterpart is
`/preview/productie?view=feestdagen`, with the existing B2B destination and the
forecast overview. Authenticated local use also supports
`/bakkerij/productie/feestdagen/kerstvoorraad`. The forecast menu item and this
route remain development-only while sales still come from a local Excel.
The existing page rejects production access. The UI is one filtered overview,
without scheduling or other workspace tabs. Product forecast adjustments and explicit production/recipe mappings persist in
this browser only.

## Forecast sources

- `source.server.ts` reads `Downloads/KERST 2025/kerst final goed.xlsx` in development only. It never changes the workbook or commits its sales rows. This owner-confirmed final export supplies the complete week 47–53 basis with subcodes, excluding Wijchen.
- Cash-it is the owner's accepted export without Wijchen; Bake-it covers external invoice sales. The supplied period is week 47–53. Channel-specific article numbers remain separate.
- The period scenario is 16 November–31 December 2026. Growth defaults to +10%; 0, +5, +8 and +15% are selectable. The same uplift applies to a supplied week-52 baseline, rounded up to whole pieces.
- `week 52 kerst.xlsx` supplies the isolated week-52 basis. The owner confirmed on 10 November that it also excludes Wijchen. Cash-it uses the `aantal verkocht` column, Bake-it uses `netto productie aantallen verkocht 2025`. Subcodes identify cake sizes. The source week is 22–28 December 2025, projected to 21–27 December 2026. Missing/ambiguous quantities and week totals exceeding the period basis stay flagged. An absent article in a complete weekly export means zero only for a product with known historical coverage.
- `week52.ts` assigns a source row once using the channel-specific number and, where necessary, name and size. The marzipan 10–12p family keeps other size subcodes out. The period supplement of 41 small KB invoice cakes is not automatically copied to week 52. The weekly invoice export has its own actual quantities.
- `variants.ts` normalizes equivalent subcode spellings between Cash-it and Bake-it. Each product and subcode keeps its own period and week-52 quantity. Stollen are separate large/small rows, as are cake sizes. An article number alone still cannot disambiguate future receipts without a size.
- The overview contains historical food sales and the current coded food catalogue. Missing historical sales remain unknown. Services, packaging, shop supplies, raw materials and café drinks are excluded.
- Seven categories: Kerst, Gebak, Taart, Slof/schnitt/vlaai, Bakkant, Petit DV and Overig. Christmas takes priority. Petit gâteau/fleur/crème/four/chou belong to Petit DV; truffles stay in Overig. Petit DV includes positive known sales without a volume cutoff.
- `petitProducts.ts` also normalizes saved source rows, retaining their IDs and raw sales. Known standard whole packs (10601/10604: 6, 65100: 6, 65101: 15) convert to pieces once in both period/week forecasts and daily receipts. Stock ledgers must have the same factor before their balance is used. Uncertain subcodes/pack sizes remain unknown. Petit chou 65200 stays in bags of circa 200g, with no invented piece conversion. The merged white petit fours include plain, photo/logo and text articles, with each source code retained.
- The visible selection excludes oliebollen, apple beignets, sugar-stick boxes, chocolate letters in Overig and Christmas chocolate work. Every category requires a positive, calculable forecast. Minimum forecasts are 100 for Gebak/Bakkant/Overig and 20 for Taart. Slof/schnitt/vlaai and Christmas have no further minimum. Missing, zero, negative and unconverted units are omitted. These rules apply before search and volume filters and follow the chosen uplift.
- Standard marzipan cake variants combine into one 10–12-person row before uplift, rounding and the minimum threshold. Explicit subcodes restrict the family to 10–12p. Other sizes, per-person sales and Christmas variants stay separate. The detail panel retains every member and its source quantity. Family stock is deliberately unknown until the individual variants can be reconciled; it never borrows one variant's stock as a family total.
- Fractional sales from whole-cake article groups (including vlaaien/slofs) are valid source quantities: sum them, apply uplift and round once. Per-person, weighted and uncertain package units remain unconverted. The folder's cookie and meringue wreath rows point to the actual named sales rows, avoiding empty duplicate entries.
- The final period export supersedes the earlier manual Xmas size supplement. It contains 47 small / 27.5 large chipolata Cash-it cakes, 103 small / 25 large KB cakes and 41 small KB invoice cakes. Fractional sales are rounded after uplift. The legacy supplement applies only to unsplit source rows with its expected original totals. Format rows require explicit stock/recept mapping, because an article number alone does not identify size.
- It opens on hard runners (at least 1,000 source units over the period). Medium is 300–999 and low is under 300. Unknown units have no volume band. Growth does not change those bands. Category selection and typing in search switch to all volumes; category, department and status filters still apply. Search also covers former/current names and both article namespaces.

## Product adjustments and 2026 replacements

Click a product or forecast to set its own growth percentage or override either
forecast with a final whole-piece count. Empty values follow the source and
uplift. Explicit zero remains zero. A manual total is not uplifted a second time.
Week 52 must fit within the full-period forecast. Later changes to general growth
leave manual counts and product-specific percentages in place.

A 2026 replacement retains the stable historical ID and source sales. Its new
name is displayed with the original 2025 product beneath it. Recipe/stock links
are cleared when changing the replacement. Newly selected links are then saved
with the replacement settings. Receipt demand
uses the new Cash-it number and requires the existing live inventory validation.
An absent new number never reuses the retired article for live subtraction.

Forecast settings and explicit production/recipe mappings are saved to versioned localStorage. They do not
synchronize between browsers or devices. `adjustments.ts` also accepts
owner-approved, ID-keyed defaults entered through Codex. No change is written
back to an Excel, catalogue, recipe, stock count or production task.

The row's small trash icon opens a confirmation before omitting a product.
Omissions persist in the same browser. The `Weggelaten` filter lists them with
a restore action, even if the chosen uplift would now exclude the product.

## Production and stock

`productionOverview.ts` reuses the existing `inventoryOverview` rules. It keeps
last completed production, last physical count and expected current balance
separate. Only completed output tasks count as production; batch deduplication
and stock-use exclusions come from the existing inventory model.

Expected bakery stock is the last physical count plus recorded production minus
dispatch. A missing count, missing dispatch coverage, intraday checkpoint,
negative balance or ambiguous product link leaves current stock unknown. This
is bakery dispatch stock, not a claim about point-of-sale retail stock.

The design preview starts with explicitly labelled example production, recipes
and counts. The authenticated local route reads the existing production, recipes,
counts and dispatch archive on opening through `liveSource.server.ts`. Unavailable
sources show unknown values. The `Productie ophalen` button refreshes through the
existing authenticated GET routes `/api/productie/voorraad` and `/api/productie`.
A failed refresh keeps the current source visible with an error message.

Automatic product matching uses an exact, unique current Cash-it article number
and a stock product measured in pieces. It does not guess by name or old
Bake-it number. An explicit production-item selection can resolve other matches
locally. Missing recipes and unit problems remain visible in the same table.

## Remaining campaign demand

`campaignNeed.ts` compares the outstanding season forecast (16 November to
31 December) with the outstanding Christmas week forecast (21–27 December).
Earlier dispatches only reduce the season. Until the week closes, the larger
remainder applies. A week-only forecast can also supply this minimum.
`bakeryBalance.ts` deducts available stock once at the same cutoff, normally
yesterday or today if the stock reading already includes today's deliveries.
Reimported daily snapshots replace older versions. The order list for
24 December is shown separately and is never added to either forecast.

Today's count dialog and the saved row use the same end-of-day cutoff and
show the Christmas-week share even when the remaining season target is higher.
If an old receipt has an unresolved size, try matching the week separately.
When the article or variant still cannot be matched, a fresh count during
Christmas week shows the week target minus stock with an explicit warning
that dispatches have not been deducted. The season total and unknown dispatch
stay unknown. Never roll that estimate forward across unverified movements.
Missing or unreadable days mark the calculation provisional. An unconfirmed
unit or an unreachable receipt source still blocks the calculation.
Live matching requires a production stock link in pieces with factor 1. The
subcode cake report gives forecast sizes but cannot split future receipts that
only contain the common parent article number.

The local date selector uses clearly labelled example receipt snapshots for
16–18 November; choose 19 November to inspect the decreasing counter. Choosing
20 November demonstrates a missing bondag. Actual-date state advances at
Amsterdam midnight; live receipt reads refresh every minute while visible and
online, and on reconnect. A read failure invalidates the counter without
silently retaining a claim of fresh live data.

`/api/preview/kerstvoorraad/bonnen` is development-only and uses the existing
production authorization and read-only, deduplicated dispatch archive. It
returns article/day aggregates, without customer details, prices or mail. No
new tables, permissions or production writes are introduced. Local unauthenticated
browser testing receives 403 and retains labelled examples.

## Limits

Publication still requires a centrally available sales basis and shared forecast
settings. The current Excel source and browser settings support local review.

Reconciliation of future orders against dispatch,
shelf-life, production lead times, future stock depletion and capacity
scheduling are not implemented here.
A local forecast edit or recipe association does not change the real catalogue.
The underlying shared-preparation calculation remains available in `forecast.ts`
for validation and later use, but the overview does not create a production plan.

Checks: `node --test tests/christmas-stock-preview.test.cjs`.

## Owner-selected assorted pastry allocation (13 November 2026)

`assortedPastries.ts` distributes article 10000 over the owner's 15 pastry
articles (10100–10431, explicit allowlist). This is an estimated equal mix,
added to direct sales before growth and display thresholds. Period and week-52
amounts are allocated independently. Whole-piece remainders continue across
Cash-it and Bake-it, conserving each channel and the complete source total.
The aggregate is removed from the derived view after allocation. Raw imports,
recipes, production and shared overrides are unchanged. The two known seasonal
name aliases for 10402 and 10430 merge into their confirmed main product row;
unknown variants stop the allocation rather than guessing. The product detail
shows its allocated share, while the table uses a short “incl. gesorteerd” note.

Finalized campaign receipts use the same 15 recipients. Allocate the cumulative
net article-10000 amount after deduplication/coverage validation, so repeated
small daily quantities do not always go to the first product. Direct deliveries
are added once, and returns reverse the allocation. Remaining demand is marked
approximate whenever its dispatch includes an estimated assorted share. Missing
receipt lines remain a separate warning. This allocation does not assert a
physical stock balance or write estimated stock movements.

### Grote vlaaien samenvoegen

Het kerstoverzicht telt per vlaaisoort 10–12 personen en 14 personen/"gesneden 14 punten" samen als hele vlaaien. Dit gebeurt in de weergave, vóór de groeifactor en afronding, voor de hele periode én week 52. De 8-persoonsvlaaien, andere smaken en onbekende subcodes blijven apart. De oorspronkelijke regels blijven onder de samengevoegde varianten zichtbaar; Excel en importopslag veranderen niet.

De bestaande 10–12p-productcode blijft de sleutel voor receptkoppeling en bijstellingen; bijstellingen gelden voortaan voor het gecombineerde totaal. Het bekende seizoensalias van vlaai-artikel 30801 wordt meegenomen. Dagelijkse aftelling telt de unieke grote-vlaaicodes één keer. Wanneer hetzelfde bonartikel ook 8p of een onbekend formaat omvat, blijft de aftelling op "Vlaaiformaat op bon controleren" staan. Productievoorraad wordt niet op basis van een gedeeld artikelnummer over formaten verdeeld.

### Categorieën en petiteenheden

De handmatig gekozen categorieën gelden ook voor eerder opgeslagen bronregels: roomboter speculaasstaaf en amandelletter bij Bakkant; gewone kruidcake bij Taart; puddingbroodje bij Gebak; macarons, mergpijpjes, losse brownies/blondies en bokkepootjes bij Overig. Browniegebak en brownietaarten houden hun eigen categorie. Kerstkruidcake (Cash-it 40842, Bake-it 2519) telt mee in Kruidcake bij Taart, met behoud van alle vier de bronartikelen voor dagelijks verloop en week 52. De bestaande artikelcodes en samenvoegingen blijven behouden.

Petit-DV-prognoses vermelden expliciet stuks (of zakjes bij petit chou). De bekende doosjes van 6 en 15 worden vóór de opslag naar losse stuks omgerekend. De productdetails tonen de controleberekening: oorspronkelijke doosjes × inhoud = verkochte losse stuks vóór groei.


### Vaste kersttaartvarianten (24 november 2026)

De zes formaten van slagroom, chipolata en kers/bitterkoek staan samen bovenaan onder Kerst. Deze varianten blijven zichtbaar bij nul of onbekende verkoop, bij volumefilters en bij een oude instelling ‘weglaten’. Ze kunnen niet via het prullenbakje worden verborgen. Kerst openen wist eerdere zoek-, afdelings- en controlefilters, zodat alle zes direct op de eerste pagina passen. Bewust daarna zoeken of een controlefilter kiezen blijft mogelijk.

Slagroom 6–8p uit 2025 wordt voor 2026 weergegeven als 4–6p. De historische regel, hoeveelheden, gedeelde artikelcode en onzekerheid over voorraad per maat blijven intact; slagroom 10–12p blijft apart. Bij +10% zijn de zes doelen 39, 52, 159, 21, 31 en 28 (totaal 330); kerstweek 262 is onderdeel van dat totaal.
