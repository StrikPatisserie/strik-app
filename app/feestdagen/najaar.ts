import type { AnnualGroup, ChristmasGroup } from './kerstwerk';

// The app's season id for Sint differs from its stored evaluation slug.
export const autumnSeasons = [
  { id: 'sint', slug: 'sinterklaas', name: 'Sinterklaas' },
  { id: 'kerst', slug: 'kerst', name: 'Kerst' },
  { id: 'oud-en-nieuw', slug: 'oud-en-nieuw', name: 'Oliebollen' },
] as const;
export type AutumnSeason = (typeof autumnSeasons)[number];

export function septemberTasks(year: number): AnnualGroup[] {
  const day = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', timeZone: 'Europe/Amsterdam' })
    .format(new Date(Date.UTC(year, 11, 5, 12)));
  return [
    {
      note: year === 2027 ? 'Check 28 t/m 31 december in de oliebollenshop. Staat de avondmail van 21.00 uur op 2027?' : undefined,
      title: 'Eerste week van september · leg de piekdagen vast',
      tasks: [
        { heading: 'Kies de verkoopdagen', caption: 'Bepaal de opening rond 5 december',
          text: `5 december ${year} valt op ${day}. Bepaal per winkel wanneer we open zijn en op welke dagen klanten hun chocoladeletters en Sintbestellingen kunnen afhalen.` },
        { heading: 'Regel extra koeling in Lent', caption: 'Vraag Aldi en een koelwagenverhuurder',
          text: 'Bespreek met Lent hoeveel kratten er vóór Kerst moeten staan. Vraag een prijs voor een koelwagen, overleg met Aldi over koelruimte en bekijk een afhaaltent met aparte koeling.' },
        { heading: 'Kies de verkoopdagen', caption: 'Check de afhaaldagen van 28 t/m 31 december',
          text: 'Bepaal de verkoopdagen van de kramen en de afhaaldagen van de oliebollenshop. Controleer expliciet 28, 29, 30 én 31 december voordat je die datums publiceert.' },
        { heading: 'Plan roosters en ritten', caption: 'Zet deadlines en ritten in één agenda',
          text: 'Maak één kalender voor winkels, bakkerij en logistiek. Zet per feestdag de besteldeadlines, productiedagen, winkelritten en verantwoordelijke erbij.' },
        { caption: 'Vraag extra hulp via Tamigo',
          text: 'Vraag beschikbaarheid uit voor Tamigo. Reserveer extra inpakhanden, bezorgers, bussen, koelruimte en kraampersoneel voor de piekdagen.' },
      ],
    },
    {
      title: 'September · assortiment, prijzen en zakelijke klanten',
      tasks: [
        { heading: 'Kies het assortiment', caption: 'Plan de speculaasactie per winkel',
          text: 'Controleer de septemberactie voor speculaas. Vergelijk naturel, luxe amandel en speculaasjes per winkel. Plan de septemberpiek en de week vóór pakjesavond apart.' },
        { caption: 'Leg smaken, maten en allergenen vast',
          text: 'Maak per feestdag het assortiment definitief. Leg recept, gewicht, porties, verpakking, artikelcode, foto en allergenen vast. Check de levertijd van grondstoffen en drukwerk.' },
        { heading: 'Verhoog de prijzen, ook B2B', caption: 'Check ook offertes, webshop en kassa',
          text: 'Bereken de prijsverhogingen en pas óók de B2B-lijst aan. Vergelijk winkel, offerte, webshop, Bake-it en Cash-it, inclusief staffels, logo, verpakking en bezorging.' },
        { heading: 'Plan mailings en besteldeadlines', caption: 'Werk de B2B-lijst en mailplanning bij',
          text: 'Werk de zakelijke contacten voor Sint en Kerst bij. Plan de folders, mailings en opvolging. Splits combinatieorders naar leverdatum en tel iedere levering één keer.' },
        { caption: 'Test afhaaltijden en bestelsluitingen',
          text: 'Zet per website de deadlines, afhaalwinkels en tijdvakken in de agenda. Plan een testbestelling en controleer bij iedere wissel dat de oude actie verdwijnt.' },
      ],
    },
  ];
}

