# Kerstbestellijst

Private winkel-logboek naast de papieren bestelbon. De bestaande winkelrechten bepalen welke winkelgegevens een medewerker ziet; management en logistiek kunnen alle vier winkels zien. Bestelnummer is uniek per winkel en seizoenjaar. Annuleren bewaart het logboek.

## Herinneringen

De Vercel-cron loopt elke vijf minuten tussen 14 en 22 UTC. De database selecteert uitsluitend open bestellingen voor morgen, met e-mailtoestemming en een adres, vanaf 16:00 Europe/Amsterdam. Hierdoor blijft het tijdstip ook na zomer-/wintertijd goed. Latere invoer wordt bij een volgende ronde meegenomen.

De verzending gebruikt de bestaande WordPress-mailtransportfunctie, die een mail-UUID bewaart en dezelfde mail niet tweemaal verstuurt. Geen bruidstaartafspraak wordt aangemaakt. Bestaande productievariabelen: CRON_SECRET, WORDPRESS_MEDIA_USERNAME, WORDPRESS_MEDIA_APPLICATION_PASSWORD. De database bewaart een onveranderlijke mailsnapshot en de verzendstatus. Een onzekere verzending wordt niet blind opnieuw verstuurd; de winkel ziet dat controle nodig is.

Betaalstatus, bedrag, telefoon en interne opmerkingen veroorzaken geen nieuwe herinnering. Wijzigingen aan klantnaam, nummer, e-mail, dag, tijdvak of locatie krijgen een nieuwe mailversie. Wijzigen tijdens het versturen wordt kort geblokkeerd. Geannuleerde en afgehandelde bestellingen krijgen geen reminder.

## Controle

`node --test tests/christmas-store-orders.test.cjs`

Bouw- en typecontrole met de bestaande projectscripts. Databasecontrole van aanmaken/herhalen, dubbele nummers, wijzigingsconflicten, mailversies, mail-lock en statuswisselingen is op 4 december 2026 in een teruggedraaide transactie uitgevoerd. Beide tabellen zijn alleen servermatig toegankelijk (RLS en ingetrokken anon/authenticated-rechten). Er zijn geen testmails naar klanten verstuurd.

## Compacte bestellijst
- Afhalen/bezorgen staat vast op 24 december van het gekozen seizoen. Geen datumveld.
- Ronde BESTELIJST-knop op home en bij Winkel; bedrag/bijzonderheden en oudere seizoenen zijn ingeklapt.
- Verwijderen vraagt een bevestigingsvenster met naam, nummer, winkel en een extra vinkje.
- Verwijderde orders blijven als auditrecord bewaard, verdwijnen uit alle normale lijsten en komen niet meer in aanmerking voor herinneringen. Hun bestelnummer is opnieuw te gebruiken. De bestaande lock voorkomt verwijderen terwijl een mail daadwerkelijk wordt verstuurd.
