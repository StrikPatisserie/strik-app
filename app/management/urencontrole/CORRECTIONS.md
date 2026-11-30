## Ontbrekende werkelijke uren invullen — 30 november 2026

Een afgelopen, geautoriseerde roosterdienst met eenduidig ontbrekende werkelijke uren biedt nu **Uren invullen volgens planning** en **Zelf aanpassen**. De beheerder controleert de tijden en expliciete pauzecode en bevestigt dat de uren daadwerkelijk zijn gewerkt. De app voegt één status-3-registratie toe via de bestaande synchrone v2-import, zonder ShiftId van het rooster mee te sturen. Planning, overige diensten en oorspronkelijke opmerkingen blijven behouden.

De bron wordt vóór voorbereiding en opnieuw vóór bevestiging volledig gelezen. Een bestaande of onduidelijk gekoppelde registratie, overlap op een andere afdeling, conceptrooster, onbekende medewerker, toekomstige uren, onvolledige bronnen of gesloten/onbekende dagstatus blokkeren toevoegen. De algemene schrijfschakelaar is vereist; de vrijgave van één testdienst staat geen nieuwe diensten toe. De originele planning, actie, controleur en voorgenomen uren worden in de bestaande onveranderlijke correctiehistorie bewaard; afwezige werkelijke uren worden niet als eerdere gewerkte uren getoond.

De bestaande medewerkerblokkering, eenmalige claim en onafhankelijke teruglezing voorkomen herhaalde app-imports. Een time-out of afwijkende teruglezing blijft onzeker, zonder opnieuw te versturen. Teruglezing moet precies één bijpassende nieuwe werkelijke registratie vinden en ongewijzigde planning en overige diensten bevestigen. Loonperioden ondersteunen ook de laatste dagen van de vorige kalendermaand.

Validatie: 160 gerichte tests, lint op de gewijzigde code en productiebuild slagen. De nieuwe tests dekken toevoegen, dubbel bevestigen, tussentijdse bronwijzigingen, overlap, afgewezen import, time-out zonder herhaling en afwijkende teruglezing. De tests gebruiken fictieve diensten; deze wijziging voert zelf geen echte uren in.

## 30 november 2026 — overlap oplossen en controle afvinken

Een bestaande overlap is geen zelfstandige blokkade meer. De gecorrigeerde tijden moeten de gekozen oorspronkelijke dienst nog raken én volledig vrij zijn van andere werkelijke registraties. Onvolledige bronnen, gewijzigde buurtdiensten, dagstatus, pauzecodes, bevestiging, onveranderlijke correctiehistorie en onafhankelijke teruglezing blijven verplicht.

`Klopt` bewaart alleen een managementcontrole in `tamigo_hours_reviews`, afgeschermd voor browserrollen. Er gaat geen wijziging naar Tamigo en er worden geen uren of dagen goedgekeurd. De markering bevat de beheerder en het tijdstip en geldt uitsluitend voor dezelfde brongegevens, planning, meldingen, eventuele overlap en voorgestelde tijden. Een wijziging of onvolledige herlezing toont de melding opnieuw. `Gecontroleerd` en `Alle medewerkers` houden de dienst bereikbaar; `Opnieuw controleren` trekt de markering in. Voor opslag leest de server de bron opnieuw en vergelijkt deze met de getoonde versie.

# Tamigo-correcties

## Actuele stand — expliciete pauzecode 0, 26 november 2026

Tamigo-support heeft een afdeling **Test** en een actieve pauzecode `"0"` van nul minuten toegevoegd. De nulcode mag handmatig worden gebruikt, ook wanneer de ingestelde drempel voor automatische toekenning hoog is. `null` laat Tamigo de pauze herberekenen en is daarom geen geldige keuze voor een correctie die nul pauze moet behouden.

Nieuwe correcties sturen uitsluitend een expliciete, opnieuw gecontroleerde pauzecode: `"0"` voor nul minuten, of de bestaande positieve code om die pauze te behouden. `BreakCodeLength` wordt niet meer verstuurd. Een ontbrekende, uitgeschakelde, samengestelde of anders geconfigureerde nulcode blokkeert de correctie. Oude voorstellen met `null`/`BreakCodeLength:0` blijven onbruikbaar; historische registraties blijven leesbaar. Alle controles van dagstatus, bronversie, overlap, onveranderlijke historie, planning en onafhankelijke teruglezing blijven gelden.

Na de geslaagde praktijkproef heeft Feline op 26 november expliciet toestemming gegeven om handmatige urencorrecties voor alle afdelingen vrij te geven. `TAMIGO_HOURS_WRITE_ENABLED=1` is daarvoor uitsluitend in productie ingesteld. Bevoegde beheerders moeten iedere concrete wijziging zelf controleren en bevestigen; de vrijgave start geen automatische correcties. De bestaande controles van bronversie, dagstatus, overlap, pauzecodes, historie en onafhankelijke teruglezing blijven verplicht.

Voor een afzonderlijke praktijkproef bij uitgeschakelde algemene schrijffunctie kan `TAMIGO_HOURS_TEST_SHIFT_ID` precies één geldige, gekozen dienst-ID vrijgeven. De server controleert die tegen de opgehaalde bron en het bewaarde origineel; ook de transportlaag weigert elke andere dienst vóór login/import. Als beide instellingen uit/leeg zijn, blijft alles geblokkeerd.

De expliciet goedgekeurde praktijkproef is op 26 november om 18:23 CET geslaagd. De werkelijke testdienst onder Feline op afdeling Test van 25 november is via de Strik-app precies eenmaal gewijzigd van 07:30–15:00 naar 07:45–15:00 met `BreakCode:"0"`. De onafhankelijke teruglezing bevestigde nul minuten pauze en 435 minuten (7 uur 15) netto, met behoud van de overige beschermde velden, planning en andere diensten. De correctiehistorie toont **Opgeslagen en gecontroleerd** en bewaart het origineel van 450 minuten netto. Een afzonderlijke herlading van Tamigo's Werkelijke uren bevestigde 07:45–15:00, pauzecode 0 en 7,25 uur; de opmerking `Test pauzecode 0 — geen gewerkte uren` bleef behouden. Er was geen handmatig pauzeherstel of herhaalde import nodig.