export const sintTasks: AnnualGroup[] = [
  {
    title: 'September · chocoladeletters en lettershop',
    tasks: [
      { heading: 'Kies letters en verpakkingen', caption: 'Plan bestel-, productie- en afhaaldagen',
        text: 'Open het juiste Sintjaar in Feestdagen. Plan per productieronde wanneer bestellen sluit, wanneer de letters worden gemaakt en vanaf wanneer afhalen kan.' },
      { caption: 'Kies letters, smaken, maten en versiering',
        text: 'Kies de spuitletters, vormletters en specials. Controleer alfabet, melk, puur, wit, groot, klein, decoraties, personalisatie en beschikbare aantallen per variant.' },
      { caption: 'Bestel dozen en pas een proefletter',
        text: 'Reserveer chocolade, vormen, doosjes, inlays, lint, logo’s en etiketten. Maak een proefletter en controleer of die mét decoratie in het doosje past.' },
      { heading: 'Test de lettershop', caption: 'Test een winkelorder en een weborder',
        text: 'Test een winkelorder en een online order met verschillende letters en smaken. Volg ze tot bevestiging, betaling, productielijst, verdeelbon en afhalen in de gekozen winkel.' },
      { caption: 'Test wijzigen, annuleren en de sluiting',
        text: 'Test wijzigen en annuleren, een uitverkochte variant en een bestelling na de deadline. Controleer dat de volgende beschikbare ronde de juiste afhaaldatum toont.' },
    ],
  },
  {
    title: 'September en oktober · Sint voor bedrijven',
    tasks: [
      { heading: 'Bevestig B2B-orders en logo’s', caption: 'Maak de Sintfolder en de foto’s',
        text: 'Maak de zakelijke Sintfolder en foto’s klaar. Neem grote spuitletters, speculaasbrok met letter, pakketten en de mogelijkheden voor een eigen logo mee.' },
      { caption: 'Vraag smaken, aantallen en adressen op',
        text: 'Registreer ook telefonische en gemailde aanvragen met ontvangstdatum. Vraag per klant de letterverdeling, smaken, leveradressen, uiterste tijden en inkoopnummers uit.' },
      { caption: 'Laat offerte en proefdruk goedkeuren',
        text: 'Plan vóór de aanvraagpiek tijd voor offertes en logocontrole. Bevestig grote eenmalige volumes opnieuw en laat logo, proefdruk en definitieve aantallen goedkeuren.' },
      { caption: 'Plan inpakken, verdelen en bezorgen',
        text: 'Splits pakketten uit per afdeling en tel losse letters of staven in een pakket één keer. Reserveer inpakdagen, verdeelbonnen en routes vóór de winkelpiek.' },
    ],
  },
  {
    title: 'Oktober en november · productie en winkels',
    tasks: [
      { heading: 'Plan de bakrondes en melkletters', caption: 'Maak prognoses per winkel en dag',
        text: 'Maak in Strak Gepland een prognose per winkel en verkoopdag. Vergelijk dagen vóór pakjesavond én de weekdag. Houd reguliere verkoop, klantorders en B2B apart.' },
      { caption: 'Verdeel melkletters vroeg over de winkels',
        text: 'Plan melkletters vroeg. Verdeel de eerste voorraad per winkel, smaak, formaat en letter. Spreek af wanneer winkels tekorten doorgeven en onderling kunnen ruilen.' },
      { caption: 'Houd ruimte vrij om bij te bakken',
        text: 'Plan amandelstaven, kransen, gevuld speculaas, brokken, kruidnoten en Sintgebak. Houd capaciteit vrij om vlak voor pakjesavond bij te bakken.' },
      { caption: 'Check de proefronde met de bakkerij',
        text: 'Test een productieronde met de bakkerij. Vergelijk de lettertotalen, bijzondere wensen en logoprints met de bonnen, ook na een wijziging of extra productiedag.' },
      { heading: 'Plan promotie en prijskaartjes', caption: 'Deel prijskaartjes en plan nieuwsbrief en socials',
        text: 'Lever prijskaartjes en voorbeeldverpakkingen aan de winkels. Plan de Sintnieuwsbrief, Instagram en Facebook met de juiste laatste besteldag voor elke ronde.' },
    ],
  },
  {
    title: 'Laatste Sintdagen en overgang naar Kerst',
    tasks: [
      { heading: 'Check afhalers en tel restanten', caption: 'Tel per smaak en vul tekorten aan',
        text: 'Laat iedere winkel kort tellen per smaak en maat. Noteer uitverkochte letters met tijdstip, maak een aanvulrit en registreer wat elke winkel echt ontving.' },
      { caption: 'Vink afhaalorders per ronde af',
        text: 'Controleer de afhaalorders per winkel en ronde. Houd klantdozen apart, laat de winkel de uitgifte afvinken en handel niet-opgehaalde orders af.' },
      { caption: 'Tel de restanten vóór het afprijzen',
        text: 'Spreek af of en wanneer restanten in de aanbieding gaan. Tel de voorraad vóór afprijzen en leg verkopen met korting, retouren en derving apart vast.' },
      { caption: 'Sluit de lettershop en evalueer',
        text: 'Vergelijk definitieve bonnen, Cash-it, zakelijke facturen, receptkosten en gewerkte Tamigo-uren. Archiveer de evaluatie en zet de lettershop en Sintuitingen uit na de laatste ronde.' },
    ],
  },
];

