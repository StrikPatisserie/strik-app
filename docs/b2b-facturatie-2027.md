# B2B-bestellen en factureren vanaf 2027

Afgesproken met Feline op 4 december 2026 voor de Sint- en Kerstfolders.

## Ingebouwd

- Vanaf editie 2027 kiest iedere aanvrager expliciet **Op factuur** of **In de winkel betalen**. Er is geen vooraf gekozen antwoord.
- Bij een product met eigen logo is een JPEG of PNG verplicht bij de aanvraag (maximaal 4 MB). Later nasturen is vanaf die editie geen alternatief. De server controleert ook het werkelijke bestandstype.
- De betaalwijze blijft bij de B2B-bestelling bewaard, zichtbaar in de lijst, bij bewerken, in het invoerhulpje, het werkoverzicht en op de verdeelbon. De interne aanvraagmail vermeldt de keuze.
- **In de winkel betalen** betekent een transactie klaarzetten, nog niet **Al betaald**. Dat blijft een afzonderlijke registratie. Deze bestellingen horen niet in de selectie **Op factuur**.
- De publieke folders van 2026 blijven de bestaande werkwijze gebruiken. Dit zet geen seizoen open.

## Gewenste facturatiestroom — nog niet geactiveerd

Feline bevestigt dat facturen in Bake-it nu eerst handmatig klaargezet worden. Pas daarna gaan ze automatisch naar Basecone. Alleen een productieboeking maakt volgens deze bevestiging dus nog geen verkoopfactuur aan.

1. De definitieve B2B-bestelling blijft de bron voor klant, factuuradres, factuurmail, PO/referentie, prijzen, logo, verpakking, korting en bezorgkosten.
2. Voor **Op factuur** maakt de app een verkoopfactuur. Verzending naar het factuuradres van de klant, met een kopie aan **facturen@strik-banket.nl**. Een contactpersoon kan afzonderlijk een kopie ontvangen.
3. Voor dezelfde bestelling in Bake-it uitsluitend een productieboeking onder **B2B productiebestelling**, voor productie en de Qlikview-aantallen. Niet ook een Bake-it-factuur klaarzetten.
4. Voor **In de winkel betalen** de winkeltransactie klaarzetten en na afrekenen **Al betaald** vastleggen. Geen tweede B2B-factuur of tweede omzetboeking maken voor die winkelbetaling.
5. Een bestelling met **Al betaald** wordt niet opnieuw gefactureerd. Ook webshopbetalingen blijven afzonderlijk herkenbaar.

## Benodigd voor activering

- De daadwerkelijke doorstuurregel van facturen@strik-banket.nl controleren en met een testfactuur vaststellen dat deze als **verkoopfactuur** in de juiste Basecone/Exact-administratie terechtkomt. Een kopie-mail alleen bewijst de juiste boeking niet.
- Eén factuurreeks en de juiste Strik-rechtspersoon, KvK-, btw- en bankgegevens vastleggen. Gebruik voor productieboekingen geen tweede boekingsroute voor dezelfde omzet. Eerst één factuurbetaling én één winkelbetaling van order tot administratie vergelijken.
- Factuurmoment en betalingstermijn instellen; factuurnummer en inhoud definitief bewaren. Latere wijzigingen verwerken via correctie/creditnota, zonder een verzonden factuur stilzwijgend te herschrijven.
- Een vaste koppeling tussen order en factuur voorkomt dubbele facturen. Verzending en de kopie naar Basecone apart registreren en herhaalpogingen zonder dubbele boeking uitvoeren.
- Een factuurmail is **geen terugkoppeling van een betaling**. Voor een actuele betaalstatus in de app is nog een Exact-koppeling of een expliciete handmatige registratie nodig. Tot die tijd niet automatisch als betaald markeren.
- Bij de seizoensstart van 2027 pas facturatie inschakelen nadat de volledige proef is gecontroleerd. De huidige wijziging maakt of verstuurt nog geen facturen.

Bronnen voor de mailroute (geraadpleegd 4 december 2026):

- [Basecone: aanleveren via e-mail](https://support.basecone.com/nl/articles/1336404-aanleveren-via-de-e-mail) — documentaanlevering en verkooplabel `[VRK]`.
- [Basecone: een forward instellen](https://support.basecone.com/nl/articles/1656519-aanpassen-van-het-basecone-e-mailadres-of-het-instellen-van-een-forward) — eigen e-mailadres laten doorsturen.