Direct na deze proef is `TAMIGO_HOURS_TEST_SHIFT_ID` weer leeg opgeslagen voor productie en bleef de algemene schrijffunctie uit. De hierboven beschreven algemene vrijgave volgde pas na een afzonderlijk akkoord van Feline. De testinstelling blijft leeg. Bij de algemene vrijgave zijn geen extra urenregistraties gewijzigd. De eerdere proeven hieronder gebruikten een andere nulrepresentatie en zijn historische context.

Later op 26 november zijn op uitdrukkelijk verzoek van Feline de twee aangemaakte proefdiensten via Tamigo opgeruimd: de werkelijke testregistratie van Feline op afdeling Test (25 november, 07:45–15:00) inclusief proefopmerking, en Eva van Geenens voor deze proef aangemaakte roosterdienst bij Heyendaal (25 november, 07:30–15:00). Na opnieuw laden waren de testvelden leeg en stond Eva's betreffende roostercel leeg; haar overige roosterdiensten bleven behouden. De Strik-correctiehistorie is niet verwijderd en blijft het historische bewijs van de geslaagde proef.

Validatie: 131 gerichte tests, TypeScript, lint op de gewijzigde code en de productiebuild slagen. De tests dekken nul/15/30 minuten bij tijdswijzigingen, verlies van de nulcode tussen voorbereiden en bevestigen, oude null-payloads, de begrenzing tot één testdienst en een afwijkende automatische pauze na import zonder herhaalactie.

## Historische inrichting

De controlepagina en afgeschermde correctieflow zijn op 23 oktober 2026 gepubliceerd. De productiemigratie voor correctiehistorie is op 28 oktober 2026 uitgevoerd en gecontroleerd. De eerste door Feline gekozen en bevestigde praktijkcorrectie is afgewezen met HTTP 401; de oorspronkelijke dienst is daarna ongewijzigd teruggelezen. Terugschrijven is daarom opnieuw uitgeschakeld. Nieuwe diensten, verlof, ziekte, salarisexports en het openen/sluiten van dagen vallen buiten deze functie.

## Praktijkproef 6 november — expliciete nul bewaart de pauze niet

Calvin bevestigde `PlanStatus:"actual"` en stelde expliciet `BreakCodeLength:0` voor om automatische pauze te voorkomen. Na fictieve tests is met toestemming precies één echte dienst van 3 november als proef geïmporteerd: van 08:00–17:30 zonder pauze naar 08:15–17:30 zonder pauze, verwacht 555 minuten netto. De aanvraag bevatte `BreakCode:null` én `BreakCodeLength:0`.

De onafhankelijke teruglezing vond dezelfde dienst terug met 08:15–17:30, maar met pauzecode 2, 30 minuten pauze en 525 minuten netto. De proef bevestigt dus niet dat expliciete nul de pauze bewaart. De echte import wijzigde de dienst; door de afwijking is de uitkomst eerst als `unknown` bewaard in de correctiehistorie. Er is niet opnieuw geïmporteerd. De algemene productieschakelaar bleef uit.

Feline heeft de onbedoelde pauze vervolgens rechtstreeks in Tamigo verwijderd. De afzonderlijke leescontrole bevestigt dezelfde dienst met 08:15–17:30, nul pauze en 555 minuten netto. De bestaande hercontrole vergeleek ook de beschermde velden, volledige brondekking, planning en overige diensten. Alleen daarna is het bestaande record via `unknown → applied` afgerond, met een expliciete melding over het handmatige pauzeherstel door Feline. Deze hercontrole verstuurde nul imports en bewijst geen werkende nul-pauze-import.

Nul-pauzecorrecties zijn daarom opnieuw geblokkeerd in zowel de serverbeoordeling als de transportadapter vóór login of import. Ook eerder voorbereide voorstellen met expliciete nul worden bij bevestiging afgewezen. De nulrepresentatie blijft alleen beschikbaar in de payloadmapper voor audit en verder onderzoek; zij geeft geen toestemming om een import te versturen. Een historische onzekere poging blijft geblokkeerd zolang de bedoelde tijden, nul pauze en netto uren niet exact zijn teruggelezen.