export const oliebolTasks: AnnualGroup[] = [
  {
    title: 'September en oktober · kramen en bezetting',
    tasks: [
      { heading: 'Regel kramen en bezetting', caption: 'Check plek, stroom en opbouw',
        text: 'Bevestig per winkel de kraamplek, verkoopdagen en tijden. Controleer toestemming, stroom, verlichting, beschutting, opbouw, opslag en wie na afloop opruimt.' },
      { caption: 'Plan diensten, pauzes en achtervang',
        text: 'Verdeel de diensten voor bakken, inpakken, kassa, afhalen en aanvullen. Plan pauzes en achtervang. Spreek af wie per kraam de volgende rit doorbelt.' },
      { heading: 'Check B2B-orders en inkoop', caption: 'Bevestig per klant de aantallen per rit',
        text: 'Vraag zakelijke afnemers zoals AH Gennep naar aantallen per dag en per ronde. Leg afleveradres, lostijd, contactpersoon, verpakkingen en retourafspraken vast.' },
      { caption: 'Bestel olie, ingrediënten en verpakkingen',
        text: 'Reserveer ingrediënten, olie, zakken, poedersuiker, bakken, kratten en onderstellen. Controleer bakcapaciteit, onderhoud, schoonmaak en afvoer van gebruikte olie.' },
    ],
  },
  {
    title: 'November · oliebollenshop en kassa',
    tasks: [
      { heading: 'Test de oliebollenshop en 10 + 1', caption: 'Test 10 + 1 ook met gemengde smaken',
        text: 'Stel prijzen in voor naturel, rozijnen en appelbeignets. Beslis of 10 + 1 ook gemengd geldt. Test de actie per soort en gemengd op de website én in de kassa.' },
      { caption: 'Check alle afhaaldagen en sluitingstijden',
        text: 'Controleer het juiste jaar, alle afhaaldagen, vroege tijdvakken en de aparte tijden op oudejaarsdag. Test per dag de sluiting op de avond ervoor.' },
      { caption: 'Test mobiel bestellen en annuleren',
        text: 'Test op mobiel de winkelkeuze, bevestiging van ophalen en betalen, bevestigingsmail, wijzigen, annuleren en de herinnering vóór afhalen. Check ook de melding voor grote orders.' },
      { caption: 'Tel gratis stuks mee en test afhalen',
        text: 'Controleer of betaalde en gratis stuks samen in de productie staan. Oefen aan de winkelbalie het zoeken, toevoegen, afvinken en herstellen van een afhaalorder.' },
      { caption: 'Check links, QR-codes en kraamborden',
        text: 'Zet de link naar de oliebollenshop én de teruglink naar de gewone webshop goed. Controleer QR-codes, kraamborden, nieuwsbrief, Instagram en Facebook.' },
    ],
  },
  {
    title: 'December · bakplanning en kratten',
    tasks: [
      { heading: 'Plan aantallen per kraam', caption: 'Splits winkel, afhalen en B2B',
        text: 'Maak per dag, winkel en tijdvak een prognose voor losse verkoop. Tel klantorders apart mee. Houd zakelijke rondes buiten de winkelvoorraad.' },
      { caption: 'Vergeet broodjes en appelbollen niet',
        text: 'Plan per kraam ook kanjers, worstenbroodjes, saucijzenbroodjes, kaasbroodjes en appelbollen met en zonder. Vergelijk echte uitlevering met retouren van vorig jaar.' },
      { caption: 'Tel eerst op, rond dan af op halve kratten',
        text: 'Controleer de inhoud per krat per product. Tel per winkel en soort klantorders en vrije voorraad eerst samen en rond daarna af op halve kratten. Houd de echte stuks zichtbaar.' },
      { heading: 'Test de avondmail en laadlijst', caption: 'Test de krattenlijst in mail en Dagstart',
        text: 'Controleer of de avondmail voor dit jaar aanstaat. Test de krattenlijst vóór de eerste verkoopdag, het dagtotaal, de ontvangers en het overzicht in Dagstart.' },
      { caption: 'Zet zakken en poedersuiker op de laadlijst',
        text: 'Zet per ronde ook oliebolzakken, losse poedersuiker en poedersuikerzakjes op de laadlijst. Check de eenheden en de melding bij de bezorgstop.' },
    ],
  },
  {
    title: 'Iedere verkoopdag en na oudejaarsdag',
    tasks: [
      { heading: 'Volg ritten en tel retouren', caption: 'Vergelijk de laatste orders met de lading',
        text: 'Controleer na de bestelsluiting de laatste orders en wijzigingen. Vergelijk de avondlijst met de productie per soort, de eerste lading en de latere rondes.' },
      { caption: 'Check pin, wisselgeld en de afhaalrij',
        text: 'Controleer bij opening pinapparaten, wisselgeld, prijslijsten en de rij voor afhalen. Houd voldoende stuks apart per tijdvak en pak de bestellingen vers in.' },
      { caption: 'Noteer leveringen en lege kratten',
        text: 'Noteer per rit vanuit Malden de werkelijke aantallen, aankomst, verpakkingen en lege kratten retour. Werk bij een extra rit de resterende voorraad direct bij.' },
      { caption: 'Check de voorraad vóór de laatste bakronde',
        text: 'Vergelijk voor de laatste bakronde de openstaande afhalers met de voorraad per kraam. Noteer tekorten, uitverkooptijden, bijleveringen en niet-opgehaalde bestellingen.' },
      { caption: 'Noteer alle retouren, ook nul',
        text: 'Tel na sluiting per kraam en artikel de retouren. Vul bij geen retour nul in. Houd wat nog verkocht kan worden en derving apart.' },
      { caption: 'Sluit de shop en controleer de facturen',
        text: 'Sluit de shop en tijdelijke uitingen. Controleer zakelijke leveringen en facturen, tel emballage en leg afzet, restanten, uren en verbeterpunten vast bij Oud & Nieuw.' },
    ],
  },
];

