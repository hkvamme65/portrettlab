# Portrettlab for iPhone

Portrettlab er en norsk webapp for å trene på og gjenkjenne personer som har samtykket. Åpne appen i Safari. Du trenger ikke App Store eller en konto.

## Åpne appen på iPhone

**Fast bruk:** Legg hele `portrettlab`-mappen på et statisk nettsted med HTTPS som du har lov til å bruke. Behold filstrukturen, også `models` og `vendor`. Åpne nettstedets adresse i Safari. For et appikon, velg **Del → Legg til på Hjem-skjerm**. Gjør det før du legger til personer, fordi appen på Hjem-skjermen kan ha eget lager. Når appen viser «Appen er klar til bruk uten nett på denne enheten», er appfilene og modellen lastet ned til det lageret. Safari kan senere fjerne lokalt innhold ved lagringsmangel eller når du sletter nettsteddata.

**Rask test fra Windows, uten Python:**

1. Koble PC og iPhone til samme private Wi-Fi som du stoler på. Bruk bare en PC og et nettverk der du har lov til å starte en lokal webserver.
2. Dobbeltklikk `Start-Portrettlab.cmd` i `portrettlab`-mappen. Finn IPv4-adressen under **Wi-Fi** i listen. Skriv adressen inn i vinduet og trykk Enter.
3. Åpne adressen som vises, for eksempel `http://192.168.1.23:8080/`, i Safari på iPhone. Ikke bruk `localhost` på iPhone. La vinduet stå åpent. Trykk `Ctrl+C` for å stoppe serveren når du er ferdig.

Startfilen bruker Windows PowerShell. Hvis PC-en eller brannmuren blokkerer den, bruk et godkjent HTTPS-nettsted som beskrevet over. Ikke endre sikkerhetsinnstillingene på jobb-PC-en. Lokal HTTP er kun for prøvebruk på et nett du stoler på. Frakoblet bruk krever HTTPS på iPhone. En HTML-fil åpnet direkte fra Filer laster ikke modellen pålitelig.

## Bruk

1. **Tren nettverket.** Skriv inn et navn eller kallenavn. Bekreft at personen har sagt ja. Ta tre ulike bilder eller velg flere fra Bilder. Bruk bare én person per treningsbilde. Prøv ulike vinkler og lys. Velg **Tren og lagre**. Gjenta for hver person. Bruk **Flere bilder** for å legge til eksempler for en eksisterende person.
2. **Gjenkjenn.** Bekreft at alle på bildet har sagt ja. Ta eller velg et bilde med én eller flere personer. Appen nummererer ansiktene den finner. For hvert ansikt kan du bekrefte forslaget, velge riktig registrert person eller bekrefte at personen er ukjent. Ansikter som er små, skjult eller dårlig belyst kan bli oversett. Gå nærmere eller bruk et mindre gruppebilde hvis det skjer.
3. **Valgfritt: lær av et bekreftet svar.** Velg **Bruk som treningsbilde** bare etter at du har sjekket navnet. Appen lagrer ikke nye treningsdata automatisk når du bekrefter et svar. Knappen lagrer bare profilen for det ansiktet, ikke hele bildet.

## Data og begrensninger

- Bilder analyseres på enheten. Bilder, navn og ansiktsprofiler sendes ikke til en server. Appen lagrer navn og numeriske ansiktsprofiler i nettleserens lokale lager. Gruppebildet vises midlertidig. **Fjern bildet** tømmer visningen. **Slett** og **Slett alle personer** fjerner de lagrede profilene. Bilder som du har i Bilder-appen, berøres ikke.
- Ansiktsprofiler er biometriske data. Lokalt lager er ikke et kryptert personvernarkiv. Bruk en enhet du kontrollerer, og samtykke fra dem det gjelder. Appen er ikke egnet til overvåking, adgangskontroll eller sikker identifisering.
- Appen støtter opptil 30 personer, med 3–20 treningseksempler hver. Den viser opptil 25 ansikter per bilde. En gjenkjenning er et forslag, ikke en identitetsbekreftelse. Hvis Safari ikke kan åpne et bilde, bruk et nytt kamerabilde eller JPEG/PNG.
- Gjenkjenning bruker en ferdigtrent modell til å finne ansikter og lage 128-dimensjonale ansiktsvektorer. **Tren og lagre** legger til sentre for et lokalt radialbasislag. Den endrer ikke vektene i den ferdigtrente modellen. Svake eller tvetydige treff gir «ukjent».
- Appen inkluderer de nødvendige modellfilene fra [`@vladmandic/face-api` 1.7.15](https://www.npmjs.com/package/@vladmandic/face-api/v/1.7.15). Se `vendor/face-api.LICENSE` (MIT) og `vendor/tensorflow.LICENSE` (TensorFlow.js, Apache 2.0). Appen trenger ingen CDN, bygg eller backend.

## Ved oppdatering

Endre cacheversjonen øverst i `sw.js` når du endrer appfiler eller modellfiler. Publiser filene samlet. Brukerne får ny versjon når Safari har lastet ned og aktivert den nye tjenestearbeideren.

## Automatiske sjekker

Kjør `node --test matcher.test.js` med Node.js for å sjekke klassifisering, duplikater og avvisning av ukjente ansiktsprofiler. Bruk trinnene nedenfor for å sjekke kamera og bildebibliotek i Safari.

## Sjekk på din iPhone

1. Åpne Hjem-skjerm-appen eller Safari på iPhone. Ta et bilde og velg to andre bilder av samme person. Tren inn minst to personer totalt.
2. Ta et **nytt gruppebilde** med de registrerte personene og eventuelt en samtykkende person som ikke er registrert. Sjekk at numrene hører til riktig ansikt, og at du kan bekrefte og rette hvert forslag.
3. Lukk og åpne appen igjen. Kontroller at personene fremdeles finnes. Slett én person og sjekk at navnet ikke kan velges i nye resultater.
4. Ved HTTPS: Vent til appen er klar for frakoblet bruk. Slå på flymodus, åpne appen på nytt og prøv et bilde som ligger på iPhone.
