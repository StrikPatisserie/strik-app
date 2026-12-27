import type { ChristmasGroup } from './kerstwerk';

// The app's season id for Sint differs from its stored evaluation slug.
export const autumnSeasons = [
  { id: 'sint', slug: 'sinterklaas', name: 'Sinterklaas' },
  { id: 'kerst', slug: 'kerst', name: 'Kerst' },
  { id: 'oud-en-nieuw', slug: 'oud-en-nieuw', name: 'Oliebollen' },
] as const;
export type AutumnSeason = (typeof autumnSeasons)[number];

export function septemberTasks(year: number): ChristmasGroup[] {
  const day = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', timeZone: 'Europe/Amsterdam' })
    .format(new Date(Date.UTC(year, 11, 5, 12)));
  return [
    {
      note: year === 2027 ? 'Bij de evaluatie stond voor 2027 alleen 31 december in de oliebollenshop. De automatische avondlijst van 21.00 uur stond nog op 2026. Controleer beide instellingen ruim voor de verkoop.' : undefined,
      title: 'Eerste week van september · leg de piekdagen vast',
      tasks: [
        `5 december ${year} valt op ${day}. Bepaal per winkel wanneer we open zijn en op welke dagen klanten hun chocoladeletters en Sintbestellingen kunnen afhalen.`,
        'Bespreek met Lent hoeveel kratten er vóór Kerst moeten staan. Vraag een prijs voor een koelwagen, overleg met Aldi over koelruimte en bekijk een afhaaltent met aparte koeling.',
        'Bepaal de verkoopdagen van de kramen en de afhaaldagen van de oliebollenshop. Controleer expliciet 28, 29, 30 én 31 december voordat je die datums publiceert.',
        'Maak één kalender voor winkels, bakkerij en logistiek. Zet per feestdag de besteldeadlines, productiedagen, winkelritten en verantwoordelijke erbij.',
        'Vraag beschikbaarheid uit voor Tamigo. Reserveer extra inpakhanden, bezorgers, bussen, koelruimte en kraampersoneel voor de piekdagen.',
      ],
    },
    {
      title: 'September · assortiment, prijzen en zakelijke klanten',
      tasks: [
        'Controleer de septemberactie voor speculaas. Vergelijk naturel, luxe amandel en speculaasjes per winkel. Plan de septemberpiek en de week vóór pakjesavond apart.',
        'Maak per feestdag het assortiment definitief. Leg recept, gewicht, porties, verpakking, artikelcode, foto en allergenen vast. Check de levertijd van grondstoffen en drukwerk.',
        'Bereken de prijsverhogingen en pas óók de B2B-lijst aan. Vergelijk winkel, offerte, webshop, Bake-it en Cash-it, inclusief staffels, logo, verpakking en bezorging.',
        'Werk de zakelijke contacten voor Sint en Kerst bij. Plan de folders, mailings en opvolging. Splits combinatieorders naar leverdatum en tel iedere levering één keer.',
        'Zet per website de deadlines, afhaalwinkels en tijdvakken in de agenda. Plan een testbestelling en controleer bij iedere wissel dat de oude actie verdwijnt.',
      ],
    },
  ];
}

export const sintTasks: ChristmasGroup[] = [
  {
    title: 'September · chocoladeletters en lettershop',
    tasks: [
      'Open het juiste Sintjaar in Feestdagen. Plan per productieronde wanneer bestellen sluit, wanneer de letters worden gemaakt en vanaf wanneer afhalen kan.',
      'Kies de spuitletters, vormletters en specials. Controleer alfabet, melk, puur, wit, groot, klein, decoraties, personalisatie en beschikbare aantallen per variant.',
      'Reserveer chocolade, vormen, doosjes, inlays, lint, logo’s en etiketten. Maak een proefletter en controleer of die mét decoratie in het doosje past.',
      'Test een winkelorder en een online order met verschillende letters en smaken. Volg ze tot bevestiging, betaling, productielijst, verdeelbon en afhalen in de gekozen winkel.',
      'Test wijzigen en annuleren, een uitverkochte variant en een bestelling na de deadline. Controleer dat de volgende beschikbare ronde de juiste afhaaldatum toont.',
    ],
  },
  {
    title: 'September en oktober · Sint voor bedrijven',
    tasks: [
      'Maak de zakelijke Sintfolder en foto’s klaar. Neem grote spuitletters, speculaasbrok met letter, pakketten en de mogelijkheden voor een eigen logo mee.',
      'Registreer ook telefonische en gemailde aanvragen met ontvangstdatum. Vraag per klant de letterverdeling, smaken, leveradressen, uiterste tijden en inkoopnummers uit.',
      'Plan vóór de aanvraagpiek tijd voor offertes en logocontrole. Bevestig grote eenmalige volumes opnieuw en laat logo, proefdruk en definitieve aantallen goedkeuren.',
      'Splits pakketten uit per afdeling en tel losse letters of staven in een pakket één keer. Reserveer inpakdagen, verdeelbonnen en routes vóór de winkelpiek.',
    ],
  },
  {
    title: 'Oktober en november · productie en winkels',
    tasks: [
      'Maak in Strak Gepland een prognose per winkel en verkoopdag. Vergelijk dagen vóór pakjesavond én de weekdag. Houd reguliere verkoop, klantorders en B2B apart.',
      'Plan melkletters vroeg. Verdeel de eerste voorraad per winkel, smaak, formaat en letter. Spreek af wanneer winkels tekorten doorgeven en onderling kunnen ruilen.',
      'Plan amandelstaven, kransen, gevuld speculaas, brokken, kruidnoten en Sintgebak. Houd capaciteit vrij om vlak voor pakjesavond bij te bakken.',
      'Test een productieronde met de bakkerij. Vergelijk de lettertotalen, bijzondere wensen en logoprints met de bonnen, ook na een wijziging of extra productiedag.',
      'Lever prijskaartjes en voorbeeldverpakkingen aan de winkels. Plan de Sintnieuwsbrief, Instagram en Facebook met de juiste laatste besteldag voor elke ronde.',
    ],
  },
  {
    title: 'Laatste Sintdagen en overgang naar Kerst',
    tasks: [
      'Laat iedere winkel kort tellen per smaak en maat. Noteer uitverkochte letters met tijdstip, maak een aanvulrit en registreer wat elke winkel echt ontving.',
      'Controleer de afhaalorders per winkel en ronde. Houd klantdozen apart, laat de winkel de uitgifte afvinken en handel niet-opgehaalde orders af.',
      'Spreek af of en wanneer restanten in de aanbieding gaan. Tel de voorraad vóór afprijzen en leg verkopen met korting, retouren en derving apart vast.',
      'Vergelijk definitieve bonnen, Cash-it, zakelijke facturen, receptkosten en gewerkte Tamigo-uren. Archiveer de evaluatie en zet de lettershop en Sintuitingen uit na de laatste ronde.',
    ],
  },
];