type Item = { text: string; id: string; caption: string; heading: string };
type Source = Omit<ChristmasGroup, 'tasks'> & { tasks: Item[]; topic: string; annual: boolean };

// Build the overview after assigning the original IDs. Checks remain valid
// when we change a short label or move a task to a different row.
export function compactChecklist(groups: Source[], year: number) {
  const format = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' });
  const panels = [
    { topic: 'September', icon: '/icons_strik_agenda.svg', month: 8, day: 1, focus: 'Koeling in Lent via Aldi of een koelwagen?' },
    { topic: 'Sinterklaas', icon: '/APP_icons_strik_SINT.svg', month: 11, day: 5, focus: 'Plan de melkletters vroeg' },
    { topic: 'Kerst', icon: '/evaluation-icons/kerst.svg', month: 11, day: 24, focus: 'Tel op 23 december ook de vriezer' },
    { topic: 'Oliebollen', icon: '/evaluation-icons/oud-en-nieuw.svg', month: 11, day: 31, focus: 'Check alle afhaaldagen en de avondmail' },
  ];
  return panels.map(panel => {
    const source = groups.filter(group => group.topic === panel.topic);
    const rows = new Map<string, Item[]>();
    for (const { annual, tasks } of source) {
      if (!annual) continue;
      for (const task of tasks) {
        const row = rows.get(task.heading) ?? [];
        row.push(task);
        rows.set(task.heading, row);
      }
    }
    return {
      ...panel,
      date: format.format(new Date(Date.UTC(year, panel.month, panel.day, 12))),
      rows: Array.from(rows, ([text, tasks]) => ({ text, tasks })),
      tips: source.filter(group => !group.annual),
      notes: source.flatMap(group => group.annual && group.note ? [group.note] : []),
    };
  });
}
