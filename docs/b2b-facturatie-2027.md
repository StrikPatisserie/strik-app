# B2B-bestellen en factureren vanaf 2027

Afgesproken met Feline op 4 december 2026 voor de Sint- en Kerstfolders.

## Ingebouwd

- Vanaf editie 2027 kiest iedere aanvrager expliciet **Op factuur** of **In de winkel betalen**. Er is geen vooraf gekozen antwoord.
- Bij een product met eigen logo is een JPEG of PNG verplicht bij de aanvraag (maximaal 4 MB). Later nasturen is vanaf die editie geen alternatief. De server controleert ook het werkelijke bestandstype.
- De betaalwijze blijft bij de B2B-bestelling bewaard, zichtbaar in de lijst, bij bewerken, in het invoerhulpje, het werkoverzicht en op de verdeelbon. De interne aanvraagmail vermeldt de keuze.
- **In de winkel betalen** betekent een transactie klaarzetten, nog niet **Al betaald**. Dat blijft een afzonderlijke registratie. Deze bestellingen horen niet in de selectie **Op factuur**.
- De publieke folders van 2026 blijven de bestaande werkwijze gebruiken. Dit zet geen seizoen open.

## Facturatie vanuit de app

Afgesproken op 4 december 2026: geen betaalstatuskoppeling. De bestaande route van **facturen@strik-banket.nl** naar Basecone/Exact blijft gebruikt worden.

- Verkoper: **Strik Banketbakkerij BV**, Ambachtsweg 4, 6581 AX Malden. KvK **09147975**, btw **NL814243738B01**, IBAN **NL36RABO0167935798**.
- Management krijgt bij iedere niet-gearchiveerde bestelling de knop **Facturatie**, ook in editie 2026. Controleer het volledige factuuradres, factuurmail, eventueel contact-CC en verplicht PO-/inkoopnummer. De bestaande factuurinformatie en prijsafspraak zijn erbij te raadplegen.
- Regels worden voorgesteld vanuit het invoerhulpje. Controleer aantallen, prijzen, logo/verpakking, korting, bezorging en btw. Het totaal exclusief btw moet exact overeenkomen met de opgeslagen prijsafspraak. Een concept-PDF en mailvoorbeeld zijn beschikbaar voordat verzending wordt aangezet.
- **Handmatig versturen:** controleer de gegevens en kies **Verstuur factuur · eerst controleren**. Een tweede scherm toont ontvangers, factuuradres, levering, PO, regels, btw, totaal, PDF en mailvoorbeeld. Bevestig dat de bestelling niet elders is gefactureerd en kies **Bevestigen en factuur versturen**. Pas dan worden een nummer gereserveerd, de PDF bewaard en de mail verzonden. Een leverperiode met begin- en einddatum is hiervoor ook toegestaan.
- **Automatisch vanaf 2027 (aparte keuze):** na de controle wordt de factuur automatisch **één kalenderdag vóór de vaste leverdatum** verstuurd, vanaf circa 09:05 Nederlandse tijd. De controle loopt ieder uur tot 22:05; tijdelijke fouten worden binnen die dag opnieuw geprobeerd.
- Verzending naar het gecontroleerde factuurmailadres, met CC aan **facturen@strik-banket.nl** en eventueel de contactpersoon. De tekst verschilt voor afhalen en bezorgen.
- Betaling binnen **14 werkdagen**, gerekend vanaf de dag na de factuurdatum. Weekenden en officiële Nederlandse feestdagen tellen niet mee. De exacte uiterste betaaldatum staat in mail en PDF.
- Alleen definitieve factuurbestellingen uit een open seizoen komen in aanmerking. Geen app-factuur voor winkelbetaling, al betaald of webshop. Automatische verzending vereist editie 2027 of later en een vaste leverdag; voor weekbestellingen moet altijd eerst een datum of periode worden vastgelegd. Bestaande bestellingen uit 2026 worden uitsluitend na de dubbele handmatige controle verstuurd, nooit automatisch.
- Bake-it: uitsluitend invoeren onder **B2B productiebestelling** voor productie en Qlikview; niet nogmaals een factuur klaarzetten. Feline bevestigt dat Bake-it pas na handmatig klaarzetten naar Basecone stuurt.

## Bewaren, wijzigingen en fouten

- Eigen reeks **B2B-JAAR-00001**. Nummer en inhoud worden bij het factuurmoment definitief bewaard, gekoppeld aan één bestelling. Het PDF-archief is privé en alleen via management te downloaden.
- Prijs-, klant- of leveringswijzigingen na controle blokkeren verzending tot opnieuw is gecontroleerd. Operationele vinkjes zoals gemaakt/ingepakt blokkeren niet.
- Automatische verzending kan vóór vaststelling worden uitgezet. Een vastgestelde factuur wordt niet overschreven: correcties en creditnota’s lopen via de administratie.
- De handmatige bevestiging geldt alleen voor de gecontroleerde inhoud, ontvangers en dag. Wijzigingen of een verstreken dag vereisen opnieuw controleren. De automatische verwerking slaat handmatige facturen over.
- Herhaald verwerken geeft geen tweede factuur of tweede verzending na een bevestigde succesvolle verzending. Bij een onzekere mailuitkomst wordt automatisch opnieuw versturen geblokkeerd; controleer dan eerst de mailadministratie.
- Het verstrijken van het factuurmoment leidt niet tot stilzwijgend te laat verzenden. Die bestelling moet de administratie afhandelen. Een fout of ontbrekende controle staat in het factuurvenster; de geplande controle meldt aandachtspunten ook als foutstatus.
- **Verstuurd** betekent geaccepteerd door de bestaande mailverbinding, niet betaald of bewezen bezorgd. Er wordt geen betaalstatus uit Exact of Basecone opgehaald.

## Validatie

Geïsoleerde tests met fictieve orders en een nagebootste mailverbinding controleren bedragen, btw, werkdagen, uitzonderingen, wijzigingen, opslagfouten en dubbele verwerking. PDF en mail zijn visueel gecontroleerd. Tijdens de implementatie zijn geen echte facturen aangemaakt of klantmails verzonden.