export const oliebolTasks: ChristmasGroup[] = [
  {
    title: 'September en oktober · kramen en bezetting',
    tasks: [
      'Bevestig per winkel de kraamplek, verkoopdagen en tijden. Controleer toestemming, stroom, verlichting, beschutting, opbouw, opslag en wie na afloop opruimt.',
      'Verdeel de diensten voor bakken, inpakken, kassa, afhalen en aanvullen. Plan pauzes en achtervang. Spreek af wie per kraam de volgende rit doorbelt.',
      'Vraag zakelijke afnemers zoals AH Gennep naar aantallen per dag en per ronde. Leg afleveradres, lostijd, contactpersoon, verpakkingen en retourafspraken vast.',
      'Reserveer ingrediënten, olie, zakken, poedersuiker, bakken, kratten en onderstellen. Controleer bakcapaciteit, onderhoud, schoonmaak en afvoer van gebruikte olie.',
    ],
  },
  {
    title: 'November · oliebollenshop en kassa',
    tasks: [
      'Stel prijzen in voor naturel, rozijnen en appelbeignets. Beslis of 10 + 1 ook gemengd geldt. Test de actie per soort en gemengd op de website én in de kassa.',
      'Controleer het juiste jaar, alle afhaaldagen, vroege tijdvakken en de aparte tijden op oudejaarsdag. Test per dag de sluiting op de avond ervoor.',
      'Test op mobiel de winkelkeuze, bevestiging van ophalen en betalen, bevestigingsmail, wijzigen, annuleren en de herinnering vóór afhalen. Check ook de melding voor grote orders.',
      'Controleer of betaalde en gratis stuks samen in de productie staan. Oefen aan de winkelbalie het zoeken, toevoegen, afvinken en herstellen van een afhaalorder.',
      'Zet de link naar de oliebollenshop én de teruglink naar de gewone webshop goed. Controleer QR-codes, kraamborden, nieuwsbrief, Instagram en Facebook.',
    ],
  },
  {
    title: 'December · bakplanning en kratten',
    tasks: [
      'Maak per dag, winkel en tijdvak een prognose voor losse verkoop. Tel klantorders apart mee. Houd zakelijke rondes buiten de winkelvoorraad.',
      'Plan per kraam ook kanjers, worstenbroodjes, saucijzenbroodjes, kaasbroodjes en appelbollen met en zonder. Vergelijk echte uitlevering met retouren van vorig jaar.',
      'Controleer de inhoud per krat per product. Tel per winkel en soort klantorders en vrije voorraad eerst samen en rond daarna af op halve kratten. Houd de echte stuks zichtbaar.',
      'Controleer of de avondmail voor dit jaar aanstaat. Test de krattenlijst vóór de eerste verkoopdag, het dagtotaal, de ontvangers en het overzicht in Dagstart.',
      'Zet per ronde ook oliebolzakken, losse poedersuiker en poedersuikerzakjes op de laadlijst. Check de eenheden en de melding bij de bezorgstop.',
    ],
  },
  {
    title: 'Iedere verkoopdag en na oudejaarsdag',
    tasks: [
      'Controleer na de bestelsluiting de laatste orders en wijzigingen. Vergelijk de avondlijst met de productie per soort, de eerste lading en de latere rondes.',
      'Controleer bij opening pinapparaten, wisselgeld, prijslijsten en de rij voor afhalen. Houd voldoende stuks apart per tijdvak en pak de bestellingen vers in.',
      'Noteer per rit vanuit Malden de werkelijke aantallen, aankomst, verpakkingen en lege kratten retour. Werk bij een extra rit de resterende voorraad direct bij.',
      'Vergelijk voor de laatste bakronde de openstaande afhalers met de voorraad per kraam. Noteer tekorten, uitverkooptijden, bijleveringen en niet-opgehaalde bestellingen.',
      'Tel na sluiting per kraam en artikel de retouren. Vul bij geen retour nul in. Houd wat nog verkocht kan worden en derving apart.',
      'Sluit de shop en tijdelijke uitingen. Controleer zakelijke leveringen en facturen, tel emballage en leg afzet, restanten, uren en verbeterpunten vast bij Oud & Nieuw.',
    ],
  },
];
