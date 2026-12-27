// Recurring tasks only. Dates, offers and quantities from one year belong in its evaluation.
export type ChristmasGroup = { title: string; tasks: string[]; note?: string };

export const annualChristmasTasks: ChristmasGroup[] = [
  {
    title: 'Begin oktober · planning en capaciteit',
    tasks: [
      'Open het juiste kerstjaar in Feestdagen. Spreek per onderdeel af wie het regelt en wanneer het klaar moet zijn.',
      'Leg per winkel de openingstijden, afhaaldagen en tijdvakken vast. Bepaal hoeveel bestellingen en bezorgadressen er per tijdvak bij kunnen.',
      'Loop met elke winkel de koelruimte, vriezer en afhaalplek na. Reserveer extra ruimte en spreek af wat al vóór de 24e kan komen.',
      'Plan in Tamigo de bakkers, inpak, extra winkelhulp en chauffeurs. Regel ook iemand voor de middagrit op de 23e en vervanging bij uitval.',
      'Vraag Koenen en de andere leveranciers per leverdag om de besteldeadline. Spreek met Arjan af of en tot wanneer we na sluiting van de webshop mogen aanvullen.',
    ],
  },
  {
    title: 'Oktober · assortiment en prijzen',
    tasks: [
      'Maak het kerstassortiment definitief met de bakkerij. Kies per product de smaken, maten, porties, verpakking, verkoopdagen en het maximum per dag.',
      'Leg vast wat alleen op bestelling gaat, wat ook in de winkel ligt en welke gewone producten tijdelijk vervallen. Check de overgang van Sint naar Kerst.',
      'Werk kostprijzen bij met grondstoffen, arbeid, verpakking en inkoopbrood. Bepaal de prijsverhogingen en controleer de marge per artikel.',
      'Voer de nieuwe winkelprijzen door in Bake-it, Cash-it, de webshop, de app, prijskaartjes, folder en papieren bestellijst. Vergelijk een proefbon met de lijst.',
      'Verhoog ook de prijzen op de B2B-lijst en in de zakelijke folder en offertesjablonen. Check staffels, logo, verpakking, bezorgkosten en bedragen inclusief en exclusief btw. Houd bestaande prijsafspraken apart.',
      'Controleer artikelnummers en varianten in alle systemen. Test een losse petit gâteau én een doosje van zes, kleine en grote stollen en halve broden.',
    ],
  },
  {
    title: 'Oktober · zakelijke kerstpakketten',
    tasks: [
      'Stel pakketten en aantallen per onderdeel vast. Reserveer op tijd dozen, lint, stickers, kaartjes, logoprints en eventuele QR-codes.',
      'Werk de B2B-contactlijst bij, haal dubbelen eruit en plan de zakelijke mailing en opvolging. Vermeld uiterste bestel-, wijzigings- en logoaanleverdata.',
      'Controleer per opdracht offerte, akkoord, leveradressen, afhaalwinkel, tijden en aantallen per adres. Vraag het juiste logo en laat de proefdruk goedkeuren.',
      'Koppel elke order één keer aan Bake-it en de productie per afdeling. Controleer bij meerdere bonnen voor één adres of het om één stop of twee leveringen gaat.',
      'Leg inkoopnummer, factuuradres, betaalwijze en eventuele deelfacturen vast. Houd betaald in de winkel, online betaald en op rekening uit elkaar.',
    ],
  },
  {
    title: 'Vóór publicatie · webshop en winkels',
    tasks: [
      'Stel de besteldeadlines op de website in voor afhalen én bezorgen. Controleer jaar, datum, tijd, tijdvakken, uitzonderingen per winkel en dagen waarop de winkel dicht is.',
      'Test of de webshop vlak vóór de deadline bestellen toestaat en daarna sluit. Check ook gewone producten, mobiel afrekenen, afhaalkeuze, bezorggebied en bezorgkosten.',
      'Doe een proefbestelling voor afhalen en bezorgen. Volg beide van betaling en bevestiging tot Bake-it, herinneringsmail, verdeellijst en route. Haal de testorders er daarna uit.',
      'Controleer de twee kerstklanten per winkel in Cash-it. Test vooraf betalen en betalen bij afhalen tot in de rapportage, inclusief een extra aankoop aan de kassa.',
      'Laat de winkels een papieren bestelling oefenen. Check ordernummer, telefoon, afhaaldag, tijdvak, betaald of nog te betalen, wijzigingen en annuleringen.',
      'Vergelijk alle data en tijden op homepage, kerstpagina, winkelposter, bestellijst, bevestiging en herinneringsmail. Scan de gedrukte QR-codes met een telefoon.',
    ],
  },
  {
    title: 'November · drukwerk, campagne en team',
    tasks: [
      'Maak de productfoto’s en teksten definitief. Controleer per product allergenen, bewaaradvies, ontdooien, afbakken en serveertips. Werk de pagina achter de afbak-QR bij.',
      'Bestel de kerstfolders, bestellijsten, prijskaartjes, etiketten en stickers. Maak een proefprint op ware grootte en verdeel ruim op tijd over de winkels.',
      'Plan de nieuwsbrief in Leat en berichten op Instagram én Facebook. Neem de start, favorieten, laatste besteldag en wat na sluiting nog in de winkel te koop is mee.',
      'Bij een winactie zoals Strikopoly eerst prijzen, voorwaarden en trekkingen per kanaal vastleggen. Plan ook het berichten van de winnaars en het apart leggen van de prijzen.',
      'Controleer de medewerkerslijst, verzamel persoonlijke notities en maak de kerstbrieven. Bestel de personeelscadeaus en plan het inpakken en uitdelen.',
    ],
  },
  {
    title: 'November en december · prognose en inkoop',
    tasks: [
      'Maak in Strak Gepland een prognose per week, winkel, dag en artikel. Vergelijk dezelfde verkoopdagen, alleen de huidige winkels en de juiste productmaten.',
      'Gebruik definitieve daglogistiekbonnen per uitleverdatum. Vervang gecorrigeerde dagrapporten en tel kopieën één keer. Vergelijk met Cash-it, retouren en het tijdstip van uitverkoop.',
      'Houd vrije winkelverkoop, papieren klantbestellingen, webshop, bezorging en B2B uit elkaar. Controleer bij afhalen welke voorbestellingen ook als losse verkoop zijn aangeslagen.',
      'Spreek met Roos voor nieuwe kerstspecials per winkel een startaantal af. Noteer doosjes én losse stuks en werk de prognose bij zodra de winkels hun aantallen doorgeven.',
      'Plan per afdeling wat nog gemaakt moet worden. Trek getelde bruikbare voorraad af, ook uit de vriezer. Check vooraf chocoladeversiering, bodems, vullingen, dozen en onderstellen.',
      'Controleer de inkoop van brood, afbakartikelen en verpakkingen per leverancier. Leg voor gemengde zakken vast wie mengt en rond per soort en winkel af op hele inkoopzakken.',
    ],
  },
  {
    title: 'Vóór de kerstweek · klaar voor de piek',
    tasks: [
      'Geef elke winkel een compacte bestellijst per dag met kerstspecials bovenaan en Koenen op een apart A4. Zet de bevestigde deadlines op de lijst.',
      'Spreek af wie vóór de winkelstop nog aantallen mag wijzigen. Geef de bakkers één moment voor de voorlopige en één voor de definitieve productielijst.',
      'Test het inlezen van de verdeellijsten en de dagbonnen. Check de datum, alle pagina’s, de laatste importtijd, ontbrekende orders en dubbele bonnen.',
      'Print per winkel lange vouwlabels BESTELD en WINKELVOORRAAD. Leg nietmachines, stiften, turflijsten, kratten en onderstellen in beide maten klaar.',
      'Plan de bussen en rondes vanuit Malden, inclusief terugkomst en tussentijds laden. Check chauffeurs, telefoons, toegang tot de route en opmerkingen per stop.',
    ],
  },
  {
    title: '22 december en bij sluiting van de webshop',
    tasks: [
      'Laat de winkels op de 22e hun voorlopige vrije winkelbestelling voor de 24e invoeren. Geef de bakkerij een compacte prognose per afdeling.',
      'Zet automatisch printen voor 24 december uit vóór je de productielijsten opent. Controleer of alle bestelkanalen op de afgesproken tijd gesloten zijn.',
      'Controleer de laatste webshoporders, kerstklanten, bezorging en zakelijke orders in Bake-it. Vergelijk aantallen per product met de verdeelmatrix en los verschillen op.',
      'Feline mailt Arjan de definitieve klantbestelling voor brood volgens de afspraak met Koenen. Neem alle afhaalwinkels en bezorging mee. De winkels bestellen zelf alleen voor vrije verkoop.',
      'Print één broodlijst per winkel en één voor bezorgen. Spreek met Heyendaal af wat apart moet blijven en wie de gemengde zakken voor bezorging maakt.',
      'Markeer de eerste productielijst als VOORLOPIG. Rond een eventuele winactie volgens de gepubliceerde voorwaarden af en bevestig waar de winnaars hun prijs ophalen.',
    ],
  },
  {
    title: '23 december · tellen, maken en verdelen',
    tasks: [
      'Tel vóór de definitieve bestelling de vrije voorraad in winkel, koeling en vriezer. Trek ook bevestigde naleveringen af. Pas de voorlopige aantallen aan en houd gereserveerde producten apart.',
      'Sluit de winkelinvoer op het afgesproken tijdstip. Print de definitieve Bake-it-lijsten, haal vorige versies weg en markeer wat al klaar is of in productie zit.',
      'Maak per winkel aparte afvinklijsten voor Kerstklant, webshop en winkelvoorraad, plus een lijst voor bezorgen. Check aantallen, maten en voorgesneden varianten.',
      'Verdeel product voor product. Zet winkel, datum, kratnummer en BESTELD of WINKELVOORRAAD op elke krat. Bevestig wie de middagrit kan aannemen.',
      'Laat elke winkel de ontvangst bevestigen. Trek per artikel af wat echt is ontvangen en maak een restlijst voor de ochtend van de 24e.',
    ],
  },
  {
    title: '24 december · uitleveren en afsluiten',
    tasks: [
      'Controleer de bezorgbestellingen als eerste. Check daarna per winkel de restlijst, uitzonderingen en tekorten vóór de laatste bus vertrekt.',
      'Controleer bij afhalen het bonnummer en de betaalstatus. Vink de uitgifte af en houd extra aankopen herkenbaar voor de verkoopanalyse.',
      'Noteer per winkel wanneer iets op is, extra leveringen en onderlinge verschuivingen. Tel na sluiting wat blijft, retour gaat of derving is. Vergeet de vriezer niet.',
      'Controleer de ontvangst en retour van kratten en onderstellen. Zet de normale printerinstellingen terug en check de webshop voor de dagen na Kerst en Oud en Nieuw.',
    ],
  },
  {
    title: 'Na Kerst · afronden en leren',
    tasks: [
      'Vergelijk alle B2B-leveringen met de facturen, aantallen en prijsafspraken. Controleer dubbele en ontbrekende facturen en reeds betaalde orders.',
      'Bewaar de definitieve Bake-it-bonnen, Cash-it-verkoop, webshop- en kerstklantlijsten, voorraden en retouren per winkel en datum. Markeer ontbrekende tellingen.',
      'Evalueer met winkels, bakkerij en chauffeurs wat op was, wat overbleef en wat te laat kwam. Zet concrete verbeterpunten in ‘Tips voor volgende keer’.',
      'Archiveer assortiment, prijzen, drukwerk, roosters en routes. Controleer open orders en rond de kersteditie in Feestdagen af.',
    ],
  },
];