De [officiële Swagger](https://api.tamigo.com/api-docs/swagger.json), gelezen op 6 november, definieert `BreakCodeLength` als decimal maar noemt geen eenheid of positief voorbeeld. Daarom verstuurt deze versie geen positieve lengtes op basis van een gegokte omzetting: 15 en 30 minuten blijven via de bestaande pauzecodes lopen. Positieve waarden toevoegen vraagt eerst bevestiging van de eenheid door Tamigo.

Voor bestaande pauzes blijven de gecontroleerde pauzecodes behouden. De handmatige editor neemt de oorspronkelijke pauzeduur over; alleen een andere gekozen pauze of een expliciet overgenomen voorstel verandert die duur. De onafhankelijke hercontrole blijft tijden, pauze, netto uren, planning en overige diensten vergelijken; een automatisch gewijzigde pauze is geen geslaagde correctie.

De herstelde blokkades zijn met fictieve diensten getest. Er is geen productie-instelling gewijzigd; alleen de afzonderlijk toegestane praktijkimport is uitgevoerd.

## Praktijkproef 3 november — statusnaam en automatische pauze

De v2-import wijst een aanvraag met alleen `PlanStatusCode:3` expliciet af: `Plan Status is invalid. Valid plan status: actual / planned`. De adapter stuurt daarom daarnaast `PlanStatus:"actual"` en blokkeert oude voorstellen zonder dit veld. De afgewezen aanvragen zijn ongewijzigd teruggelezen.

Een vervolgens geaccepteerde, door Feline gekozen starttijdcorrectie behield dienst-ID, medewerker, afdeling, eindtijd, planning en overige diensten, maar Tamigo kende bij `BreakCode:null` automatisch code 2 / 30 minuten pauze toe. De onafhankelijke hercontrole markeerde dit terecht als onzeker, omdat nul pauze was gevraagd. Er is niet opnieuw geïmporteerd na die afwijking. De historische blokkering blijft staan totdat de exact bedoelde waarden onafhankelijk zijn bevestigd.

Na deze proef werden nieuwe importvoorstellen zonder expliciete pauzecode geblokkeerd: de import bewaarde nul pauze niet bewezen. De praktijkproef van 6 november met expliciete nul en de herstelde blokkades staan hierboven. De proef gaf alleen de ene gekozen dienst vrij; de algemene productieschakelaar is daarbij niet ingeschakeld.

## Huidige versie — v2-import, 3 november 2026

De correctie-adapter is omgebouwd naar één synchrone `POST /v2/Shifts/Import?validateConfiguredWarnings=true&runInBackground=false` met een array van één dienst. Payload: bestaande dienst-, medewerker- en afdelings-ID, `PlanStatusCode:3`, begin/einde met Amsterdam-offset, pauzecode of null, oorspronkelijke opmerking, IsAvailable/IsExchange en ShiftActivityId of null. Er worden geen DELETE-calls, imports met status 1/2/5 of blinde herhaalacties toegevoegd. Het oude voorstel uit de PUT-periode kan niet via de import worden bevestigd.

Vóór bevestiging worden naast de bronversie de planning en alle andere werkelijke diensten van de medewerker opnieuw vergeleken. De nieuwe tijden moeten de oude dienst nog overlappen; ontbrekende oorspronkelijke eindtijd en reeds overlappende bronregistraties blokkeren deze eerste importversie. Operationele controlehashes staan in een versie-envelop in de bestaande onveranderlijke `rules_snapshot`, samen met de oorspronkelijke reviewregels. Historische records blijven leesbaar. De beheerinterface haalt historie per medewerker op, met lopende/onzekere records altijd vóór recente historie; daardoor blijft hercontrole bereikbaar als een dienst-ID is vervangen.

Na een niet-lege ResponseMessage-array zonder afwijzingen volgt onafhankelijke hercontrole. Alleen exacte tijden, pauze, netto uren, medewerker, afdeling, activiteit, status, opmerkingen, beschikbaarheid en medewerkergoedkeuring tellen als bevestigd, met volledige brondekking en ongewijzigde planning/overige diensten. Een uniek nieuw dienst-ID kan worden herkend op dezelfde medewerker, afdeling en exacte gewenste waarden. Achterblijvende oude diensten, dubbele nieuwe diensten, onvolledige bron of afwijkingen blijven onzeker. Hercontrole verstuurt nooit opnieuw.

Migratie `20261103074032_tamigo_import_employee_lock.sql` serialiseert bevestigingen per medewerker in plaats van alleen per oorspronkelijk dienst-ID. Een unieke gedeeltelijke index voorkomt eveneens gelijktijdige/onzekere imports voor verschillende diensten van dezelfde medewerker. De claimfunctie is nu SECURITY INVOKER, alleen uitvoerbaar door service_role; bronhistorie, RLS en ingetrokken browserrechten blijven behouden. De databaseproef met twee verschillende fictieve dienst-ID's slaagt; alle proefrecords zijn teruggerold.

De productieschakelaar is op 3 november gelezen als `TAMIGO_HOURS_WRITE_ENABLED=0` en niet gewijzigd. De ombouw en tests hebben geen Tamigo-mutatie uitgevoerd. Voor een eerste echte proef moet Feline eerst één medewerker/datum en de gewenste tijden/pauze kiezen en de concrete correctie bevestigen. De automatische wijzigingen via Tamigo zelf buiten deze app zijn nog niet atomair uitsluitbaar: de import biedt geen bevestigde ETag/versievoorwaarde.

## Eerste praktijkproef: afgewezen op 28 oktober 2026

- De beveiligde historie bevat één correctie met status `rejected`. De applicatie heeft na HTTP 401 de oorspronkelijke bronversie ongewijzigd teruggelezen. De correctie is niet opnieuw verzonden; tijdens de diagnose zijn geen PUT-, import- of andere dienstmutaties uitgevoerd.
- De opgeslagen aanvraag bevat de negen verwachte veldnamen. IsAvailable en IsExchange zijn booleans, ShiftActivityId is null, Comment is een string, en beide tijdvelden voldoen aan de Microsoft Date-notatie met offset. Dienst-ID en bronversie stemmen overeen met het voorbereide record. Dit controleert de aanvraagvorm, niet de acceptatie door Tamigo; null versus een lege GUID is bijvoorbeeld nog niet door het endpoint bevestigd.
- Een nieuwe `POST /v2/Login/Application` geeft HTTP 200. De oude `GET /Shifts/day/{date}/` geeft met dezelfde verse sessie HTTP 401, zowel met de tokenheader als met de gedocumenteerde securitytoken-queryparameter. Dit maakt een verlopen productiecache niet de enige verklaring. De v2-variant van deze oudere dagroute geeft eveneens HTTP 401; alleen een `/v2`-prefix toevoegen is dus geen bewezen oplossing.
- `OPTIONS /Shifts/{niet-bestaand-id}/` en de v2-variant geven HTTP 405 met `Allow: PUT, POST, DELETE`. Dit bewijst alleen dat de server die methoden noemt; niet dat een applicatiesessie de PUT mag uitvoeren of dat een bepaalde body geldig is.
- De actuele officiële **User Services**-PDF plaatst Update Shifts bij de gebruikersdiensten en schrijft voor die diensten een login met Tamigo-gebruiker voor. De **Application Services**-PDF onderscheidt applicatietoegang van gebruikerscontext. De gebruikte applicatiesessie is daarmee geen bewezen passende authenticatie voor deze PUT. Sommige leesroutes hebben expliciete applicatieondersteuning; dat geeft nog geen schrijfrecht. HTTP 401 alleen bewijst de precieze oorzaak niet.
- De eerdere activering op basis van leescontroles, bronvelden en fictieve tests was te ruim: daarmee was het passende sessietype voor deze schrijfroute niet vastgesteld. Geen routevarianten op echte diensten proberen en geen gebruikerswachtwoord toevoegen zonder een afzonderlijk gekozen integratieaanpak.
- `TAMIGO_HOURS_WRITE_ENABLED=0` is ingesteld voor productie. Uitrol `dpl_8BEAWNyncG8BujqRAtkNDMMw8qLz` gebruikt dezelfde commit, is READY en gekoppeld aan `app.strik-patisserie.nl`. Historie en alleen-lezen urencontrole blijven beschikbaar.

### Aanvullende vraag aan Tamigo (niet verstuurd)

> Onze eerste gecontroleerde correctie met `PUT /Shifts/{ShiftId}/` is met HTTP 401 afgewezen. Headers: Accept en Content-Type application/json, x-tamigo-token met een SessionToken uit een succesvolle `/v2/Login/Application`. De negen velden volgen jullie Update Shifts-voorbeeld; start/einde gebruiken Microsoft Date-notatie met Amsterdam-offset en ShiftActivityId is null bij een dienst zonder activiteit. Na de afwijzing is de bron ongewijzigd teruggelezen. Dezelfde applicatiekoppeling kan `/v2/Shifts/` en de v2-dagstatus wel lezen.
>
> In de actuele documentatie staat Update Shifts onder User Services, waarvoor een gebruikerslogin wordt beschreven. Ondersteunt deze PUT ook een applicatiesessie? Zo ja, welke exacte URL, claim/rechten, veldvereisten en notatie voor geen activiteit zijn nodig? Zo nee, welke applicatieroute werkt een bestaande werkelijke dienst op ShiftId bij zonder nieuwe dienst aan te maken, met behoud van alle overige velden? We willen geen persoonlijk gebruikerswachtwoord als integratieoplossing toevoegen.

## Overzicht aangepast op 28 oktober 2026

- Keuze tussen kalendermaand en loonperiode; standaard loonperiode. Loonperiode oktober loopt van 26 september t/m 25 oktober. De API haalt het volledige bereik op met een extra grensdag aan beide kanten; alleen diensten in de gekozen periode worden getoond. Januari en schrikkeljaren zijn afgedekt.
- Winkel - Wijchen en de bovenliggende afdeling Winkels zijn verborgen uit rijen en afdelingskeuzes. Bronopvraging en overlapcontrole blijven alle afdelingen betrekken, zodat verbergen geen blinde vlek in controles veroorzaakt.
- Rijen zonder medewerker of zonder beschikbare naam staan apart onder Zonder medewerker, met een rustige stijl en eigen telling. Een ontbrekende naam met een bestaand medewerker-ID wordt niet als bewezen oningevulde dienst aangeduid.
- Bij ontbrekende werkelijke uren toont het voorstel de oorspronkelijke geldige planning, zonder afronding of gewijzigde pauze. Dit blijft herkenbaar als Volgens planning; er worden geen werkelijke uren of verschilbedragen verzonnen en de app maakt geen nieuwe dienst aan.
- Elke overlapregel toont de andere afdeling, het andere tijdvak en de overlapduur, met Vergelijk dienst om beide oorspronkelijke registraties naast elkaar te bekijken. Gelijke tijden krijgen Mogelijk dubbel. De controle vergelijkt afzonderlijke werkelijke registraties op medewerker-ID, geen planning met werkelijkheid. Open diensten met de lege GUID worden niet met elkaar als één medewerker vergeleken.
- Alle 114 gerichte tests, lint, TypeScript en productiebuild slagen. Een alleen-lezen loonperiodeproef slaagt; geen Tamigo-diensten gewijzigd. De lokale voorbeeldpagina rendert de loonperiodekeuze en de grenzen 26 september t/m 25 oktober. Interactieve browsercontrole was niet beschikbaar in deze sessie.

## Inrichting correctiehistorie 28 oktober 2026

- De Supabase-verbinding werkt met project `strik-team-app` (`ckzrajbflscdheaxhjbs`, ACTIVE_HEALTHY). Migratie `tamigo_hours_corrections` is succesvol toegepast vanuit het bestaande SQL-bestand.
- Beide historietabellen hebben RLS. `anon` en `authenticated` hebben geen leesrechten en mogen de claimfunctie niet uitvoeren. De server heeft leesrechten en mag claims uitvoeren, maar kan geen historieregels verwijderen. De tabellen bevatten na inrichting nul correcties.
- De 107 gerichte tests en de PGlite-proef voor onveranderlijke snapshots, claims, onzekere pogingen en toegangsrechten slagen. De database-advisor meldt voor deze tabellen alleen de verwachte informatieve melding over RLS zonder browserpolicies; geen waarschuwingen voor de correctiefuncties.
- De Vercel-verbinding werkt met project `strik-app` (`prj_XbEpYcwDRqamChMDbAyCu99x9uS6`). Supabase-serverconfiguratie en de standaard Tamigo-configuratie zijn aanwezig in de omgevingsvariabelen. `TAMIGO_HOURS_WRITE_ENABLED=1` is uitsluitend voor productie ingesteld. Dezelfde geteste commit `19ef93c4575eeb737a3acfec7b94de0d2867728c` is opnieuw uitgerold als `dpl_CvmmEE9H7RH38DoWUqoL8c8nqg5P` (READY).
- De officiële Shift Services-documentatie beschrijft `PUT /Shifts/{ShiftId}/`, alle negen door de adapter verzonden velden en de verplichting bestaande waarden mee te sturen. De actuele Swagger vermeldt geen PUT voor individuele diensten; die bevestigt de oudere route dus niet opnieuw. Een aanvullende mail is geen harde activeringsvoorwaarde meer, maar echte schrijfrechten en werkelijk veldbehoud zijn nog onbeproefd. Er is geen PUT verstuurd. De eerste echte proef mag uitsluitend een concrete, door Feline gekozen en bevestigde correctie betreffen.
- De nieuwe alleen-lezen oktoberproef slaagt: 13 afdelingen, 436 unieke geplande en 452 unieke werkelijke diensten. Dagstatus is beschikbaar en de steekproefdag is open. Oorspronkelijke registraties zijn ongewijzigd; er zijn geen echte correcties aangemaakt of verzonden.
- De aanvullende broncontrole (`--check-write-readiness`) heeft 452 unieke werkelijke diensten gecontroleerd: 359 voldoen aan de bronvoorwaarden voor terugschrijven, zonder ontbrekende IsAvailable/IsExchange/ShiftActivityId-velden of onbereikbare afdelingen. De resterende 93 blijven geblokkeerd; blokkaderedenen kunnen overlappen. Dit is geen bewijs van schrijfrechten of volledige correctiegereedheid: dagstatus, overlap, actuele bronversie, voorstel en opslag worden per gekozen correctie opnieuw gecontroleerd.

## API-onderzoek 28 oktober 2026

De reactie van Tamigo van 27 oktober is naast de actuele Swagger gelegd. In de op 28 oktober opgehaalde officiële Swagger staan een versie-2-statusroute en afzonderlijke wijzigingslogroutes. De oudere dagstatusroute uit de eerdere PDF-documentatie was voor onze applicatiesessie de verkeerde routekeuze. Een fout in de body is hiermee niet aangetoond: het betreft GET zonder body, en de oude route blijft ook met `Content-Type: application/json` HTTP 401 geven.

Alleen-lezen vergelijking met verse applicatiesessies:

| Bron | Standaardkoppeling | Loonkoppeling |
| --- | --- | --- |
| `GET /v2/Departments/application/?includeParents=true` | HTTP 200 | HTTP 403 |
| Oude `GET /actualshifts/status/day/{date}/?departmentId={id}` | HTTP 401, lege antwoordbody | HTTP 403 |
| `GET /v2/ActualShifts/status/period/{startDate}/{endDate}/?departmentId={id}` | **HTTP 200** | **HTTP 200** |
| `GET /v2/ShiftsLog/ChangedShifts?fromDate={date}&departmentId={id}&planStatus=actual` | **HTTP 200** | Niet beproefd |
| `GET /v2/ShiftsLog/{shiftId}` | **HTTP 200** | Niet beproefd |
| `GET /v2/Shifts/` | HTTP 200 | Op 27 oktober bevestigd met HTTP 200 |

De verklaring van Tamigo over ontbrekende afdelingsrechten op de loonkoppeling is bevestigd. Die sleutel hoeft niet te worden gebruikt voor de urencontrole; de standaardkoppeling heeft de afdelingsrechten al. De versie-2-dagstatus werkt in de proef echter met beide bestaande sleutels. Er zijn geen rechten uitgebreid en geen gebruikerswachtwoorden toegevoegd.

De statusproef voor 20–21 oktober gaf twee regels met de velden `Date`, `Open`, `Status`. Beide dagen hadden `Open: true, Status: 1`. De code gebruikt nu de versie-2-route en selecteert **de aangevraagde datum**, nooit zomaar de eerste periode-regel. Volgens de Swagger zijn de statussen `1 = Open`, `2 = Closed`, `3 = SignedOff`, `4 = Validated`. Alleen expliciet `Open: true` én status `1` laten de dagcontrole slagen. Gesloten, afgetekende en gevalideerde dagen blijven geblokkeerd. Ontbrekende, dubbele, onbekende of tegenstrijdige statusinformatie blijft onbekend en blokkeert opslaan. Kalendergrenzen en Europe/Amsterdam worden expliciet behandeld.

`GET /v2/Shifts/` bevestigt onder meer `ShiftId`, `EmployeeId`, `DepartmentId`, `StartDateTime`, `EndDateTime`, `BreakCode`, `BreakCodeHours`, `ShiftHours`, `Comments`, `Comments2`, `PlanStatusCodeId`, `ShiftActivityId`, `IsAvailable` en `IsExchange`. De nieuwe wijzigingsroutes bevestigen onder meer `ModifiedOn`, `DeletedOn`, respectievelijk `ActionDateTime`, `Action`, `ModifiedByUser`, `OriginalStateOfShift` en `CurrentStateOfShift`. Alleen veldnamen en aantallen zijn voor deze diagnose vastgelegd; er zijn geen echte namen, opmerkingen of urenregistraties in een AI-dienst of diagnoserapport gezet. De wijzigingsroutes zijn nog niet ingebouwd in de gebruikersinterface of de bevestigingsflow.

Na de adapterwijziging is de echte oktobermaand opnieuw alleen-lezen opgehaald: 13 afdelingen, 437 unieke geplande en 449 unieke werkelijke diensten. De dagstatuscontrole is beschikbaar, de afzonderlijke steekproefdag is open en de oorspronkelijke registraties zijn ongewijzigd gebleven. De 106 gerichte tests, ESLint, productiebuild en TypeScript-controle slagen lokaal.

De exacte schrijfrechten en het behoud van alle dienstvelden bij de gekozen schrijfroutes blijven **onbeproefd**. Tamigo bevestigt per mail dat PUT kan, maar er is geen echte correctie verzonden. De afgeschermde correctiehistorie en de activeringsschakelaar blijven afzonderlijke voorwaarden. HTTP 401 wordt niet meer automatisch als ontbrekend recht uitgelegd; de app onderscheidt sessie/aanvraagcontrole van HTTP 403 voor toestemming. Een onzekere uitkomst na verzending blijft geblokkeerd en wordt nooit automatisch herhaald.

### Volledige foutgevende call (sleutels afgeschermd)

Authenticatie: `POST https://api.tamigo.com/v2/Login/Application`, JSON `{"Name":"<bestaande applicatienaam>","Key":"<geheime applicatiesleutel>"}`. Het teruggegeven `SessionToken` wordt uitsluitend als header gebruikt.

```http
GET https://api.tamigo.com/actualshifts/status/day/2026-10-20/?departmentId=<departmentId>
Accept: application/json
Content-Type: application/json
x-tamigo-token: <SessionToken>
```

Geen requestbody. Resultaat met standaardkoppeling: HTTP 401, geen Content-Type, lege antwoordbody. Het weglaten van de Content-Type-header gaf hetzelfde resultaat. Dezelfde sessie werkt op de v2-statusroute met dezelfde departmentId:

```http
GET https://api.tamigo.com/v2/ActualShifts/status/period/2026-10-20/2026-10-21/?departmentId=<departmentId>
Accept: application/json
Content-Type: application/json
x-tamigo-token: <SessionToken>
```

### Antwoordvoorstel voor Tamigo

> Goedemorgen Calvin,
>
> Dank voor je uitleg. De loonkoppeling heeft inderdaad geen afdelingsrechten (HTTP 403); onze standaardkoppeling heeft die wel. We gebruiken de standaardkoppeling voor deze controle.
>
> De HTTP 401 kwam van `GET /actualshifts/status/day/2026-10-20/?departmentId=<departmentId>`. Authenticatie is via `/v2/Login/Application`, daarna `x-tamigo-token: <SessionToken>`. Headers zijn Accept en Content-Type: application/json. Er is bij deze GET geen requestbody; het HTTP 401-antwoord heeft eveneens een lege body. Met en zonder Content-Type-header is de uitkomst gelijk.
>
> Inmiddels werkt de gedocumenteerde route `GET /v2/ActualShifts/status/period/2026-10-20/2026-10-21/?departmentId=<departmentId>` met beide bestaande sleutels (HTTP 200, Date/Open/Status). Daarmee kunnen we de open/gesloten controle uitvoeren.
>
> We lezen geplande en werkelijke diensten met `GET /v2/Shifts/?from=<yyyy-MM-dd>&to=<yyyy-MM-dd>&departmentId=<departmentId>`. Beschikbaar zijn dienst-, medewerker- en afdelings-ID, start/einde, pauzecode en -uren, netto uren, Comments/Comments2, dienststatus, activiteit, IsAvailable en IsExchange.
>
> We willen in eerste instantie alleen een bestaande werkelijke dienst corrigeren: starttijd, eindtijd en eventueel pauzecode. Medewerker, afdeling, activiteit, planning en oorspronkelijke opmerkingen moeten behouden blijven. Voor de voorbereide `PUT /Shifts/{ShiftId}/` gebruiken we ShiftId, EmployeeId, StartTime, EndTime, BreakCode, Comment, IsAvailable, IsExchange en ShiftActivityId; datums in Microsoft Date-formaat met Amsterdam-offset. Een correctiereden bewaren we apart, zonder de bestaande opmerking te overschrijven. Extra bronvelden die de schrijf-DTO niet kan behouden worden momenteel geblokkeerd. Er is nog geen PUT of import uitgevoerd.
>
> De Swagger beschrijft voor BulkInsertShifts een ShiftImport met DepartmentKey, WageSystemKey, StartDate en EndDate, zonder ShiftId. Kun je toelichten hoe deze route een bestaande werkelijke dienst bijwerkt zonder een extra dienst aan te maken, en hoe pauze, opmerkingen en meerdere diensten per dag behouden blijven? Welk endpoint en welke verplichte velden adviseren jullie voor het bijwerken van één bestaande dienst op ShiftId?
>
> Met punt 3 bedoelen we voorkomen dat een correctie een wijziging overschrijft die iemand intussen rechtstreeks in Tamigo doet. We vergelijken de bron opnieuw vóór opslaan en lezen daarna terug. `GET /v2/ShiftsLog/ChangedShifts` en `/v2/ShiftsLog/{shiftId}` werken ook met onze standaardkoppeling. Deze helpen bij historie, maar bestaat er ook een conditionele update op een versienummer/ModifiedOn of ETag, die een gelijktijdige wijziging afwijst? Zo niet, welke werkwijze adviseren jullie daarvoor?
>
> We passen alleen open urenstaten aan; we openen of sluiten zelf geen dagen en doen geen salarisexport. Er zijn nog geen diensten via deze correctiefunctie gewijzigd.
>
> Met vriendelijke groet,
> Feline

### Eerdere proef op 27 oktober

Met de standaardkoppeling waren 13 afdelingen (unie van beide lijsten), 435 unieke geplande en 436 unieke werkelijke diensten beschikbaar. De oudere dagstatusroute gaf HTTP 401 met de standaardkoppeling en HTTP 403 met de loonkoppeling, ook met de securitytoken-queryparameter. De toenmalige conclusie dat de applicatiekoppeling geen enkele bruikbare dagstatusroute had, is door de versie-2-proef hierboven achterhaald.

## Activering

**Huidige blokkade na praktijkproef:** de productieschakelaar is teruggezet naar `0`. De hieronder beschreven eerdere activering is alleen historische context. Opnieuw activeren pas nadat het passende sessietype en de exacte schrijfroute zijn vastgesteld. Daarna opnieuw één concrete correctie door Feline laten kiezen en bevestigen; de afgewezen poging niet automatisch herhalen.

1. **Uitgevoerd op 28 oktober 2026:** `app/supabase/migrations/20261023170000_tamigo_hours_corrections.sql` is toegepast op productieproject `strik-team-app`. RLS en ingetrokken browserrechten zijn op de productiedatabase gecontroleerd; de gedragsproef met fictieve gegevens slaagt in PGlite.
2. De versie-2-dagstatus en de bronvoorwaarden zijn op 28 oktober alleen-lezen bevestigd. De officiële Shift Services-documentatie beschrijft de gebruikte PUT en de vereiste velden. Aanvullende bevestiging van Tamigo blijft nuttig, maar Feline heeft gevraagd de functie zonder nieuwe reactie werkend te maken. Schrijfrechten en veldbehoud worden pas bij de eerste gekozen echte correctie bewezen.
3. `TAMIGO_HOURS_WRITE_ENABLED=1` is voor productie ingesteld; de bestaande geteste productieversie is opnieuw uitgerold en READY (`dpl_CvmmEE9H7RH38DoWUqoL8c8nqg5P`, circa 205 seconden buildtijd). Een onbekende dagstatus of onvolledige bron blijft blokkeren, ook met de variabele aan. Geen echte dienst wijzigen zonder een concrete keuze en bevestiging van Feline. Bij een onzekere uitkomst nooit automatisch herhalen. De productiepagina stuurt bezoekers zonder sessie naar de loginpagina (HTTP 307); de beheerflow is niet met een ingelogde browsersessie beproefd.

De frontend kan een wijziging voorbereiden en de blokkades tonen zolang terugschrijven uitstaat. Er ontstaat pas een bevestigbaar correctierecord als bron, drempels, overlap, alle geraakte dagen en beveiligde opslag beschikbaar zijn. Het bevestigingsrecord is tien minuten geldig en gekoppeld aan de voorbereidend beheerder.

## Bevestigde gegevens en grenzen

- Bestaande `GET /v2/Shifts/` levert dienst-, medewerker- en afdelings-ID, tijden, pauze, netto uren, opmerkingen, status, IsAvailable, IsExchange en ShiftActivityId.
- De huidige eenvoudige pauzecodes zijn `1`: 15 minuten vanaf 6 bruto uren; `2`: 30 minuten vanaf 8 bruto uren. Dit zijn Tamigo-codevoorwaarden. De bedrijfscontrole blijft afzonderlijk: geplande bruto duur **strikt meer dan 8 uur**.
- Alleen vlakke, actieve pauzecodes zonder samengestelde of loonafhankelijke configuratie worden aangeboden. Er wordt geen tweede pauzeaftrek of los netto urentotaal geschreven.
- Alleen status 3 (werkelijk), een bevestigde open dag en een ondersteunde bron kunnen worden aangepast. Extra Comments2, taken, samengestelde activiteiten, competenties en pauzestartdetails worden geblokkeerd, omdat de gedocumenteerde schrijf-DTO die niet volledig vertegenwoordigt.
- Opmerkingen worden niet aangepast of aangevuld. De correctiereden staat apart in de beveiligde historie.
- De startdatum blijft gelijk. Een nachtdienst heeft expliciete begin- en einddatum; alle geraakte dagen worden gecontroleerd. Ambigue lokale tijden bij wintertijd worden niet geraden. Expliciete ISO-offsets van een berekend voorstel blijven behouden.
- Voorstellen worden op de server opnieuw berekend met de gecontroleerde regels; browserbedragen worden niet vertrouwd. Handmatige correcties mogen van de afrondingsregels afwijken en vereisen een reden.

## Bewaren en versturen

- Alleen actieve managementrollen met de bestaande MFA-controle krijgen toegang. POST vereist dezelfde origin en JSON. Directe database-toegang voor medewerkers, anonieme gebruikers en browserclients is ingetrokken.
- Oorspronkelijke bron, bedoelde correctie, gebruikte regels, reden en verantwoordelijke beheerder worden vóór de Tamigo-call opgeslagen. De oorspronkelijke snapshot is onveranderlijk.
- De database claimt een poging atomair. Een unieke index voorkomt twee actieve/onzekere pogingen op dezelfde dienst, ook vanuit verschillende app-processen. Een herhaalde bevestiging verstuurt niets opnieuw.
- Vlak vóór de PUT worden bronversie, pauzecodevoorwaarden, overlap en dagstatus opnieuw gecontroleerd. Na de PUT worden tijden, pauze, netto uren, identiteit, activiteit, status en opmerkingen teruggelezen.
- Een time-out, onleesbaar antwoord of afwijkend resultaat wordt **onzeker**, nooit automatisch opnieuw verstuurd. Een nieuwe leespoging kan een exact overeenkomend resultaat alsnog bevestigen; een niet bevestigd resultaat blijft geblokkeerd.
- De Tamigo-documentatie beschrijft geen ETag/conditionele update voor dit endpoint. De lokale blokkering beschermt app-verzoeken onderling, maar kan gelijktijdige wijzigingen rechtstreeks in Tamigo tussen de laatste GET en de PUT niet atomair verhinderen. Dit moet bij de praktijkproef met Tamigo worden besproken. Er is geen blinde automatische herstel- of herhaalactie.
- Er worden geen personeelsgegevens naar AI-diensten verstuurd. Tests en preview gebruiken uitsluitend fictieve diensten.

## Controle

```sh
node --test tests/tamigo-hours-review.test.cjs tests/tamigo-hours-corrections.test.cjs tests/management-security.test.cjs
npx eslint app/management/urencontrole app/api/tamigo-hours-review app/tamigoApi.ts
npm run build
npm run typecheck
```

Optionele SQL-proef, zonder productiedatabase of wijziging aan package.json:

```sh
npm install --prefix /private/tmp/strik-tamigo-sqlcheck --no-package-lock --ignore-scripts @electric-sql/pglite@0.5.11
node scripts/check-tamigo-corrections-sql.cjs /private/tmp/strik-tamigo-sqlcheck
```

Aanvullende alleen-lezen broncontrole met uitsluitend aantallen en blokkaderedenen als uitvoer:

```sh
node scripts/check-tamigo-hours.cjs --env-dir app --month 2026-10 --check-write-readiness
```

Deze controle retourneert een foutstatus bij onbereikbare afdelingen, geen werkelijke diensten of geen enkele ondersteunde bron. Hij claimt geen correctie en verstuurt nooit een PUT.

Deze SQL-proef controleert migratie, onveranderlijke snapshots, idempotente claims, de blokkering van een onzekere poging, hercontrole, auditvermelding van de controleur en ingetrokken directe lees-/schrijf-/verwijderrechten. Hierbij worden ook ruime Supabase-defaultgrants gesimuleerd.

Bronnen: [actuele Swagger](https://api.tamigo.com/api-docs/swagger.json), [Swagger-weergave](https://api.tamigo.com/api-docs/index.html?url=/api-docs/swagger.json), [actuele volledige Tamigo-documentatie met bijlagen](https://support.tamigo.no/support/solutions/articles/5000867116-api-dok-pr-01-04-2024-full-versjon), [diensten bijwerken](https://support.tamigo.no/support/solutions/articles/5000793326-shift-services-), [open/gesloten urenstaat](https://support.tamigo.no/support/solutions/articles/5000793327-actual-shift-services-).

Controle na activering: Vercel bevestigt de productieschakelaar met waarde `1` en de productiealias op de READY-uitrol. Runtimefoutlogs konden niet worden ingezien: de connector geeft HTTP 403; er is geen lokale Vercel CLI beschikbaar. Dit is geen bevestiging van foutloze runtimewerking. Er is geen echte correctie verstuurd.

## Reactie Calvin ontvangen op 3 november 2026 — v2-import voorbereiden

Calvin adviseert `POST /v2/Shifts/Import` voor correcties aan werkelijke diensten. Volgens zijn toelichting vervangt de import bestaande overlappende diensten; niet-overlappende tijden kunnen juist een aanvullende dienst maken. Statuscodes: 1 conceptrooster, 2 geautoriseerd rooster, 3 open werkelijke uren, 5 gesloten werkelijke uren. Voor deze app blijft de bestaande grens gelden: alleen een opnieuw gecontroleerde open urenstaat met status 3. Geen automatische DELETE, geen dagen leegmaken, geen status 5 gebruiken om een gesloten urenstaat te bewerken.

Hij bevestigt ook dat ontbrekende `ShiftActivityId` en `BreakCode` als null mogen worden verstuurd of weggelaten. Ten tijde van die reactie was de PUT-adapter nog niet aangepast; de uitgevoerde ombouw staat bovenaan dit document.

De officiële Swagger is op 3 november opgehaald en gecontroleerd. De v2-import verwacht een **array van `Tamigo.Entities.Services.Shift`**, niet de kleinere `ShiftImport` van de oudere bulkroute. Deze Shift bevat onder meer ShiftId, EmployeeId, DepartmentId, StartTime, EndTime, PlanStatusCode, Comment, BreakCode en ShiftActivityId. De verplichte queryparameter `validateConfiguredWarnings` is aanwezig; `runInBackground` kan expliciet false zijn. Het antwoord is een array ResponseMessage met Success en Message: HTTP 200 alleen bewijst dus niet dat alle importregels zijn geslaagd.

De benodigde aanpassingen aan payload, transport en verificatie zijn inmiddels hierboven uitgevoerd. Herkenning van de gecorrigeerde dienst mag niet blind aannemen dat ShiftId behouden blijft. Hercontrole moet de volledige betrokken medewerker/dag, oorspronkelijke planning, overige werkelijke diensten, pauze, opmerkingen en netto uren vergelijken. Een verplaatste dienst zonder overlap met de oude dienst of een dienst met meerdere overlappende bronregels blijft geblokkeerd totdat de vervangingssemantiek daarvoor expliciet is bewezen. Bij onzekere importuitkomst niet automatisch herhalen of verwijderen.

Eerst één door Feline concreet gekozen open werkelijke dienst voorbereiden, gecontroleerd bevestigen en teruglezen. De geweigerde historische PUT niet automatisch opnieuw uitvoeren. Tijdens deze documentcontrole zijn geen Tamigo-schrijf- of verwijdercalls uitgevoerd en is de productieschakelaar niet gewijzigd.

## Correcties zichtbaar in het overzicht — 3 november 2026

Het managementoverzicht leest een minimale projectie van toegepaste en nog onzekere correcties voor het gekozen datumbereik. Een markering is uitsluitend gekoppeld via medewerker, afdeling, datum en aantoonbaar gekoppelde oorspronkelijke/teruggelezen dienst-ID's. Ook een keten van vervangen dienst-ID's behoudt de eerste bevestigde bronregistratie. Voorbereide en afgewezen aanvragen worden niet als uitgevoerde correcties getoond.

‘Gecorrigeerd’ vereist dat de actuele tijden, pauze en netto uren overeenkomen met de laatste bevestigde correctie. Afwijkende actuele registraties en onzekere pogingen krijgen afzonderlijke meldingen. De uitgeklapte dienst toont een compact wijzigingslog: beheerdernaam, tijdstip en uitsluitend de gewijzigde begin-/eindtijd of pauze met vóór → na. De beheerdernaam wordt afgeleid uit het opgeslagen actor-ID; een ontbrekend profiel wordt niet geraden. Uitgebreide redenen en resultaatmeldingen blijven in de bestaande correctiehistorie, niet in het compacte blok. ‘Vóór onze correctie’ is geen bewijs dat de medewerker zelf die oorspronkelijke registratie invoerde. Wijzigingen die uitsluitend buiten deze app zijn gedaan, hebben hier niet automatisch een eigen historie. Bestaande controlepunten blijven behouden.

De bestaande management- en MFA-controle blijft voor de complete API gelden; historieregels zijn niet rechtstreeks vanuit de browser leesbaar. Onbereikbare of afgekapt opgehaalde historie wordt expliciet gemeld. Deze weergave wijzigt geen Tamigo-diensten of opgeslagen historieregels. Drie bevestigde praktijkcorrecties hebben zowel de oorspronkelijke als de bedoelde registratie beschikbaar. 133 gerichte tests slagen, inclusief identiteitskoppeling, opeenvolgende correcties, ontbrekende historie en de beperkte gegevensprojectie.
