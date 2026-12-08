# NEXUS OS

Een modulair, persoonlijk ecosysteem voor web, Windows, Android en smartwatch. Zie het projectdocument (v0.3) voor visie en roadmap.

Deze repository bevat versie **0.7**: een webdesktop met vensterbeheer, een mobiele weergave voor de OnePlus 15R, notities die offline werken en via een account synchroniseren, de thema's **NEXUS Focus** en **NEXUS Pulse**, en **NEXUS Connect**: gekoppelde apparaten en end-to-end versleutelde meldingen van je gsm naar je pc en van NEXUS naar je gsm en horloge. De webapp is als PWA installeerbaar en er is een Windows-app. Sinds 0.7 is er ook **NEXUS AI**, een assistent die acties pas uitvoert na je toestemming, plus herinneringen en ontwikkelaarstools.

## Structuur

```
apps/web                React + TypeScript + Vite + Tailwind webapp (PWA)
apps/desktop            Windows-app (Tauri) rond dezelfde interface
apps/android-companion  Kotlin-app die gekozen Android-meldingen versleuteld doorstuurt, en in wear/ de horloge-app
packages/core           Gedeelde types en logica: thema's, vensterbeheer, notities, sync, Connect
supabase                Databaseschema (migraties) voor accounts, sync en Connect
api                     Vercel-functies op de server, nu alleen NEXUS AI (api/ai.ts)
```

Later volgen `packages/ui` en `packages/api-client`.

## Aan de slag

Vereist Node 20 of nieuwer.

```bash
npm install
npm run dev        # ontwikkelserver op http://localhost:5173
npm test           # unit- en componenttests
npm run typecheck
npm run build      # productiebuild in apps/web/dist
npm run e2e -w @nexus/web   # rooktests in een echte browser (na de build; eenmalig: npx playwright install chromium)
```

### Tokens sparen met RTK (optioneel, eigen pc)

[RTK](https://github.com/rtk-ai/rtk) kort de uitvoer van commando's (tests, git, builds) in voordat
Claude Code ze leest. Dat is een keuze per toestel: de repo zet het niet aan, en in de cloud-sessies
draait het niet, omdat RTK verandert wat Claude van een commando te zien krijgt.

```bash
winget install rtk-ai.rtk      # Windows (Linux/macOS: brew install rtk-ai/tap/rtk)
rtk init -g --dry-run          # eerst kijken wat het aanpast
rtk init -g                    # hook in ~/.claude/settings.json, daarna Claude Code herstarten
rtk gain                       # hoeveel het bespaarde
```

- Eén commando zonder RTK: `RTK_DISABLED=1 npm test` of `rtk bypass npm test`.
- Telemetrie staat standaard uit; zet ze niet aan (`rtk telemetry enable`).
- Weer weg: `rtk init -g --uninstall`.
- Ponytail (in de repo) blijft gewoon werken; RTK komt daar los bovenop.

## Deployen op Vercel

Importeer de repository in Vercel. `vercel.json` regelt installatie, build en de outputmap. Elke pull request krijgt dan een preview-URL.

Zonder Supabase werkt de app volledig lokaal. Voor synchronisatie zet je in Vercel (Settings > Environment Variables) de waarden uit `.env.example`. Lokaal kopieer je `.env.example` naar `apps/web/.env.local`.

## Supabase instellen

1. Maak een project op supabase.com.
2. Open de SQL Editor en voer de bestanden in `supabase/migrations` in volgorde uit: eerst `20261019000000_notes.sql` (notities), dan `20261019120000_connect.sql` (apparaten en meldingen) en `20261020100000_settings.sql` (profielen op al je toestellen). Dat maakt de tabellen, de toegangsregels (row-level security) en realtime aan.
3. Zet onder Authentication > URL Configuration de **Site URL** op je Vercel-adres en voeg `http://localhost:5173` en je preview-URL's (bijvoorbeeld `https://*-jouwnaam.vercel.app/**`) toe bij **Redirect URLs**. De link van "Wachtwoord vergeten?" komt anders niet terug in de app.
4. Kopieer onder Project Settings > API de project-URL en de anon/publishable key naar de omgevingsvariabelen.
5. **Database-check**: voer ook `20261029090000_schema_check.sql` uit. Daarna toont **Account** (als je aangemeld bent) welke SQL-stappen nog ontbreken, in de juiste volgorde, met per stap een knop **SQL kopiëren**, een knop **Alles in één keer kopiëren** (elke migratie vanaf de oudste ontbrekende stap, op volgorde) en een link **SQL Editor openen** naar je Supabase-project. Zonder die stap kijkt NEXUS alleen na welke tabellen bestaan. Elke migratie mag opnieuw lopen, ook met gegevens in de database (`drop policy if exists`, realtime met `duplicate_object`, oudere sleutellijsten van `user_settings` als `not valid`); `supabase/tests/run.sh` voert ze daarom op het eind allemaal een tweede keer uit. Wie een nieuwe migratie toevoegt, houdt ze zo herhaalbaar en zet ze ook in `SCHEMA_STEPS` in `packages/core/src/schemaCheck.ts` (een test controleert dat elk bestand bestaat).
6. Optioneel: zet onder Authentication > Sign In / Providers > Email "Confirm email" uit, dan kun je met een wachtwoord een account maken zonder bevestigingsmail. De ingebouwde mailservice van Supabase verstuurt maar een paar mails per uur.

## Hoe synchronisatie werkt

Elk apparaat bewaart al je notities in een lokale database (IndexedDB) en werkt dus volledig offline. Wijzigingen komen in een wachtrij en gaan naar Supabase zodra je online bent, bij het openen van de app, elke minuut en meteen wanneer een ander apparaat iets wijzigt. Bij een conflict wint de laatste wijziging; verwijderde notities worden als "tombstone" bewaard zodat de verwijdering ook andere apparaten bereikt. Row-level security zorgt dat elk account alleen zijn eigen data kan lezen of wijzigen.

**Documenten syncen**: de apps die één document in `user_settings` bewaren (`DocStore` en `startDocSync` in `apps/web/src/state/docStore.ts`) lezen hun rij via `pullSetting`. Wat binnen 20 ms gevraagd wordt (bij het opstarten, bij terugkeren naar NEXUS en bij de poll om de 5 minuten), gaat samen in één `select … in (keys)`. Elk document synct één keer per aanmelding, niet opnieuw bij elke token-vernieuwing. Wijzigt een document op een ander apparaat, dan merkt NEXUS dat via één gedeeld realtime-kanaal op `user_settings` (`watchSetting` in `apps/web/src/sync/settingsChannel.ts`) en synct alleen dat document meteen; de poll om de 5 minuten blijft als vangnet. `@nexus/core` staat op `sideEffects: false`, zodat de bundel bij het opstarten alleen de core-code bevat die het opstarten nodig heeft.

## NEXUS Connect

Elk apparaat (een browser, later de Windows-app, de Android companion) maakt bij het koppelen een eigen sleutelpaar. De private sleutel verlaat het apparaat nooit: in de browser staat hij niet-exporteerbaar in IndexedDB, op Android in de keystore. Een melding wordt per ontvanger versleuteld (ECDH P-256, HKDF-SHA256, AES-256-GCM; zie `packages/core/src/connectCrypto.ts`). Supabase ziet dus alleen publieke sleutels en onleesbare gegevens. De ontvanger haalt een melding op, bewaart ze lokaal en verwijdert ze van de server; wat niet wordt opgehaald, verdwijnt na een dag.

Elk apparaat toont een code van 12 tekens (bv. `E1E3-C193-16C7`). Vergelijk die op beide schermen voor je een apparaat vertrouwt. In **Apparaten** zie je alles wat gekoppeld is en kun je een apparaat intrekken; afmelden trekt het huidige apparaat in.

### Android companion

GitHub Actions bouwt de app bij elke wijziging op `main` en zet `nexus-companion.apk` bij de [releases](https://github.com/nahte-28/Nexus-OS/releases).

1. Download de APK op je gsm en installeer hem (sta installeren uit je browser of bestanden-app toe).
2. Open NEXUS Companion, controleer het adres van je NEXUS-webapp (standaard `nexus-os-lime.vercel.app`) en log in met hetzelfde account. De app haalt de Supabase-instellingen op via `/nexus-config.json` van die webapp.
3. Tik op **Meldingstoegang openen** en zet NEXUS Companion aan. Is de schakelaar grijs? Android blokkeert dat voor zelf geïnstalleerde apps: open **App-info**, tik op ⋮ en kies **Beperkte instellingen toestaan**.
4. Vink bij **Naar deze apparaten** je pc aan (vergelijk de code) en kies per app wat je deelt: uit, alleen titel, of titel en inhoud. Elke app staat standaard uit en codes in inlogberichten worden gemaskeerd.
5. Voor meldingen van NEXUS naar je gsm en horloge: sta meldingen van de companion toe en zet batterijoptimalisatie uit (knop in de app), zodat OxygenOS de live verbinding niet verbreekt. Zet in de OHealth-app de meldingen van NEXUS Companion aan om ze op je horloge te krijgen.

**Vangnet**: zolang NEXUS ergens open is, krijgt de gsm versleuteld de meldingen van de komende drie dagen die naar hem gaan: herinneringen met "ook op gsm" en flows met een melding naar de gsm die op een vast tijdstip of bij een deadline starten (alleen flows zonder voorwaarden, of met alleen "tussen twee uren", want een actief profiel of netwerk kun je niet vooraf weten). De gsm zet er wekkers voor. Komt de melding van NEXUS niet binnen twee minuten na het moment, dan toont de gsm ze zelf, met "vangnet" erbij. Komt ze later toch nog van NEXUS (de pc ging weer aan), dan verschijnt ze niet nog eens: de melding en het geplande item delen een `ref`. De companion houdt hoogstens 50 items; ze blijven na een herstart van de gsm staan.

Lokaal bouwen kan met Android Studio of `./gradlew assembleDebug` in `apps/android-companion` (JDK 17 en de Android SDK nodig).

### Horloge-app (Wear OS)

`apps/android-companion/wear` is een eigen app voor een Wear OS-horloge (Wear OS 4 of nieuwer, zoals de OnePlus Watch). GitHub Actions bouwt ze samen met de companion en zet `nexus-watch.apk` bij dezelfde [release](https://github.com/nahte-28/Nexus-OS/releases). Het horloge wordt een NEXUS Connect-apparaat van zichzelf, met een eigen sleutel in de keystore van het horloge: NEXUS stuurt het hetzelfde versleutelde vangnet als een gsm met de companion, en het horloge zet er zelf wekkers voor. Zo komen deadlines, herinneringen, afspraken, de Dagstart en flows met een melding naar de gsm ook op je pols als je gsm uit staat of ver weg is, zolang het horloge wifi of verbinding via de gsm heeft om het vangnet op te halen. Anders dan op de gsm wacht het horloge niet twee minuten op NEXUS: het toont een melding op het moment zelf, en de kopie die NEXUS daarna stuurt, verschijnt niet nog eens. Op het scherm zie je wat eraan komt.

De app staat niet in de Play Store. Installeren gaat met ADB vanaf je pc:

1. Zet op het horloge de ontwikkelaarsopties aan (Instellingen › Systeem › Over › tik zeven keer op het buildnummer) en zet daarin **ADB-foutopsporing** en **Draadloze foutopsporing** aan. Horloge en pc moeten op hetzelfde wifi zitten.
2. Installeer op de pc de [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools) en download `nexus-watch.apk` van de release.
3. Gebruik niet de wifi van school: die laat toestellen niet met elkaar praten. De hotspot van je gsm (2,4 GHz) werkt wel, met Bluetooth op het horloge uit, zodat het echt via wifi verbindt. Open cmd in de map `platform-tools`. Tik bij Draadloze foutopsporing op **Koppelen met code** en typ op de pc `adb pair <ip>:<poort>` met het adres en de code van het horloge. Daarna `adb connect <ip>:<poort>` (het adres dat bovenaan Draadloze foutopsporing staat, met een andere poort dan bij het koppelen en zonder spatie na de dubbele punt) en `adb install -r nexus-watch.apk`.
4. Open NEXUS op het horloge, log in met je account en sta meldingen toe. In Apparaten op je pc staat het horloge dan met "(horloge)" achter de naam.

**Bijwerken op het horloge:** alleen de eerste keer is ADB nodig. Daarna kijkt de horloge-app bij het openen of er een nieuwere `nexus-watch.apk` in de releases staat (dezelfde release en hetzelfde buildnummer als de companion). Onder **Bijwerken** tik je op **Bijwerken**: het horloge downloadt hem en Android vraagt om te bevestigen. De eerste keer vraagt Android ook om NEXUS toe te staan apps te installeren (knop **Toestaan**). Dat gebeurt met dezelfde `Updater` als de companion (`UpdateCheck.apkFor` kiest het juiste bestand). Werkt dat niet op je horloge, dan kan het nog altijd met `adb install -r`.

**Downloadpagina:** `/download` (bv. https://nexus-os-lime.vercel.app/download) toont de nieuwste versie van de Windows-app, de gsm-app en de horloge-app, met uitleg om te installeren. Zo kun je NEXUS door anderen laten testen: stuur de link, ze maken een account in de browser en installeren wat ze willen. Het is een losse pagina (`apps/web/public/download.html`), zonder aanmelden; ze haalt de versies op bij de GitHub-releases.

**Afvinken op het horloge**: onder een deadline of gewoonte in de lijst staat **✓ Afvinken**. Het horloge stuurt dat versleuteld naar elke NEXUS op een pc of in een browser (een `action`-bericht, `ActionPayload` in `packages/core/src/connect.ts`); de eerste die openstaat, zet de deadline op klaar of vinkt de gewoonte voor die dag af, en dat synct dan naar je andere apparaten. Twee keer afvinken verandert niets. Staat NEXUS nergens open, dan gebeurt het zodra je het opent (berichten blijven een dag op de server).

**Vandaag op het horloge**: bovenaan de app staat **Vandaag**, met je lessen en afspraken van vandaag, de gewoontes die vandaag op het programma staan en hoe je doelen uit Doelen ervoor staan. Een gewoonte vink je af met een tik; ze telt meteen als gedaan op het horloge en gaat als `action`-bericht naar NEXUS, net als **✓ Afvinken**. De tegel toont "2 van 3 gewoontes gedaan". NEXUS stuurt dit mee in het `plan`-bericht (`PlanPayload.today`, gemaakt door `buildPlanToday` in `packages/core/src/watchToday.ts`, hoogstens 12 afspraken, 12 gewoontes en 6 doelen), alleen naar de companion en het horloge, niet als webmelding. Het horloge bewaart het in `WatchToday` en verbergt het op een andere dag. Geen SQL; wel een nieuwe `nexus-watch.apk` (via **Bijwerken**).

**Focus op het horloge**: in de app op het horloge start je onder **Focus** een focus-timer: 25 minuten focus en 5 minuten pauze, steeds opnieuw tot je op Stoppen tikt. Het horloge trilt en toont een melding bij elke wissel, ook met het scherm uit (een exacte wekker). Elke volle focusronde gaat versleuteld naar NEXUS (`action: 'focus'`) en telt mee in het focuslogboek van Studie en Inzichten op elk apparaat waar NEXUS openstaat.

**Tegel en complicatie**: veeg vanaf je wijzerplaat naar links en voeg de tegel **NEXUS** toe (houd een tegel ingedrukt › +). Je ziet dan de volgende drie meldingen met hun tijd, en met een tik open je de app. Op wijzerplaten die complicaties van andere apps toelaten, kies je bij een complicatie **NEXUS: wat eraan komt**: kort toont de tijd van de volgende melding, lang ook de titel. Niet elke wijzerplaat van OnePlus laat dat toe. Beide werken zichzelf bij als er een nieuw vangnet binnenkomt, en minstens elk kwartier.

Een nieuwe versie installeer je op dezelfde manier over de vorige heen; de app werkt zichzelf niet bij. Krijg je meldingen nu dubbel op je horloge (via Chrome of de companion op de gsm én via de horloge-app), zet dan in de OHealth-app de meldingen van Chrome of NEXUS Companion uit. Op de achtergrond haalt het horloge elk halfuur op wat NEXUS stuurde; met de app open is het live verbonden.

### Web-push (gsm zonder companion)

Kan de companion niet op je gsm (bijvoorbeeld door ouderlijk toezicht), open NEXUS dan in Chrome op de gsm, meld je aan en kies in Apparaten "Meldingen aanzetten". De pc versleutelt het vangnet dan per melding voor die browser en zet het in `push_schedule`; elke minuut stuurt Supabase (pg_cron + pg_net) wat aan de beurt is naar `/api/push`, dat de gsm via Chrome wekt. De service worker (`apps/web/public/push-sw.js`) ontsleutelt de melding met de sleutel van het toestel en toont ze, ook als NEXUS dicht is; Chrome geeft ze door aan het horloge. De server ziet alleen versleutelde inhoud en de `ref`. Meldingen komen tot een minuut na het tijdstip. Eenmalig instellen: Developer › Web-push maakt de sleutels voor Vercel (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SECRET`) en de SQL-regel voor `nexus_private.push_config`, na de migratie `supabase/migrations/20261021100000_push.sql`.

**Berichten op je gsm en horloge** (migratie `20261116090000_message_push.sql`): een nieuw privébericht of teamchatbericht wekt de toestellen met web-push van wie het krijgt, ook als NEXUS daar dicht is. Triggers op `dm_messages` en `team_messages` zetten meteen een rij in `push_schedule` en roepen de dispatcher aan. Een privébericht neemt de envelop mee die de verzender al voor die gsm verzegelde, dus de tekst blijft end-to-end versleuteld; alleen de naam van de vriend staat ernaast in `extra`. Een teamchatbericht staat onversleuteld in de databank en gaat dus als tekst mee (team, afzender, bericht). De melding heeft twee snelle antwoorden (`QUICK_REPLIES`: Oké 👍, Ik reageer straks.) met een eenmalige token die een dag geldt (alleen de SHA-256 staat in `nexus_private.message_replies`). De service worker vraagt via `/api/push-reply` de Connect-sleutels van beide kanten op (`message_reply_keys`), verzegelt het antwoord zelf en stuurt het (`message_reply`). Per persoon zet je privéberichten en teamchat aan of uit in Apparaten (tabel `message_push`; zonder rij staan beide aan). Eigen toestellen kunnen nog steeds alleen versleutelde meldingen plannen.

## Windows-app

`apps/desktop` verpakt dezelfde interface als de webapp in een Windows-app met [Tauri](https://tauri.app). GitHub Actions bouwt bij elke wijziging op `main` een installer en zet `nexus-os-setup.exe` bij de [releases](https://github.com/nahte-28/Nexus-OS/releases).

- Sluit je het venster, dan blijft NEXUS in het systeemvak draaien en krijg je Windows-meldingen van je gsm. Afsluiten doe je via het icoon in het systeemvak.
- In Instellingen kun je NEXUS laten starten met Windows; het start dan stil in het systeemvak.
- **Ctrl+Shift+Spatie** werkt in elk programma: NEXUS komt naar voren met Snelle notitie open (`src-tauri/src/shortcut.rs`). Gebruikt een ander programma die toets al, dan werkt ze alleen binnen NEXUS.
- **`nexus://`-links** openen NEXUS vanuit een browser, een snelkoppeling of een ander programma; de installer registreert het schema. `nexus://app/<app>` of `nexus://app/<app>/<id>` opent een app (en een item), `nexus://snel?text=…` vult Snelle notitie in (`?spraak=1` voor Spraaknotitie), `nexus://join/<code>` en `nexus://vriend/<code>` vullen een uitnodiging of vriendcode in. Een link doet nooit meer dan een klik in NEXUS zonder te vragen: bewaren en bevestigen doe je zelf. Draait NEXUS al, dan geeft een tweede start de link door. Code: `src-tauri/src/deeplink.rs`, `packages/core/src/nexusLink.ts`.
- Inloggen gaat met e-mail en wachtwoord. "Wachtwoord vergeten?" stuurt een link die in de browser opent; daar kies je een nieuw wachtwoord.
- De installer is nog niet digitaal ondertekend bij Microsoft. Windows SmartScreen waarschuwt daarom; kies "Meer informatie" en "Toch uitvoeren".
- **Ondertekende updates**: de pipeline ondertekent elke installer (`nexus-os-setup.exe`, `.deb`, `.AppImage`) met een eigen ed25519-sleutel en zet `<bestand>.sig` ernaast. Een app die met de publieke sleutel gebouwd is, installeert alleen updates met een geldige handtekening (`apps/desktop/src-tauri/src/signature.rs`). Eenmalig instellen:
  1. Op je eigen pc, in de map van de repository: `node apps/desktop/scripts/make-update-key.mjs`. Dat maakt `nexus-update-key.txt` (geheim, staat in `.gitignore`) en toont de publieke sleutel.
  2. GitHub › Settings › Secrets and variables › Actions › **Secrets**: `NEXUS_UPDATE_SIGNING_KEY` = de inhoud van `nexus-update-key.txt`.
  3. Zelfde pagina › **Variables**: `NEXUS_UPDATE_PUBLIC_KEY` = de getoonde publieke sleutel.
  4. Bewaar `nexus-update-key.txt` veilig (wachtwoordbeheerder) of verwijder het. Wie het heeft, kan updates maken die elke NEXUS-app installeert.

  Zonder die twee waarden werkt alles zoals vroeger (niet ondertekend). De eerste release met de sleutel is nog een gewone update; vanaf de app die daarna draait, wordt elke update gecontroleerd.

Lokaal bouwen: installeer Rust en de [Tauri-vereisten](https://tauri.app/start/prerequisites/), zet de Supabase-waarden in `apps/web/.env.local` en voer `npm run dev -w @nexus/desktop` (ontwikkelen) of `npm run build -w @nexus/desktop` (installer) uit.

## NEXUS AI

De app **NEXUS AI** praat met Claude via de serverfunctie `api/ai.ts` op Vercel. De app stuurt je login mee. Er zijn twee manieren om te betalen:

- **Eigen sleutel** (NEXUS AI › Eigen sleutel): elke gebruiker zet zijn eigen Anthropic-sleutel. Die blijft versleuteld op het apparaat (een AES-GCM-sleutel die de browser niet afgeeft, in IndexedDB) en gaat met elke vraag mee in de kop `x-nexus-ai-key`; de server gebruikt hem voor die ene vraag en bewaart of logt hem niet. Elk aangemeld account mag zo NEXUS AI gebruiken.
- **Gedeelde sleutel**: zonder eigen sleutel gebruikt de server `ANTHROPIC_API_KEY`, alleen voor de accounts in `NEXUS_AI_ALLOWED_EMAILS`.

Claude kan acties voorstellen: notities zoeken of maken, herinneringen plannen of verwijderen, een melding naar je gsm sturen en het thema wisselen. Elke actie verschijnt als kaart en loopt pas als je op **Toestaan** tikt (of als je die actie eerder "altijd" toestond; dat kun je in de Ontwikkelaar-app weer vergeten). De acties zelf draaien in NEXUS op je apparaat, niet op de server.

De gedeelde sleutel instellen (optioneel), in Vercel bij Settings > Environment Variables:

- `ANTHROPIC_API_KEY`: een API-sleutel van [console.anthropic.com](https://console.anthropic.com). Zet daar ook een maandlimiet, want de aanvragen kosten geld.
- `NEXUS_AI_ALLOWED_EMAILS`: je eigen e-mailadres (meerdere gescheiden door komma's).
- Optioneel `NEXUS_AI_MODEL` (standaard `claude-opus-5-5`).
- Optioneel `NEXUS_NEMOTRON_MODEL` (standaard `nvidia/nemotron-3-ultra-550b-a55b`). Nemotron draait alleen op de eigen NVIDIA-sleutel van wie het kiest (NEXUS AI › Eigen sleutel); er is geen gedeelde NVIDIA-sleutel. Vercel kapt een functie na 60 s af, dus de server stopt een trage Nemotron-vraag na 55 s met een melding.

Daarna opnieuw deployen. De Windows-app gebruikt dezelfde functie op `nexus-os-lime.vercel.app`. Lokaal draait `/api/ai` alleen met `vercel dev`.

### Spraak in NEXUS AI

Microfoon naast Versturen, en "Antwoorden voorlezen" in NEXUS AI › Wat NEXUS AI mag zien › Spraak.

- **Whisper op deze pc** (standaard, Windows- en Linux-app): `apps/desktop/src-tauri/src/speech.rs` gebruikt whisper.cpp via `whisper-rs`. Het model `ggml-base.bin` (142 MB, meertalig) wordt één keer gedownload van de modelpagina van whisper.cpp en gecontroleerd met de SHA-1 uit `models/README.md` van whisper.cpp; het staat in de lokale appmap. De opname (16 kHz mono, hoogstens 60 s) gaat alleen naar de app zelf.
- **Spraak van de browser**: `SpeechRecognition` (Chrome stuurt de audio naar Google). Staat uit bij "Alleen lokaal".
- **Voorlezen**: standaard `speechSynthesis` met de stemmen van de computer. Bij Spraak › Stem kan de gebruiker ook een van de vier NEXUS-stemmen kiezen (`NEXUS_VOICES` in `packages/core/src/voices.ts`, via ElevenLabs, model `eleven_flash_v2_5`). Dat werkt met de **eigen ElevenLabs-sleutel van de gebruiker**: hij blijft versleuteld op het toestel (zoals de eigen AI-sleutel), gaat alleen mee met één voorleesverzoek naar `/api/ai?voice=1` (`api/_voice.ts`, in dezelfde functie als NEXUS AI: het Hobby-plan van Vercel laat hoogstens 12 functies toe) en wordt niet bewaard of gelogd; afmelden verwijdert hem. De server vraagt alleen die vier stemmen op bij één vast ElevenLabs-adres, voor elk ingelogd account. Er is geen Vercel-variabele nodig. Zonder sleutel, bij een fout of in "Alleen lokaal" leest de computer voor. Vier stemmen (Walter, Hans, de Vlaamse vrouwenstem, Roos) komen uit de ElevenLabs-bibliotheek: via de API vraagt dat een betaald ElevenLabs-abonnement. Vier standaardstemmen van ElevenLabs (Sarah, Matilda, George, Will; `free: true` in `NEXUS_VOICES`) werken ook op het gratis plan, maar zijn Engelstalige stemmen die Nederlands met accent lezen. Hoe goed dat klinkt is niet gecontroleerd.
- Windows-spraak (Windows.Media.SpeechRecognition) werkt niet: die vraagt een MSIX-pakket en dicteren gaat via de cloud van Microsoft.

### Pc bedienen met NEXUS AI

Module **Je pc** in NEXUS AI › Wat NEXUS AI mag zien (standaard uit). Alleen in de Windows- en Linux-app; in de browser worden de acties niet aangeboden. Elke actie vraagt toestemming, zoals de andere acties van NEXUS AI.

- `pc_open_app` / `pc_find_apps`: programma's uit het Startmenu (`.lnk` in ProgramData en AppData) of, op Linux, de Linux-apps uit `session.rs`. Alleen een snelkoppeling die de app zelf vond, start (via `explorer.exe`).
- `pc_search_files` / `pc_open_file`: zoekt op naam in de gebruikersmap (hoogstens 4 s, 30 resultaten, zonder verborgen mappen, `AppData` of `node_modules`, zonder links te volgen). Openen kan alleen binnen de gebruikersmap en nooit voor bestanden die code starten (`.exe`, `.bat`, `.ps1`, `.lnk`, …): `packages/core/src/pc.ts` en `apps/desktop/src-tauri/src/pc.rs` controleren dat allebei.
- `pc_volume`: Windows via Core Audio (crate `windows`), Linux via `wpctl`.
- `pc_list_windows` / `pc_window`: alleen Windows. Naar voren halen, minimaliseren, maximaliseren, terugzetten of sluiten (`WM_CLOSE`, zoals het kruisje).

### NEXUS AI met Ollama (alleen lokaal)

In NEXUS AI › Wat NEXUS AI mag zien › **Waar NEXUS AI denkt** kies je **Alleen lokaal (Ollama)**. Dan gaan je vragen, en wat NEXUS AI mag zien, niet meer naar `/api/ai` en Claude, maar naar [Ollama](https://ollama.com) op je eigen computer. Daarvoor heb je geen account of sleutel nodig. Het idee komt van [JARVIS](https://github.com/ankitjha67/JARVIS); de code is eigen.

- Zelfde prompt en acties als de server: `packages/core/src/aiTools.ts`, gebruikt door `api/ai.ts` (via `api/_core.js`) en door de app. Elke actie vraagt nog steeds je toestemming.
- Vertaling naar Ollamas `/api/chat` en terug: `packages/core/src/ollama.ts`. Ollama geeft tool calls geen id, dus NEXUS nummert ze.
- Alleen een Ollama op deze computer (`127.0.0.1`, `localhost`, `::1`): `localOllamaUrl`. De keuze geldt per apparaat (`nexus.ai.local`).

Eenmalig op je pc:
1. Installeer Ollama en haal een model op dat tools kan gebruiken: `ollama pull qwen3` (of `llama3.1`).
2. Ollama aanvaardt standaard alleen `localhost`, `127.0.0.1` en `tauri://`. Zet daarom de omgevingsvariabele **`OLLAMA_ORIGINS`** op `https://nexus-os-lime.vercel.app,http://tauri.localhost` (de website en de Windows-app), via Systeem › Geavanceerde systeeminstellingen › Omgevingsvariabelen, en start Ollama opnieuw. Gebruik geen `*`: dan mag elke website je Ollama gebruiken.
3. In NEXUS: zet **Alleen lokaal** aan, kies **Verbinding testen** en daarna je model.

De Windows-app laat `http://127.0.0.1:11434` en `http://localhost:11434` toe in zijn CSP (`tauri.conf.json`); een andere poort werkt daar niet.

## NEXUS voor Claude (MCP-server)

`/api/mcp` is een MCP-server: Claude of een andere assistent met MCP kan er met jouw toestemming in NEXUS werken. Hij kan je agenda bekijken (lessen uit je schoolkalender of lesrooster, deadlines, afspraken en Google Agenda), je notities zoeken en lezen, en notities, deadlines en afspraken toevoegen. Toevoegen gebruikt dezelfde controles als de formulieren en NEXUS AI (`parseDeadline`, `parseAppointment`), en de assistent vraagt per actie je akkoord. Herinneringen staan alleen op het toestel en zijn er dus niet. Logica: `packages/core/src/mcp.ts`; de functie zelf: `api/mcp.ts`.

Inloggen gaat met OAuth 2.1 via Supabase Auth. Je logt in met je NEXUS-account en kiest op het scherm `/oauth/consent` of je de assistent toegang geeft. Elke lees- en schrijfactie gaat naar Supabase met die login, dus de RLS laat alleen je eigen gegevens door; een servicesleutel is er niet voor nodig. `/.well-known/oauth-protected-resource` (ook `api/mcp.ts`, via een rewrite: het Hobby-plan van Vercel laat hoogstens 12 functies toe) vertelt de assistent waar hij inlogt. Gekoppelde assistenten zie je in NEXUS AI › Wat NEXUS AI mag zien › Gekoppelde assistenten; daar trek je de toegang weer in.

Eenmalig instellen in Supabase (Authentication › OAuth Server):
1. Zet **OAuth 2.1 Server** aan.
2. Vul bij **Authorization Path** `/oauth/consent` in. Controleer dat **Site URL** (Authentication › URL Configuration) `https://nexus-os-lime.vercel.app` is.
3. Zet **Allow Dynamic OAuth Apps** (dynamische registratie) aan, zodat Claude zichzelf kan aanmelden.

Daarna in Claude: Instellingen › Connectors › Aangepaste connector toevoegen › URL `https://nexus-os-lime.vercel.app/api/mcp`. De functies in `api/` laden core als bundel (`api/_core.js`, gemaakt door `scripts/bundle-api-core.mjs` bij `npm run build`; niet in git).

### JARVIS koppelen

[JARVIS](https://github.com/ankitjha67/JARVIS) (MIT) is een persoonlijke assistent die lokaal op Windows draait en MCP-servers kan gebruiken. Zo koppel je hem aan NEXUS; in NEXUS zelf is daar geen code voor nodig.

1. Start JARVIS (`uv run jarvis`) en open **Settings › Capabilities › Connected tool servers (MCP)**.
2. Naam `nexus`, URL `https://nexus-os-lime.vercel.app/api/mcp`, het vak met sleutels leeg laten, en toevoegen.
3. JARVIS opent je browser op de inlog van NEXUS (`/oauth/consent`). Log in met je NEXUS-account en kies **Toestaan**. JARVIS bewaart de login versleuteld op je pc.

Wat JARVIS dan mag:
- **Lezen** (`list_agenda`, `list_deadlines`, `search_notes`, `read_note`): die tools zijn `readOnlyHint: true` en lopen in JARVIS zonder vraag (tier T0).
- **Toevoegen** (`create_note`, `create_deadline`, `create_appointment`): JARVIS vraagt telkens je akkoord (tier T2). Nadat JARVIS je notities of agenda heeft gelezen, vraagt hij voor elke volgende actie in die run akkoord, omdat die inhoud niet te vertrouwen is.
- Toegang intrekken doe je in NEXUS AI › Wat NEXUS AI mag zien › Gekoppelde assistenten, of in JARVIS met de prullenbak bij de server.

Technisch past dit: JARVIS registreert zichzelf via dynamische registratie van Supabase, gebruikt PKCE (S256) zonder clientgeheim, en vangt de login op `http://127.0.0.1:47821/oauth/mcp/callback`. Hij stuurt geen `Origin`, dus de controle in `api/mcp.ts` laat hem door. Niet getest: of Supabase dat loopback-adres als terugkeer-URL aanvaardt. Krijg je in de browser een fout over de redirect, meld het dan.

## Herinneringen en ontwikkelaarstools

**Herinneringen** zijn de eerste automatisering: een melding op een tijdstip, eenmalig, elke dag of elke week, alleen op dit apparaat of ook op je gsm en horloge (versleuteld via NEXUS Connect). Ze staan lokaal in IndexedDB en werken dus offline; ze gaan af zolang NEXUS open is op dat apparaat, en wat gemist werd gaat af bij de volgende start. De Windows-app in het systeemvak is daarom de beste plek. Ook NEXUS AI kan herinneringen plannen.

Zet in Instellingen de **ontwikkelaarsmodus** aan voor de app **Ontwikkelaar**: systeeminfo (versie, sync, Connect, apparaat), een logboek van wat NEXUS deed (zonder inhoud) en het AI-verbruik in tokens.

## NEXUS Profiles

Profielen (School, Persoonlijk, Gaming, Developer) bepalen het thema en de accentkleur, welke apps in de zijbalk staan en in welke volgorde, welke blokken op het dashboard staan en of gsm-meldingen een pop-up geven. Alles staat in de app **Profielen**:

- **Overzicht**: wisselen met de hand, voor een uur, tot het einde van de dag, tot het schema wisselt of tot je zelf terugschakelt.
- **Apps & widgets**: per profiel welke apps in de zijbalk staan en in welke volgorde, uit alle apps die in Instellingen › Apps aan/uit aanstaan. Modules (apps met een eigen schakelaar) staan in elk profiel tot je ze daar uitvinkt: dat bewaart `Profile.hidden`, zodat een module die je later aanzet in de andere profielen meteen verschijnt (`profileAppsWithModules`, `chooseProfileApps` in `packages/core/src/profiles.ts`).
- **Lesrooster**: lessen met de hand, of automatisch via de link van "Koppel agenda" op het AP-intranet (dezelfde die KlasHub gebruikt). Ook de KlasHub-link staat hier.
- **Google Agenda**: plak het "Geheime adres in iCal-indeling" (Google Agenda op een computer, Instellingen, je agenda, "Agenda integreren"). De afspraken verschijnen in de Agenda en de Dagstart, en de Studieplanner plant eromheen. NEXUS leest alleen, haalt de agenda elke paar uur opnieuw op en herhaalt terugkerende afspraken zelf; hele dagen tellen niet mee. Het adres gaat mee met je profielen, dus geen SQL nodig.
- **Andere agenda's**: onder de Google Agenda koppel je tot 10 andere agenda's met hun iCal-link (https:// of webcal://), bv. Outlook ("Agenda publiceren", ICS-link), iCloud (openbare agenda) of je sportclub. Elke agenda krijgt een naam; die staat bij een afspraak zonder plaats. Ze werken zoals Google Agenda en gaan mee met je profielen (geen SQL).
- **Automatisch**: School Mode op een tijdschema (standaard ma–vr 08:30–18:00). Na het schema gaat NEXUS terug naar het profiel dat je ervoor koos, anders naar het standaardprofiel. Open vensters blijven altijd open.
- **Volgens je lesrooster (Profiles 2.0)**: in **Automatisch** zet je een profiel aan wanneer een les begint, uit je schoolkalender of Lesrooster (een les die in beide staat, telt één keer). Je kiest hoeveel minuten vooraf (0 tot 30) en tot hoe lang een pauze tussen twee lessen overbrugd wordt (tot 2 uur). Het uurschema gaat voor, en een keuze met de hand of door een flow ook, tot het schema of de les wisselt. Flows op de server volgen dit ook (zie Flow Studio, met de SQL `20261102120000_flows_server_agenda.sql`); onder de instelling zie je wat de server nu ziet (`profiles_server_view`). Logica: `agendaPhase` en `lessonBlocks` in `packages/core/src/profiles.ts`; het veld `agenda` synct mee met Profielen.
- **Waarom actief (Profiles 2.0)**: Overzicht en het dashboard zeggen in één zin waarom een profiel actief is, ook welke les ("Les Wiskunde, 08:30–10:00") of wie het koos ("Gekozen door flow Ochtend", "Gekozen door Space Studeren"). Het tabblad **Geschiedenis** toont de laatste 100 wissels op dit toestel met de reden (`explainActive`, `ProfileChange`; localStorage `nexus.profiles.history`).
- **Meldingen**: een stil profiel toont gsm-meldingen alleen in Meldingen; apps die je toevoegt bij "Altijd doorlaten" geven toch een pop-up. Herinneringen gaan altijd af.
- **Apparaten**: met een account gaan profielen mee naar je andere toestellen, of je houdt ze per toestel apart.

Instellen (eenmalig):

- Voer `supabase/migrations/20261020100000_settings.sql` uit in de SQL Editor van Supabase, voor het synchroniseren tussen toestellen.
- Voer ook `supabase/migrations/20261020140000_flows.sql` uit, voor Flow Studio op al je apparaten.
- Optioneel in Vercel: `NEXUS_CALENDAR_HOSTS` (standaard `apih.ap.be`), de adressen waarvan `api/calendar.ts` een agendalink mag ophalen. Het iCal-adres van Google Agenda (`calendar.google.com/calendar/ical/...`) mag altijd. Elke andere openbare https-agenda mag ook, maar nooit een IP-adres, een lokale naam of een naam die naar een privénetwerk wijst, en zonder doorverwijzingen.

Beperkingen: NEXUS kan alleen zijn eigen meldingen stil zetten, niet die van andere apps op je gsm of horloge, en een webapp ziet niet welke andere apps er draaien. Wisselen op basis van een app of agenda-afspraak zit er daarom nog niet in. KlasHub opent in je browser (ook vanuit de Windows-app), omdat de site niet ingesloten mag worden.

## Flow Studio (beta)

Automatiseringen als **Wanneer → Alleen als → Doe dit**, in de app **Flow Studio** (aan of uit onder Instellingen › Beta):

- **Wanneer**: op een vast tijdstip (dagen en uur), een deadline komt eraan (je herinneringen), een gekoppeld apparaat is offline, er is een update van de Windows-app, in Financiën een budget raakt op (vanaf een percentage, één keer per budget per maand), een abonnement wordt binnenkort betaald, of je voegt zelf een uitgave vanaf een bedrag toe (imports uit je bank tellen niet), of met de hand.
- **Alleen als**: een profiel is actief, tussen twee uren, dit apparaat is online. Alle voorwaarden moeten kloppen.
- **Doe dit** (hoogstens 5): wachten, een profiel activeren (via Profiles), een melding sturen (hier of via NEXUS Connect ook op gsm en horloge), voorstellen om een app te openen, voorstellen om de update te installeren. Flows openen nooit zelf apps en installeren nooit zelf iets: een voorstel staat op het dashboard tot je kiest.
- Tabs: **Mijn flows** (aan/uit, uitvoeren, dupliceren, verwijderen met bevestiging), **Sjablonen** (School Start, Deadline eraan, Update-moment, Apparaat offline, Studiesessie, Budget bijna op, Grote uitgave), **Bouwer** (stappen met proefrun, ongedaan maken en opnieuw), **Runs** (wat elke run deed en waarom iets mislukte) en **Instellingen** (synchroniseren, alles pauzeren, stille uren).
- **Bouwer** met twee weergaven, per apparaat onthouden (`nexus.flows.view`): **Lijst** of **Canvas** (`apps/web/src/flows/FlowCanvas.tsx`, logica in `flows/canvas.ts`). Op het canvas sleep je blokken uit de palet naar Wanneer, Alleen als of Doe dit, sleep je ze van plaats of naar de prullenbak, en bewerk je het gekozen blok eronder. Een flow blijft één lijn (geen vertakkingen), dus wat je op het canvas maakt, loopt precies zoals in de lijst. Zonder slepen werkt het ook: klik een blok in de palet om het toe te voegen, en gebruik Naar boven, Naar beneden en Weghalen.

**Flow Studio 2.0:**
- **Wachten** is een actie (1 minuut tot 12 uur) tussen andere acties, bv. profiel School, 10 minuten wachten, dan een melding. Een wachtende run staat in Runs › Wacht met het uur waarop hij verdergaat en een knop **Stoppen**. Hij gaat verder op het apparaat waar hij begon, ook na herladen, zodra NEXUS daar openstaat; is de flow intussen verwijderd, uitgezet of alles gepauzeerd, dan eindigt hij. Het vangnet van je gsm schuift een melding na een wachttijd mee op. De server (zie hieronder) slaat een wachttijd over: een flow met Wachten en Profiel activeren kiest het profiel daar meteen.
- **Betrouwbaarheid** in de Bouwer: een mislukte actie tot 3 keer opnieuw proberen (na 1, 2 en 4 seconden) en een time-out per actie (10 tot 120 seconden, standaard 30). De run toont "gelukt bij poging 2" of "(na 3 pogingen)".
- **Versies**: bij elke bewaarde wijziging (niet bij alleen aan of uit) houdt dit apparaat de vorige versie bij, de laatste 10 per flow. In de Bouwer staan ze onder **Versies**, met **Terugzetten**; dat bewaart eerst wat er nu staat.
- **Opnieuw proberen** bij een mislukte run voert de flow opnieuw uit met dezelfde gebeurtenis, dus met dezelfde titel en tijd in de melding.

Hoe het loopt: zolang NEXUS open is op het apparaat (de Windows-app in het systeemvak is het betrouwbaarst), elke 30 seconden en meteen na slaap of terugkeren naar het venster. Elke gebeurtenis loopt hoogstens één keer per flow, ook na herladen; een gemist tijdstip wordt tot een halfuur later nog ingehaald. Hoogstens 6 runs per flow per uur. Tijden volgen de tijdzone van het apparaat, ook rond de overgang naar zomer- en wintertijd.

Sync: met een account staan flows, pauzeren, stille uren en de runs op al je apparaten (tabellen `automation_flows` en `automation_runs` en de sleutel `flows` in `user_settings`, met RLS; voer daarvoor eenmalig `supabase/migrations/20261020140000_flows.sql` uit in de SQL-editor van Supabase). Per flow wint de nieuwste wijziging, ook een verwijdering. Elke gebeurtenis loopt op één apparaat: wie ze eerst in `automation_runs` zet, voert ze uit, de andere apparaten slaan ze over. Zonder verbinding voert het apparaat ze zelf uit, zodat een herinnering nooit op het netwerk wacht. Je account bewaart van een run alleen welke flow, het soort gebeurtenis en actie, het apparaat en de uitkomst, nooit de titel van een deadline of de tekst van een melding. Uitzetten per apparaat kan in Flow Studio › Instellingen.

Op de server (migratie `20261030090000_flows_server.sql`, eenmalig in de SQL-editor; gebruikt pg_cron, dat de SQL voor web-push al aanzette): een flow **op een vast tijdstip** met **Profiel activeren** loopt ook als NEXUS overal dicht is. Elke minuut kijkt de database (`nexus_private.run_flows`) welke zulke flows al minstens 3 minuten aan de beurt waren (en hoogstens 30) zonder dat een apparaat ze uitvoerde. Ze claimt de gebeurtenis in `automation_runs` (apparaat "NEXUS-server") en kiest het profiel in `user_settings` met een hogere revisie, zodat elk apparaat het bij de volgende sync overneemt. Als voorwaarde kent de server "Tussen twee uren" en, met de SQL `20261102120000_flows_server_agenda.sql`, ook "Profiel is actief" (beoordeeld op het uur van de flow); een flow met een andere voorwaarde loopt er niet. Met die SQL volgt de server ook je lesrooster (Profielen › Automatisch › Volgens je lesrooster): dezelfde lessen uit je schoolkalender en Lesrooster, minuten vooraf en pauzes als op je apparaten (`nexus_private.lesson_blocks`, `agenda_open` en `active_profile`, gelijk aan `lessonBlocks`, `agendaPhase` en `activeProfile`). Een profiel dat een flow tijdens een les kiest, blijft dan tot de les gedaan is, ook als NEXUS pas later opengaat, en Profielen toont "Gekozen door flow ...". Andere acties staan in de run als overgeslagen: meldingen naar de gsm komen via het vangnet, de rest wacht tot NEXUS open is. Een flow zonder tijdzone telt als Europe/Brussels. Pauzeren in Flow Studio stopt ook de server. Flow Studio › Instellingen toont of het aanstaat (`flows_server_status`).

Beperkingen: een gesloten browser of PWA voert verder niets uit. "Op het apparaat dat de flow uitvoert" is het eerste apparaat dat het moment ziet, meestal de pc als die aanstaat.

## NEXUS Life

De app **Agenda** zet je lessen, deadlines, afspraken en projecten samen. **Overzicht** toont wat te laat is en daarna de komende zeven dagen: de lessen uit je lesrooster (of uit de agendalink van school, die dan voorgaat), je deadlines met een vinkje om ze af te werken, je afspraken en je herinneringen. In **Afspraken** plan je een afspraak met begin, einde, plaats en een of meer meldingen vooraf. Een afspraak kan **herhalen** (elke dag, week, maand of jaar, om de zoveel, bij een week op gekozen dagen, eventueel tot een datum): de reeks staat in één item (`repeat` in `life_items.data`, dus geen SQL), elke keer krijgt eigen meldingen (ref `appointment:<id>@<begin van die keer>-<minuten>`) en tijden volgen de klok van het apparaat, ook rond zomer- en wintertijd. Met **Deze keer overslaan** (in Overzicht) of **Volgende overslaan** valt één datum weg; bewerken of verwijderen geldt voor de hele reeks. Overlapt iets met een les, afspraak of Google-afspraak, dan zegt Overzicht dat, en het formulier waarschuwt al bij het plannen (de komende 8 weken); opslaan kan toch. Logica: `packages/core/src/recurrence.ts`. In **Deadlines** maak je een deadline met tijdstip, project, notities en wanneer je een melding wilt (1 week, 2 dagen, 1 dag, 3 uur of 1 uur ervoor, of op het moment zelf), alleen op dit apparaat of ook op gsm en horloge. **Projecten** groepeert deadlines, bv. per vak, met een kleur en de voortgang; een project verwijderen laat de deadlines staan.

**Project Hub** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) maakt van die Agenda-projecten echte projecten, zonder ze te verdubbelen: een project in Project Hub is hetzelfde project als in de Agenda. **Overzicht** heeft een status (idee, bezig, gepauzeerd, opgeleverd), een beschrijving, de voortgang van de taken, de volgende taken en de mijlpalen met hun datum. **Bord** is een kanbanbord met Te doen, Bezig, Nakijken en Klaar: slepen of met de pijltjes, en per taak een prioriteit, een datum, een mijlpaal en de taken waarop ze wacht (NEXUS weigert een kring). **In Agenda zetten** maakt van een taak met een datum een deadline in dat project. **Tijdlijn** zet mijlpalen, taken met een datum en de deadlines van het project op volgorde, **Activiteit** toont de laatste 300 wijzigingen. Taken, mijlpalen en activiteit staan in één document per account (sleutel `projecthub` in `user_settings`, elk item wint apart op zijn nieuwste wijziging) en gaan mee in de back-up, met de SQL van Snel vastleggen (`supabase/migrations/20261030120000_modules.sql`). Projecten met het hele team maak je in Teams. Logica: `packages/core/src/projectHub.ts`.

Deadlines werken offline (IndexedDB) en syncen met een account zoals notities, in de tabel `life_items` met RLS. Voer daarvoor eenmalig `supabase/migrations/20261027090000_life.sql` en `20261027120000_life_appointments.sql` uit in de SQL Editor van Supabase. De meldingen gaan via hetzelfde vangnet als herinneringen: elk apparaat met NEXUS open stuurt ze, en de gsm krijgt ze vooraf (companion of web-push), zodat ze ook komen als de pc uit staat. Dezelfde `ref` zorgt dat je ze maar één keer ziet. Flow Studio en het Dashboard zien je deadlines ook.

## Doelen

De app **Doelen** (module `goals`, standaard aan) houdt doelen voor je semester bij zonder dat je iets afvinkt: een gemiddelde of het cijfer van één vak (uit Cijfers, met hoeveel je nog nodig hebt op de rest), studiepunten, focusuren per week (het focuslog van Studie op dit toestel, ook samen studeren en het horloge) en hoe vaak je een gewoonte deed (uit Gewoontes). Een doel loopt standaard tot het einde van het semester (31 januari of 30 juni). De logica staat in `packages/core/src/goals.ts` (`goalProgress`, `goalsSummary`); de doelen syncen als `user_settings`-sleutel `goals` (migratie `20261116120000_goals.sql`) en gaan mee in de back-up.

## Studieplanner

De app **Studie** heeft een **focustimer** (pomodoro: standaard 25 minuten focus, 5 minuten pauze, na 4 rondes 15 minuten). De timer loopt door als je het venster sluit, toont hoeveel je vandaag en deze week gefocust hebt, en stuurt aan het einde van elke ronde een melding, als je wilt ook op gsm en horloge. **Planning** verdeelt de tijd die je nog nodig hebt voor je open deadlines over je vrije uren (standaard weekdagen 17–21 u en het weekend 10–17 u), buiten je lessen en afspraken en altijd voor de deadline. Met "In Agenda zetten" komen de blokken als afspraken in de Agenda; opnieuw plannen vervangt de vorige blokken. De timer, schattingen en uren blijven op het apparaat.

**Examenblok** (tab **Blok** in Studie): een blokschema van de eerste blokdag (standaard morgen) tot je laatste examen. Elke vrije dag wordt van–tot (standaard 9–18 u) verdeeld in blokken van 45/60/90/120 minuten met een pauze, rond de middagpauze (12:30–13:30) en wat al in je agenda staat; lessen tellen mee tenzij je dat uitzet. Examendagen en rustdagen blijven vrij. Met herhaling aan is de laatste vrije dag voor een examen helemaal voor dat vak (niet als er nog een ander examen tussen ligt); de andere blokken gaan naar het examen dat eerst komt en nog tijd nodig heeft (de uren uit de Examenplanner min je focustijd voor dat vak). Wat niet past, staat in het rood. "In Agenda zetten" zet de blokken als afspraken "Blok: vak" of "Herhaling: vak" (notitie "Gepland door het Examenblok.") en vervangt een vorig schema. De instellingen syncen mee met je examens (`ExamsState.block`, last-write-wins); logica in `packages/core/src/examBlock.ts` (`planExamBlock`). Geen SQL.

**Samen studeren** (tab **Samen** in Studie): start een focussessie (titel, focus 25/45/50/90 minuten, pauze 5/10/15) of doe mee met een open sessie van een vriend of iemand uit je teams. De timer rekent iedereen uit dezelfde starttijd, dus hij loopt overal gelijk; de lijst ververst elke 15 seconden. Wie de sessie startte, stopt ze voor iedereen; een sessie sluit vanzelf na 12 uur. Elk afgemaakt focusblok komt één keer in je focuslog. Tabellen `study_sessions` en `study_session_members`, alleen via de functies `start_study_session`, `join_study_session`, `leave_study_session` en `study_sessions_list` (migratie `20261114090000_study_together.sql`). Op het horloge: elk geopend NEXUS volgt de open sessies (`startTogetherForWatch` in `apps/web/src/study/watch.ts`, elke 2 minuten, en meteen als Studie › Samen ze leest) en stuurt ze met het vangnet mee (`PlanPayload.together`, gemaakt met `togetherForWatch`). Het horloge toont ze onder Samen studeren en rekent de blokken zelf uit de starttijd (`WatchTogether.phase`). Meedoen of verlaten gaat als Connect-actie `together` (`op` join of leave) terug naar NEXUS. Zit je in een sessie, dan zet het horloge een wekker voor elke wissel en trilt het (`TogetherAlarm.kt`); de focusblokken komen via NEXUS in je focuslog, dus het horloge stuurt geen focusronde.

**Examens** (Examenplanner): per examen het vak (voorstellen uit Cijfers), datum en uur, duur, lokaal, hoeveel studietijd je nodig hebt en eventueel een stapel Leerkaarten. Elk examen komt als afspraak in de Agenda met herinneringen de dag ervoor en een uur ervoor (ook op gsm). Focustijd waarvan de taak de naam van het vak bevat, telt af van de studietijd; Planning spreidt wat overblijft over de dagen voor het examen (studeren stopt de avond ervoor). Examens syncen met een account (sleutel `exams` in `user_settings`); voer daarvoor eenmalig `supabase/migrations/20261028120000_exams_journal.sql` uit in de SQL Editor van Supabase.

**Groep** (Studiegroep): maak een groep en stuur de uitnodigingscode (bv. `ABCD-EF23`) naar je vrienden, of word lid met de code die je kreeg. Per deadline, examen of geplande studietijd vink je aan wat de groep mag zien; gewone afspraken, notities en je e-mailadres blijven privé (de groep ziet alleen de naam die je kiest). NEXUS houdt wat je deelt gelijk met je Agenda: verschuif of vink je iets af, dan ziet de groep dat; verwijder je het, dan verdwijnt het uit de groep. Een deadline van een vriend zet je met **In mijn Agenda** bij je eigen deadlines. Verlaat je een groep, dan gaat wat je er deelde mee. Hoogstens 30 leden per groep en 10 groepen die je zelf maakt. Dit staat niet end-to-end versleuteld in Supabase (tabellen `study_groups`, `study_group_members`, `study_group_items`, met RLS: alleen leden lezen een groep en ieder schrijft alleen zijn eigen rijen; lid worden kan alleen met de code). Voer eenmalig `supabase/migrations/20261028140000_study_groups.sql` uit in de SQL Editor van Supabase.

De studiegroep werkt **live** bij: wat een lid deelt, afvinkt of toevoegt, verschijnt meteen op de open apparaten van de anderen (Supabase Realtime, met dezelfde RLS; verwijderingen komen met de controle om de minuut). **Groepsdeadlines** zijn deadlines voor de hele groep, bv. een groepsopdracht: elk lid vinkt ze voor zichzelf af en je ziet "2 van 4 klaar" met de namen. Wie de groepsdeadline toevoegde, kan ze verwijderen; met **In mijn Agenda** zet je ze bij je eigen deadlines (met herinneringen). Hoogstens 100 groepsdeadlines per groep. Daarvoor is ook `supabase/migrations/20261029120000_study_groups_live.sql` nodig; de Database-check in Account toont of die al uitgevoerd is.

## Dagboek

De app **Dagboek** (in Persoonlijk, na Gewoontes): per dag je stemming (vijf gezichtjes) en een korte notitie. Je ziet hoeveel dagen op rij je schreef, je stemming per week (ook in **Inzichten**) en kunt eerdere dagen openen en doorzoeken. Een dag zonder stemming en notitie wordt gewist. Met een account synct het dagboek (sleutel `journal` in `user_settings`, met RLS); dezelfde migratie als de Examenplanner: `supabase/migrations/20261028120000_exams_journal.sql`. NEXUS AI krijgt het dagboek nooit.

## Bestanden en studiehulp

De app **Bestanden** heeft twee delen. **Mijn bestanden** bewaart je eigen bestanden (tot 10 MB per bestand) in NEXUS: offline op het apparaat en, met een account, in je eigen privéopslag in Supabase (bucket `nexus-files`, één map per gebruiker, met RLS), zodat ze op al je apparaten staan. **Op deze pc** opent mappen van je computer via de File System Access API (Chrome, Edge en de Windows-app); NEXUS leest alleen de mappen die je kiest en verandert er niets in. Op een gsm kies je losse bestanden.

**Vault** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier D) maakt van Bestanden een kluis. De bestanden zelf blijven waar ze waren (IndexedDB en de bucket `nexus-files`); wat Vault erover weet, staat in één document (`user_settings` sleutel `vault`, migratie `20261103120000_vault.sql`). **Details** bij een bestand geeft tags (filteren met de pillen boven de lijst), verzamelingen, koppelingen naar Project Hub-projecten en notities (Kennis), versies (een nieuwe versie is een nieuw bestand dat naar het eerste wijst; een oude versie terugzetten maakt er een kopie van als nieuwste) en delen. Een deellink is een ondertekende Supabase-link (`createSignedUrl`) van 1 uur, 1 dag of 7 dagen; hij kan niet eerder ingetrokken worden en NEXUS bewaart alleen dat je hem maakte, niet de link. **Naar prullenbak** verbergt een bestand met al zijn versies op al je apparaten; na 30 dagen verwijdert NEXUS ze voorgoed, ook uit je account. Met Vault aan toont Ctrl+K één resultaat per bestand en niets uit de prullenbak. Logica: `packages/core/src/vault.ts`; web: `apps/web/src/vault/store.ts` en `files/Vault.tsx`.

Openen toont pdf's, afbeeldingen en tekst, en van Word (.docx) en PowerPoint (.pptx) de tekst zonder opmaak. Een gsm die geen pdf binnen een pagina kan tonen, opent hem in je pdf-app. Bij een pdf, Word-bestand (.docx) of tekstbestand maakt **AI-samenvatting** met NEXUS AI een eigen samenvatting om mee te studeren, met als je wilt aanvullingen en feedback op de samenvatting zelf. Het resultaat komt in Notities. Het bestand gaat alleen voor die vraag naar `/api/study` en Claude, en wordt daar niet bewaard; pdf's tot 3 MB (de grens van een aanvraag op Vercel). Eenmalig instellen: `supabase/migrations/20261027130000_files.sql` in de SQL Editor van Supabase.

## Cijfers

De app **Cijfers** houdt je punten per vak bij, zoals op AP Hogeschool: elk vak heeft studiepunten en onderdelen (examen, labo, project) die elk voor een deel meetellen. Punten zijn op 20 (een onderdeel mag ook op bv. 50 staan) en je bent geslaagd vanaf 10/20. Per vak zie je je punt tot nu toe en wat je gemiddeld nog nodig hebt op de rest om je doel te halen. Bovenaan staat je gemiddelde, gewogen met de studiepunten, en hoeveel studiepunten je al behaald hebt. Je cijfers werken offline en gaan met een account mee naar je andere apparaten. Eenmalig instellen: `supabase/migrations/20261027150000_grades_habits.sql` in de SQL Editor van Supabase (dat geldt ook voor Gewoontes).

## Gewoontes

De app **Gewoontes** is voor wat je op vaste dagen wilt doen, zoals 30 minuten studeren of sporten. Je vinkt het per dag af en ziet je reeks (dagen op rij, alleen de dagen waarop het moet) en je week. Wil je, dan krijg je op je gsm en horloge een herinnering op een uur dat je kiest, maar alleen als je het die dag nog niet hebt afgevinkt. Ook dat zit in het vangnet van je gsm, dus het werkt als NEXUS dicht is. Gewoontes gaan met een account mee naar je andere apparaten (zelfde SQL als Cijfers).

## Dagstart

Elke ochtend (standaard om 07:30, elke dag) krijg je één melding met je dag: je lessen (uit de agendalink van school of je lesrooster), afspraken, deadlines en herinneringen van die dag, en de open deadlines van de drie dagen erna. Je stelt het in de **Agenda** in, op het tabblad **Dagstart**: aan of uit, het uur, de dagen, of het naar je gsm en horloge gaat of alleen naar het apparaat waar NEXUS openstaat, en of een lege dag een melding krijgt. Daar zie je ook een voorbeeld en stuur je een proef. De instellingen gaan mee met je profielen naar al je apparaten, dus er is geen SQL nodig.

De melding staat in het vangnet van je gsm (companion en web-push), net als herinneringen en deadlines. Ze komt dus ook als NEXUS dicht is, zolang NEXUS in de drie dagen ervoor ergens openstond. Staat NEXUS die ochtend open, dan stuurt het de melding zelf; je gsm toont ze maar één keer.

**Dagbriefing** (Dagstart 2.0, module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) maakt van de Dagstart een app met vijf tabs. **Overzicht** toont vandaag of morgen in één regel, de drie belangrijkste prioriteiten en de vrije blokken van minstens een uur tussen 08:00 en 20:00, met **Opnieuw opbouwen** en **Stuur nu**. **Planning** is de dag uur per uur, met een waarschuwing als iets overlapt. **Prioriteiten** zet te late deadlines bovenaan, dan die van vandaag, examens van de komende week, deadlines van de drie dagen erna, open gewoontes en wat in Snel vastleggen › Te sorteren wacht; een deadline of gewoonte vink je er meteen af. **Bezorging** zijn de Dagstart-instellingen van hierboven. **Geschiedenis** toont elke verstuurde Dagstart, één keer per dag en per kanaal (dit apparaat, gsm en horloge), ook als meerdere apparaten openstonden; een proef staat er apart bij. Met de module aan krijgt de melding er tot vier regels bij: wat te laat is, examens van vandaag tot overmorgen, open gewoontes en je langste vrije blok. Of een dag leeg is, hangt nog alleen van je agenda af. Alles wordt op het apparaat berekend, zonder AI, voor het uur van de Dagstart, zodat het plan voor je gsm niet elke minuut verandert. De geschiedenis synct als sleutel `briefing` in `user_settings`, met dezelfde SQL als Snel vastleggen (`supabase/migrations/20261030120000_modules.sql`). Logica: `packages/core/src/briefing.ts`.

## Leerkaarten

De app **Leerkaarten** is voor flashcards, in stapels per vak. Je maakt kaarten zelf, of NEXUS AI maakt ze uit een notitie of een bestand (pdf, Word of tekst): je kiest hoeveel, eventueel met een wens, en vinkt aan welke je houdt. Bij het oefenen zie je eerst de vraag, dan het antwoord, en zeg je hoe goed je het wist (Opnieuw, Moeilijk, Goed, Makkelijk; ook met spatie en 1 tot 4). Een kaart die je kent komt pas na 1, 3, 8, 20… dagen terug, een kaart die je vergeet nog in dezelfde ronde (spaced repetition). Je kaarten werken offline en gaan met een account mee naar je andere apparaten. Eenmalig instellen: `supabase/migrations/20261027160000_flashcards.sql` in de SQL Editor van Supabase. NEXUS AI gebruikt dezelfde toegang als de assistent.

## Inzichten

De app **Inzichten** toont hoe je laatste acht weken liepen: je focustijd met de Studie-timer, hoe vaak je je gewoontes deed en hoeveel deadlines je op tijd afwerkte, elk als staafjes per week (beweeg over een week voor het getal, of open de tabel). Bovenaan staan deze week en het verschil met vorige week, je sterkste gewoonte en je gemiddelde of je leerkaarten. Alles wordt op het apparaat berekend uit de andere apps; er is geen SQL nodig.

## Financiën

De app **Financiën** (in het profiel Persoonlijk) is je persoonlijke budgetbeheer, volgens het ontwerp "NEXUS Finance". Alles typ je zelf in: er is geen bankkoppeling en NEXUS betaalt of zegt niets op. De app heeft zeven tabs:

- **Overzicht**: per maand je uitgaven, inkomsten en het saldo van de maand, je budgetten, uitgaven per categorie, komende betalingen en spaardoelen.
- **Transacties**: uitgaven, inkomsten en terugbetalingen toevoegen, bewerken, zoeken, filteren op maand, soort en categorie, en exporteren als CSV. Een terugbetaling verlaagt de uitgaven van haar categorie. Met **Importeren uit CSV** lees je de CSV-export van je bank in (KBC, Belfius, BNP Paribas Fortis, ING, Argenta…): NEXUS zoekt zelf de kolommen voor datum, bedrag en omschrijving (je kunt ze wijzigen), raadt de categorie uit de omschrijving en toont alles eerst. Wat er al staat, is niet aangevinkt, en hetzelfde bestand twee keer importeren geeft geen dubbels. Het bestand blijft op het apparaat.
- **Budgetten**: een grens per maand voor al je uitgaven samen of per categorie. Je kiest bij welke drempel je de eerste melding krijgt (standaard 80%), en bij 100% krijg je de tweede. Elke melding komt één keer per maand, hier en op je gsm. Vink je aan dat het overschot doorschuift, dan komt wat aan het einde van de maand overblijft bij het budget van de volgende maand; meer uitgeven dan je budget wordt geen schuld.
- **Sparen**: spaardoelen met een doelbedrag en optioneel een datum. Je ziet hoeveel je per maand opzij moet zetten om op tijd te zijn.
- **Abonnementen**: vaste kosten met hun frequentie en volgende betaaldatum, en een herinnering om 09:00 (op de dag zelf of tot een week ervoor), ook als NEXUS dicht is via het gsm-vangnet. "Betaald" zet de betaling bij je transacties. Daaronder **Vaste bedragen**: loon, zakgeld of huur die elke keer hetzelfde zijn, komen op hun datum vanzelf bij je transacties (gemiste keren na een lange pauze hoogstens 12; een verwijderde komt niet terug, want elke keer heeft een vaste id per datum).
- **Inzichten**: inkomsten en uitgaven per maand over 6 of 12 maanden, per categorie, en deze maand tegenover vorige maand.
- **Instellingen**: meldingen aan of uit, bedragen verbergen op een apparaat, alles exporteren als JSON en alles verwijderen.

De kaart **Financiën** op het dashboard toont alleen percentages, nooit bedragen. In Zoeken overal (Ctrl+K) staan de acties "Transactie toevoegen", "Open budgetten", "Nieuw spaardoel" en "Abonnement toevoegen". NEXUS AI en het Weekoverzicht lezen je financiën niet. Bedragen worden bewaard in eurocenten.

Je financiën synchroniseren via Supabase als één rij per gebruiker in `user_settings` (sleutel `finance`), met dezelfde row level security als Cijfers en Gewoontes. Voer daarvoor `supabase/migrations/20261028100000_finance.sql` uit in de SQL Editor (New query, plak, Run). Zonder die stap blijft alles op het apparaat. Financiën vervangt de eerdere app Budget: wat daar stond (transacties en maandbudget, op het apparaat en in je account) neemt Financiën één keer over, het maandbudget als Totaalbudget.

Flow Studio kan starten op een budget dat opraakt, een abonnement dat betaald wordt en een nieuwe uitgave (zie Flow Studio). **Delen**: vrienden (alleen hun naam) en kosten die je met hen deelt, gelijk verdeeld. Je ziet per vriend wie wie hoeveel schuldig is (alleen tussen jou en elke vriend), met "Terugbetaald" om quitte te staan; jouw deel komt als uitgave in je transacties. In **Inzichten** staat ook **Advies van NEXUS AI**: tips voor deze of een van de twee vorige maanden, bewaard in Notities als "Geldadvies <maand>". Het gaat via `/api/review` (met `kind: "finance"`, dezelfde toegang als NEXUS AI) en de AI krijgt alleen totalen per categorie, budgetten, abonnementen, vaste bedragen, spaardoelen en gedeelde totalen, nooit omschrijvingen van transacties of namen van vrienden. Nog niet gebouwd: een bankkoppeling.

## Weekoverzicht

Op zondagavond (vanaf 19:00) kijkt NEXUS AI terug op je week en maakt het een plan voor volgende week: wat goed ging en wat bleef liggen, wat eraan komt en per dag één of twee concrete acties rond je lessen. Het komt in **Notities** als "Weekoverzicht week N", en je gsm krijgt een melding als het klaar is. Stond NEXUS zondag nergens open, dan gebeurt het maandagochtend nog. In de **Agenda**, op het tabblad **Week**, zie je welke feiten de AI krijgt (lessen, deadlines, afspraken, focustijd van de Studie-timer, gewoontes en cijfers; geen notities of bestanden), maak je het overzicht met de hand, met een wens erbij, en zet je de zondag uit. Het gebruikt dezelfde toegang als NEXUS AI (je eigen sleutel, of `ANTHROPIC_API_KEY` met `NEXUS_AI_ALLOWED_EMAILS`); er is geen SQL nodig.

## Snelle notitie

Met **Alt+N** (of de potloodknop naast Zoeken) typ je snel iets weg zonder een app te openen. NEXUS raadt of het een notitie, een deadline of een herinnering is en leest een Nederlandse datum en tijd uit de tekst: "Verslag labo indienen vrijdag" wordt een deadline tegen vrijdag 23:59, "Mama bellen morgen om 14u" een herinnering morgen om 14:00 op je gsm. Je kunt de soort en het tijdstip nog aanpassen voor je bewaart (Ctrl+Enter). Op je gsm, met NEXUS geïnstalleerd als app, houd je het icoon ingedrukt voor **Snelle notitie**, of deel je tekst of een link uit een andere app naar NEXUS. Er is geen SQL nodig.

**Spraaknotitie**: met de knop **Inspreken** in Snelle notitie zeg je je notitie in plaats van ze te typen ("mama bellen morgen om 14u"). Wat je zegt, verschijnt in het tekstvak en NEXUS raadt de soort zoals bij typen. Op je gsm houd je het NEXUS-icoon ingedrukt en kies je **Spraaknotitie**, dan luistert het meteen. De browser herkent de spraak zelf: in Chrome gaat het geluid daarvoor naar Google, dus het werkt alleen online, en NEXUS bewaart of verstuurt zelf geen geluid. In de Windows-app is er geen knop; daar klik je in het tekstvak en druk je op Windows+H.

**Snel vastleggen** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) maakt er meer van. Snelle notitie krijgt de soort **Later sorteren** en een keuzelijst **Sjabloon**, en sluit ook met **Ctrl+Shift+Spatie** aan. De app **Snel vastleggen** heeft vijf tabs: **Vastleggen**, **Te sorteren** (links, ideeën, taken en tekst, met **→ Notitie / Deadline / Herinnering**, **Openen** voor een link, en **Weghalen**), **Sjablonen** (naam, tekst en soort), **Sneltoetsen** en **Geschiedenis** (de laatste 200 keer). Alles staat in één document per account (sleutel `captures` in `user_settings`; elk item wint apart op zijn nieuwste wijziging). Gesorteerde en weggehaalde items verdwijnen na 30 dagen, en Te sorteren houdt er hoogstens 300. Voer daarvoor eenmalig `supabase/migrations/20261030120000_modules.sql` uit: die laat in één keer ook de sleutels toe voor de volgende modules uit de blueprints (`briefing`, `knowledge`, `projecthub`, `studylab` en `gaming`). Zonder account blijft alles op het apparaat. Een sneltoets werkt alleen zolang NEXUS het actieve venster is. Logica: `packages/core/src/captureHub.ts`.

## Kennis

**Kennis** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) maakt van je notities een kennisbank. Het zijn dezelfde notities als in Notities (offline, met sync), dus wat je in Notities of Snel vastleggen bewaart, staat er meteen in. **Bibliotheek** toont alles, te filteren op collectie of tag. **Notitie** is een editor die vanzelf bewaart, met **Voorbeeld** voor Markdown (koppen, vet, schuin, lijsten, citaten, code, links naar websites); de tekst wordt nooit als HTML in de pagina gezet. Met `[[Titel]]` verwijs je naar een andere notitie: onder de notitie staat waarnaar ze verwijst en waar ze genoemd wordt, en een verwijzing naar een notitie die nog niet bestaat, maakt ze met één klik. Tags geef je onder de notitie of met `#tag` in de tekst. **Collecties** groeperen notities, bv. per vak. **Links** toont alle verbonden notities en wat nog te maken is, **Zoeken** zoekt in titels, tekst en tags (zonder AI). **Geschiedenis** bewaart een versie als je een notitie verlaat, hoogstens één per twee minuten en de laatste 20 per notitie; **Terugzetten** bewaart eerst wat er nu staat. Collecties, tags en versies staan in één document per account (sleutel `knowledge` in `user_settings`), met de SQL van Snel vastleggen (`supabase/migrations/20261030120000_modules.sql`), en gaan mee in de back-up. Logica: `packages/core/src/knowledge.ts`.

## Study Lab

**Study Lab** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) helpt je gericht leren per vak. In **Vakken** maak je een vak met zijn onderwerpen, kies je per onderwerp hoe zeker je bent (nog niet bekeken, wankel, gaat wel, ken ik) en koppel je eventueel een stapel Leerkaarten. In **Vragen** maak je je eigen open vragen of meerkeuzevragen per onderwerp. **Oefenen** stelt een ronde van tot 10 vragen: eerst wat je de laatste keer fout had, dan wat je nog nooit probeerde, dan wat je het langst geleden juist had. Bij een open vraag kijk je jezelf na. **Sessies** noteert hoelang je aan een vak werkte. **Voortgang** toont per onderwerp een balk: de helft komt uit je laatste antwoord op elke vraag, de helft uit hoe zeker je je voelt. Het **Dashboard** zet de zwakste onderwerpen, je studietijd van de laatste 7 dagen en je examens samen, met knoppen naar Leerkaarten, de Studieplanner en KlasHub. KlasHub wordt alleen geopend; Study Lab leest of kopieert er niets uit. Alles staat in één document per account (sleutel `studylab` in `user_settings`), met de SQL van Snel vastleggen, en gaat mee in de back-up. Er zit geen AI in. Logica: `packages/core/src/studyLab.ts`.

## Darts

**Darts** (module, staat standaard aan) is een scorebord voor 301, 501 en 701. Bij **Spelen** start je een wedstrijd met 1 tot 4 spelers, legs om te winnen en double-out aan of uit. Na elke beurt tik je het totaal van de drie pijlen in (of een snelknop). Een beurt die onder nul gaat, op 1 eindigt of niet met een dubbel kan uitgooien, is een bust. Kun je uitgooien, dan toont de app een route (bv. `T20 T20 Bull`); gooi je uit met minder pijlen, kies dan 1 of 2. **Ongedaan maken** neemt de laatste beurt terug, ook een gewonnen leg. **Statistieken** tellen voor je naam uit Instellingen: gemiddelde per drie pijlen, first 9, 180's, 140+, 100+, hoogste finish, beste leg en checkout-percentage. Kan een speler uitgooien, dan vraagt het scorebord hoeveel pijlen op een dubbel gingen (`DartsVisit.doubles`, uit te zetten met `askDoubles` bij Instellingen). Na een wedstrijd, en via **Samenvatting** in de geschiedenis, toont `matchSummary` (`packages/core/src/dartsSummary.ts`) per speler gemiddelde, first 9, checkout %, hoogste finish en beurt, beste en slechtste leg, 180/140+/100+/60+ en elke leg apart. Op het horloge speel je ook een training (Around the Clock, Doubles rond, Bob's 27, Scoring op T20); die gaat als Connect-actie `darts_practice` naar NEXUS, dat de ronde met `watchPractice` herspeelt en bij Oefenen zet (id `watch-<id>`). **Cricket** (spelvorm bij Spelen) speelt 20 tot 15 en de bull, 1 tot 4 spelers en best of legs; elke pijl is een nummer met single, double of triple (de bull heeft geen triple). Logica in `packages/core/src/dartsCricket.ts` (`cricketBoard`, `addCricketVisit`, `marksPerRound`, `cricketSummary`), de wedstrijden staan in `DartsState.cricket` in hetzelfde document. Afspraken met "darts" in de titel of in de naam van een gekoppelde agenda (Profielen › Andere agenda's) staan bovenaan bij Spelen. Alles staat in één document per account (sleutel `darts` in `user_settings`, SQL `supabase/migrations/20261105090000_darts.sql`) en gaat mee in de back-up. Logica: `packages/core/src/darts.ts`.

**Darts online** (tab **Online** in Darts): daag een vriend uit de app Vrienden uit voor een X01-match (spel, best of legs, double-out). Je vriend ziet de uitnodiging bij Online en aanvaardt of slaat ze af. Daarna gooit elk op zijn eigen toestel: wie aan de beurt is, tikt zijn score in, de ander ziet de stand live (Supabase Realtime, plus elke 10 seconden opnieuw kijken). De database bewaart alleen de beurten op volgorde met wie gooide (tabel `darts_online`, enkel via `darts_online_invite`, `_answer`, `_throw`, `_undo`, `_end` en `_list`). Beide toestellen spelen ze opnieuw af met de regels van het scorebord (`replayOnline` in `packages/core/src/dartsOnline.ts`), dus een beurt buiten je beurt telt niet. Een beurt met een oude stand wordt geweigerd, en alleen je eigen laatste beurt kun je terugnemen. Een gewonnen match wordt afgesloten en komt bij beide spelers in de Geschiedenis en Statistieken onder hun eigen naam (id `online-<id>`). Hoogstens 10 open matchen tegelijk. SQL: `supabase/migrations/20261116150000_darts_online.sql`, tests in `supabase/tests/darts_online.sql`. Op het horloge: elk geopend NEXUS volgt je lopende matchen (`startDartsForWatch` in `apps/web/src/darts/watch.ts`) en stuurt ze met het vangnet mee (`PlanPayload.darts`, gemaakt met `dartsForWatch`). Het horloge toont ze onder Darts online (`WatchDartsOnline.kt`); ben jij aan de beurt, dan stuurt het je beurt als Connect-actie `darts_online` met het aantal beurten dat het zag (`seq`). NEXUS geeft ze in met `darts_online_throw`, dus een beurt die twee keer aankomt of na een nieuwe stand, telt hoogstens één keer.

**Darts-ranglijst** (Darts › Online, onderaan): `dartsRanking` (`packages/core/src/dartsRanking.ts`) maakt uit de afgewerkte online matchen in je Geschiedenis (id `online-…`, met een winnaar) een rij voor jou en voor elke vriend: matchen, gewonnen, gemiddelde en hoogste finish, en per vriend de onderlinge stand. Jij bent de speler met je naam uit Instellingen; de markering " (online)" bij een vriend met dezelfde naam valt weg. Van een vriend tellen alleen de matchen tegen jou. Gerangschikt op het deel gewonnen matchen, dan op gemiddelde. Alles gebeurt op het toestel, zonder SQL. `syncDartsForWatch` zet afgewerkte matchen ook in de Geschiedenis, zodat de lijst bijblijft zonder Darts › Online te openen.

**Afspraak met vrienden** (Agenda, met de module Vrienden aan): bij een eigen, niet-herhaalde afspraak nodig je via **Vrienden uitnodigen** tot 20 vrienden uit. De uitnodiging bewaart een kopie van titel, begin, einde, plaats en notities (tabel `appointment_invites`, enkel via `appointment_invite`, `_update`, `_cancel`, `_answer` en `appointment_invites_list`), nooit je herinneringen. Wie aanvaardt, krijgt een eigen kopie in zijn Agenda met een vast id (`inviteCopyId`, SHA-256 van het id van de uitnodiging), zodat elk toestel dezelfde kopie maakt. `apps/web/src/agenda/invites.ts` houdt alles bij: live via Realtime, kort na een wijziging in je Agenda en elk kwartier. Verander je je afspraak, dan krijgen de uitnodigingen de nieuwe gegevens; verwijder je ze of maak je er een reeks van, dan worden ze ingetrokken en verdwijnen de kopieën. Verwijdert je vriend zijn kopie, dan telt dat als afslaan. De plannen staan in `packages/core/src/appointmentInvites.ts`. SQL: `supabase/migrations/20261116180000_appointment_invites.sql`, tests in `supabase/tests/appointment_invites.sql`.

**Samen vrij moment zoeken** (bij **Vrienden uitnodigen** in Agenda): elk NEXUS deelt met je vrienden wanneer je de komende twee weken bezet bent, nooit wat. `busyBlocks` (`packages/core/src/freeBusy.ts`) maakt uit je lessen, afspraken en gekoppelde agenda's blokken, afgerond naar kwartieren en samengevoegd; deadlines en herinneringen tellen niet. `apps/web/src/friends/freeBusy.ts` zet ze kort na een wijziging en elke 6 uur in de tabel `free_busy` (enkel via `free_busy_publish`, `_share`, `_mine` en `free_busy_of`, dat alleen blokken van aanvaarde vrienden teruggeeft). **Zoek een vrij moment** legt jouw blokken en die van de gekozen vrienden samen (`commonFreeSlots`): momenten zo lang als je afspraak, in de komende week tussen 9 en 22 uur, hoogstens twee per dag. Wie het vinkje uitzet, deelt niets meer en zijn blokken worden gewist. SQL: `supabase/migrations/20261116230000_free_busy.sql`, tests in `supabase/tests/free_busy.sql`.

**Leerkaarten-duel** (Leerkaarten, met de module Vrienden aan): bij een stapel daag je via **Daag een vriend uit** een vriend uit. `buildDuel` (`packages/core/src/cardDuel.ts`) maakt van hoogstens 10 kaarten meerkeuzevragen: het juiste antwoord en drie antwoorden van andere kaarten, dus een stapel heeft minstens 4 kaarten met een verschillend antwoord nodig. De vragen staan in de tabel `card_duels`, die beide spelers lezen (live via Realtime). De juiste antwoorden en wat elk koos staan in `card_duel_results`, die niemand rechtstreeks leest. `card_duel_play` telt de score en laat elk maar één keer spelen, en `card_duels_list` geeft de antwoorden en de uitslag van de ander pas als je zelf speelde. Wie de meeste juist heeft, wint; bij gelijkspel wint de snelste. `apps/web/src/flashcards/duel.ts` volgt je duels en geeft een melding bij een nieuwe uitdaging of als je vriend speelde. SQL: `supabase/migrations/20261117090000_card_duels.sql`, tests in `supabase/tests/card_duels.sql`.

**Notities delen** (Notities › **Delen**, met Vrienden of Teams aan): je deelt een notitie met een vriend of met een team waar je in zit, om te lezen of mee te bewerken (een kijker in het team leest alleen). De gedeelde kopie staat in `note_shares` met een revisie die bij elke bewaring stijgt, de toegang in `note_share_access`; beide enkel via `note_share_create`, `_grant`, `_revoke`, `_save` (geweigerd bij een oude revisie), `_delete` en `note_shares_list`. Je eigen notitie blijft de bron: `planOwnerSync` in `packages/core/src/noteShares.ts` stuurt je wijziging, of neemt die van een ander over; veranderden beide, dan wint de nieuwste. Wat dit toestel laatst gelijk zag, staat in `nexus.noteshares.seen`. Wie de notitie van een ander bewerkt, bewaart rechtstreeks in de gedeelde kopie (Gedeeld met mij), dus alleen online. Verwijder je je notitie, dan stopt het delen. `apps/web/src/notes/shares.ts` houdt het bij: live via Realtime, kort na het typen en elk kwartier. SQL: `supabase/migrations/20261116210000_note_shares.sql`, tests in `supabase/tests/note_shares.sql`.

## Gaming Companion

**Gaming Companion** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) is je gaming-werkplek, en alles erin voer je zelf in: NEXUS koppelt geen gameplatform en leest niets uit zonder officiële toegang. **Bibliotheek** houdt je games bij met platform, status (aan het spelen, wil ik spelen, uitgespeeld, gestopt), een score en notities. **Sessies** is je logboek van speeltijd. **Builds** bewaart loadouts of instellingen per game, met tags en een knop om ze te kopiëren. **Statistieken** toont je speeltijd per week (de laatste 8) en per game. In **Instellingen** zet je een plan in uren per week: vanaf 80 % en als je erover gaat, zegt de app het. Vrienden vind je in Teams. Alles staat in één document per account (sleutel `gaming` in `user_settings`), met de SQL van Snel vastleggen, en gaat mee in de back-up. Logica: `packages/core/src/gaming.ts`.

**Gaming-profiel:** het dashboard van Gaming heeft de kaart **Gaming** (ook toe te voegen aan andere profielen). Kies een game en tik **Gaming starten**: de timer loopt (ook op je andere apparaten te zien en te stoppen), en NEXUS zet het profiel Gaming aan tot je stopt ("Gekozen door Gaming-sessie"). **Stoppen** zet de sessie in het logboek ("Met de timer", hoogstens 12 uur) en zet je vorige profiel terug. De kaart toont ook je speeltijd deze week tegenover je plan, en het stopuur van vanavond. De **Slaapbewaker** (Gaming Companion › Instellingen, standaard aan) rekent dat stopuur uit je eerste les van morgen (schoolkalender of Lesrooster): les min klaarmaken en onderweg (standaard 1 uur) min slaap (standaard 8 uur), dus voor een les om 08:30 is dat 23:30. Een kwartier vooraf en op het stopuur komt een melding op dit apparaat en je gsm, alleen als Gaming actief is of de timer loopt. Bestaande profielen krijgen de kaart één keer vooraan bij Gaming (profielschema 13). Geen SQL nodig: alles staat in het document `gaming`. Logica: `startGameTimer`, `stopGameTimer`, `sleepPlan` en `sleepNotice` in `packages/core/src/gaming.ts`; web: `apps/web/src/gaming/timer.ts`.

**Gaming op het horloge:** de horloge-app heeft onder Focus het blok **Gaming** met **Gaming starten** en **Stoppen**. Het horloge stuurt dat versleuteld naar NEXUS (Connect-actie `gaming`, `op` start of stop); een open NEXUS start de timer voor de game die je laatst speelde (anders de eerste die je aan het spelen bent) en zet Gaming aan. Is NEXUS dicht, dan gebeurt dat zodra het ergens opengaat. Zolang je gamet, zitten de waarschuwing en de stopmelding van de Slaapbewaker in het vangnet (refs `sleep:<datum>:warn` en `:stop`), dus ze komen op gsm en horloge ook als NEXUS intussen dicht is. Het vangnet stuurt de timer mee (`PlanPayload.gaming`), zodat het horloge toont of hij loopt, ook als je hem op de pc startte. Een sessie van de timer krijgt de id `timer-<start>`, zodat twee open NEXUS-vensters ze maar één keer loggen. Het horloge heeft daarvoor de nieuwe `nexus-watch.apk` nodig (via ADB). Kotlin: `GamingTimer.kt` en `Protocol.gamingPayload`/`parsePlanGaming`.

**Gamevrienden** (Gaming Companion › Vrienden): je gamevrienden zijn de mensen uit je teams. Per team zie je **Speelt nu** (wie dat deelt, met game en sinds wanneer; na 12 uur staat er dat iemand misschien vergat te stoppen) en **Samen spelen**: een sessie met game, moment en notitie, waarop iedereen antwoordt met **Doe mee**, **Misschien** of **Niet**. Leden plannen, kijkers antwoorden alleen; de maker of een beheerder verwijdert een sessie, en een week na de start ruimt de database ze op (hoogstens 50 per team). Met **Laat dit team zien wanneer ik game** kies je per team of de Gaming-timer daar als "speelt nu" verschijnt (`settings.shareTeams` in het document `gaming`, dus op al je apparaten gelijk); stopt de timer, dan verdwijnt het. Er komt niets van een gameplatform. Voer eenmalig `supabase/migrations/20261103090000_team_gaming.sql` uit (tabellen `team_playing`, `team_game_plans`, `team_game_rsvp`, met RLS en realtime; tests in `supabase/tests/team_gaming.sql`). Logica: `packages/core/src/gamingFriends.ts`; web: `apps/web/src/gaming/friends.ts` en `Friends.tsx`.

## Teams

**Teams** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) maakt van je studiegroepen echte teams. Een team is dezelfde groep als in Studie › Groep: wat leden delen en de groepsdeadlines staan daar, en een groep die je al had, is meteen een team met jou als eigenaar als je hem maakte. Elk lid heeft een rol: **eigenaar** (alles, ook overdragen en verwijderen), **beheerder** (uitnodigen, leden en kijkers beheren, hernoemen), **lid** (delen, groepsdeadlines, projecten en taken) of **kijker** (leest alleen mee). **Leden** toont iedereen met zijn rol; wie het mag, wijzigt er rollen, haalt iemand uit het team of maakt iemand anders eigenaar. **Uitnodigingen** (alleen eigenaar en beheerders) maakt codes van 10 tekens met een rol, die na een uur tot 30 dagen vervallen en eventueel maar een aantal keer werken; alleen de eigenaar nodigt beheerders uit. De vaste code van 8 tekens blijft werken en maakt nieuwe mensen lid. Beide codes vul je in bij **Aansluiten met een code**, ook in Studie › Groep. **Projecten** zijn borden (Te doen, Bezig, Klaar) waar het hele team op werkt: elke taak heeft iemand die ze doet, een datum en wie ze laatst wijzigde, en **Mijn taken** toont wat aan jou is toegewezen, met **In mijn Agenda**. Alles staat in echte tabellen, omdat meerdere mensen dezelfde gegevens zien, en de database bepaalt wie wat mag (row-level security en functies), niet de app. Voer daarvoor eenmalig `supabase/migrations/20261030150000_teams.sql` uit; de tests staan in `supabase/tests/teams.sql`. Een team telt hoogstens 30 leden, 20 uitnodigingen, 30 projecten en 300 taken per project. Logica: `packages/core/src/teams.ts`, verbinding: `apps/web/src/teams/teams.ts`.

**Uitnodigen met een link en teams van je klas:** bij Uitnodigingen kopieer of deel je een uitnodiging (of de vaste code) ook als link, `https://…/join/ABCDE-FGH23`. Wie die opent, krijgt NEXUS met Teams aan en de code al ingevuld; wie nog niet aangemeld is, meldt zich eerst aan en de code wacht (localStorage `nexus.teams.join`). Geen SQL nodig, de Windows-app maakt links naar de live NEXUS. Onder **Teams van je klas** vul je je klas in (bv. 1IT3; ze gaat mee met je profielen, veld `klas`) en zie je de teams die open staan voor die klas, met alleen hun naam en aantal leden, en sluit je met één tik aan als lid. De eigenaar of een beheerder zet bij Instellingen de klas van het team en **Open voor klasgenoten**. NEXUS kijkt niet na of iemand echt in die klas zit, daarom staat een team pas open als iemand het openzet. Daarvoor is `supabase/migrations/20261102150000_class_teams.sql` nodig (functies `set_team_class`, `find_class_teams`, `join_class_team`; tests in `supabase/tests/class_teams.sql`).

**Klasagenda:** de groepsdeadlines van een klasteam (een team met een klas) komen vanzelf in je eigen Agenda, met de gewone herinneringen op je gsm en horloge. Voor een team zonder klas zet je dat zelf aan bij Instellingen › **Groepsdeadlines in mijn Agenda zetten**; daar zet je het ook uit voor een klasteam. Vink je de deadline af in je Agenda, dan staat hij ook in het team als klaar, en omgekeerd. Verandert de maker titel of moment, dan volgt je kopie, tenzij je die zelf aanpaste. Een kopie die je verwijdert, komt niet terug; wordt de groepsdeadline verwijderd, verlaat je het team of zet je het uit, dan verdwijnen de kopieën die nog open staan. Elke kopie heeft een vaste id per persoon en groepsdeadline (SHA-256), zodat twee apparaten nooit twee kopieën maken, en een oude bewerkingstijd, zodat wat al op de server staat altijd wint. NEXUS werkt de klasagenda live bij zodra een groepsdeadline verandert (Supabase Realtime op `study_group_tasks`, `study_group_task_done` en `study_group_members`), en verder na het aanmelden, kort nadat je iets afvinkt en om het kwartier als vangnet, zolang de module Teams aan staat. Je keuze per team gaat mee met je profielen (veld `classAgenda`) en geldt dus op al je toestellen; wat het apparaat al zag, staat in `localStorage` (`nexus.classagenda`). Geen nieuwe SQL. Logica: `packages/core/src/classAgenda.ts`; web: `apps/web/src/study/classAgenda.ts`.

## Control Center

**Control Center** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit) brengt de stand van NEXUS samen in één paneel. Bovenaan staat wat het eerst je aandacht vraagt, of "Alles in orde". **Status** heeft een kaart voor sync, apparaten (NEXUS Connect), het actieve profiel, deadlines (te laat en vandaag), de Inbox (als die module aanstaat), flows (gepauzeerd, stille uren, mislukte runs van vandaag), de focustimer en updates; een kaart opent de app die erbij hoort. **Snelknoppen** pauzeren alle flows, zetten de stille uren aan of uit, openen Snelle notitie, syncen meteen, zoeken naar updates en openen Profielen om te wisselen (wisselen gebeurt nog altijd alleen daar). **Favorieten** kies je met de ster en zet je in volgorde met de pijltjes; ze staan per apparaat in `localStorage`, zoals de snelknoppen van een gsm. Alles wordt op het apparaat berekend uit wat de apps al bijhouden, zonder SQL. Logica: `packages/core/src/controlCenter.ts`.

## Zoeken overal

Met **Ctrl+K** (Cmd+K op een Mac), het vergrootglas in de taakbalk of rechtsboven op je gsm zoek je in één venster door je notities (titel en tekst), bestanden, deadlines, afspraken, projecten, herinneringen en apps. Hoofdletters en accenten tellen niet mee, en elk woord moet voorkomen. Met de pijltjes kies je, Enter opent het resultaat in zijn app; een notitie gaat meteen open in Notities. Zoeken gebeurt op het apparaat, er gaat niets naar een server.

**Launcher** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier A) maakt van hetzelfde venster de ingang tot NEXUS. Leeg toont het de tabs **Recent** (wat je via de Launcher opende, de laatste 20), **Vastgezet** (Alt+P of de knop onderaan, hoogstens 12) en **Opdrachten**. Zoeken vindt ook instellingenpagina's ("thema", "back-up", "sql") en opdrachten. Een opdracht vraagt wat ze nodig heeft, toont vooraf in één zin wat ze zal doen en voert pas uit na **Uitvoeren**. De opdrachten zijn: Nieuwe notitie, Herinnering zetten, Deadline toevoegen, Profiel wisselen, Focus starten en Gaming starten. Ze verschijnen alleen als hun app in het profiel zichtbaar is, en geen enkele opdracht verwijdert of verstuurt iets. Elke handler controleert de invoer opnieuw met de regels van zijn app. Recent en Vastgezet blijven op het apparaat (`nexus.launcher`) en tonen niets dat intussen verwijderd is. Logica: `packages/core/src/launcher.ts` (`LAUNCHER_COMMANDS`, `checkCommand`, `previewCommand`); web: `apps/web/src/launcher/` en `search/SearchPalette.tsx`.

## Sentinel

**Sentinel** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier B) is het beveiligingscentrum. **Overzicht** zet bovenaan wat aandacht vraagt (een apparaat dat 30 dagen niet gezien is, acties die NEXUS AI zonder vragen mag doen, meldingen die geblokkeerd zijn), elk met uitleg en een knop. **Apparaten** toont je NEXUS Connect-apparaten met wanneer ze gekoppeld en laatst gezien zijn, en trekt er een in na bevestiging. **Sessies** toont deze sessie en kan alle andere sessies afmelden (`auth.signOut({ scope: 'others' })`) of overal afmelden; een lijst van de andere sessies geeft Supabase zonder serversleutel niet. **Toestemmingen** bundelt wat NEXUS AI mag zien en zonder vragen doet, je eigen widgets met hun permissies, welke teams je zien gamen en het Bridge-klembord. **Activiteit** is een log op het apparaat (`nexus.sentinel.audit`, hoogstens 300, alleen aanvullen): aanmelden en afmelden, nieuwe en ingetrokken apparaten en wat je in Sentinel aanpaste, ook als het mislukte. Een nieuw gekoppeld apparaat komt ook als event met hoge prioriteit in de Inbox. Sentinel is geen virusscanner en claimt geen detectie. Logica: `packages/core/src/sentinel.ts` (`securityChecks`, `deviceChanges`, `addAudit`); web: `apps/web/src/sentinel/store.ts` en `apps/Sentinel.tsx`. Geen SQL.

## Marketplace

**Marketplace** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier C) is een catalogus van extra's die NEXUS zelf meebrengt: widgets, thema's, Flow-recepten en sjablonen voor Snel vastleggen (`MARKET_ITEMS` in `packages/core/src/marketplace.ts`). Er wordt niets van derden gedownload en er draait geen code van anderen. Een widget gaat door dezelfde review als je eigen widgets (een test controleert elke widget met `reviewProject`) en toont eerst zijn permissies; na **Toestaan en installeren** staat hij als project `market-<id>` in de Developer Hub en draait hij in dezelfde sandbox op je dashboard (ook met de Developer Hub uit). Een thema geldt voor het profiel dat nu aan staat. Een Flow-recept komt uit in Flow Studio, zet Flow Studio aan, maar de flow zelf staat nog uit. Wat je toevoegde staat op het apparaat (`nexus.marketplace`). Geen SQL.

## Meldingsknoppen

Een webmelding op je gsm (Chrome, en via Chrome ook op je horloge) heeft knoppen. Bij een deadline zijn dat **Klaar** en **Later**. Herinneringen, afspraken, gewoontes en abonnementen hebben alleen **Later**. Klaar vinkt de deadline af alsof je het op de pc deed; de andere meldingen voor die deadline vallen weg. Later toont dezelfde melding een uur later opnieuw, hoogstens vijf keer.

Zo werkt het: de pc steekt een willekeurig token in de versleutelde melding (`pushActionsFor` en `newActionToken` in `packages/core/src/pushActions.ts`) en bewaart alleen de SHA-256 ervan in `push_schedule.token_hash`. De service worker (`public/push-sw.js`) toont de knoppen en stuurt bij een tik het token naar `/api/push-action`, die de databasefunctie `public.push_action` aanroept. Alleen de gsm die de melding kon openen, kent het token. Lukt het niet (bv. de SQL ontbreekt), dan opent NEXUS bij die deadline. SQL: `supabase/migrations/20261103150000_push_actions.sql` (test: `supabase/tests/push_actions.sql`). Zonder die stap komen de meldingen gewoon zonder knoppen.

## Integratie

**Integratie** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier, Integratieronde) laat de modules naar elkaar verwijzen. Er wordt niets nieuws opgeslagen: alles komt uit wat de modules al bewaren (`packages/core/src/integration.ts`).

- **Deep links**: de Agenda en Project Hub openen het item waar een link naar wijst (`takeReveal('agenda')` springt naar het juiste tabblad en markeert de rij). Een aangetikte melding (web-push of een melding op dit apparaat) opent haar bron: `refLink` leest de ref van de melding (`deadline:<id>@…`, `flow:<id>|…`, `subscription:…`) en `apps/web/src/integration/notificationLinks.ts` opent die app. De service worker (`public/push-sw.js`) geeft de ref door aan een open venster of opent `/?melding=<ref>`. Met de module uit opent een melding gewoon NEXUS, zoals voorheen.
- **Hoort erbij** (`Related.tsx`, `relatedTo`): bij een deadline het project, de Project Hub-taak waar ze uit kwam en de Inbox-items erover; bij een project de open deadlines, open taken, gekoppelde Vault-bestanden en meldingen. Ook bovenaan het Overzicht in Project Hub.
- **Betaalkalender** in Financiën (tab **Kalender**, `paymentCalendar`): abonnementen en vaste bedragen per dag van de maand, met wat binnenkomt en buitengaat, tot 12 maanden vooruit.
- **Moduleregister** (`packages/core/src/modules.ts`): per module een manifest met de app, de gesyncte documenten, tabellen, wat alleen op het apparaat staat, het SQL-bestand, de gebeurtenissen die ze meldt en de modules die ze gebruikt. Een test controleert dat elke schakelaar een manifest heeft, dat de apps kloppen en dat elk SQL-bestand in de Database-check staat. **Voeg elke nieuwe module hier toe.**
- **`correlationId`** in gebeurtenissen (`NexusEvent`): gebeurtenissen over hetzelfde krijgen dezelfde sleutel (`deadline:<id>`, `flow:<id>`, `space:<id>`, `device:<id>`, `suggestion:<regel>`). Ze blijven op het apparaat; `inbox_items` heeft er geen kolom voor.
- **Platform Health** (tab in de Developer Hub): controles op verbinding, sync, het register, samenhang van modules, opslag op het apparaat en belangrijke meldingen; het register met wat aan staat; gebeurtenissen per bron en ketens per `correlationId`. Alles wordt ter plaatse berekend.

Geen SQL.

## Offline-centrum

**Offline-centrum** (module, staat standaard aan, uit te zetten in Instellingen › Apps aan/uit; Next Frontier E) maakt zichtbaar wat NEXUS al offline deed. Elke sync meldt zich aan in `apps/web/src/offline/channels.ts` (`registerChannel`): Notities, Agenda, Bestanden en elk `user_settings`-document via `startDocSync`. **Overzicht** toont of je online bent, hoeveel wijzigingen wachten, welk onderdeel een probleem heeft en een knop **Nu syncen** (`syncAll`). **Wachtrij** toont per onderdeel wat nog verstuurd moet worden. **Samengevoegd** toont wanneer twee apparaten hetzelfde document wijzigden (`syncDoc` meldt het via `onMerge` als beide kanten iets bijbrachten; per onderdeel wint de nieuwste wijziging). **Geschiedenis** bewaart op het apparaat (`nexus.offline.history`, hoogstens 200) de rondes die iets verstuurden, binnenhaalden, samenvoegden of mislukten; een gewone ronde zonder nieuws en een herhaalde fout komen er niet in. **Per app** zegt wat volledig, deels of alleen online werkt (`OFFLINE_MODULES` in `packages/core/src/offline.ts`; houd die lijst bij als een app verandert). Geen SQL.

## Rondleiding

Op een nieuw apparaat (nog niet aangemeld, nog geen notities of Agenda) opent NEXUS één keer een **rondleiding**: aanmelden, meldingen toestaan, gsm en horloge koppelen, lesrooster in Profielen. Elke stap heeft een knop en toont ✓ zodra hij in orde is. Bestaande installaties krijgen ze niet vanzelf; starten kan altijd in **Instellingen > Rondleiding**.

## Back-up

In **Instellingen > Back-up** maak je met **Back-up maken** één JSON-bestand met al je gegevens: notities, Agenda (deadlines, afspraken, projecten), herinneringen, bestanden (optioneel), Cijfers, Gewoontes, Leerkaarten, Financiën, Examens, Dagboek, Spaces, Snel vastleggen, Project Hub, Kennis, Study Lab, Gaming Companion, Profielen, flows en het focuslogboek. Met **Back-up terugzetten…** zet je zo'n bestand terug, ook op een ander apparaat of account. Eerst toont NEXUS wat erin zit, dan voegt het samen: per item wint de nieuwste versie en wat alleen op het apparaat staat, blijft; Profielen nemen de instellingen uit de back-up over. Teruggezette items syncen daarna gewoon naar je account. De sleutels van NEXUS Connect en wat je in een studiegroep deelt, gaan er bewust niet in. Het bestand is niet versleuteld: bewaar het veilig. Formaat en controle: `packages/core/src/backup.ts`.

De **automatische back-up** (`apps/web/src/backup/auto.ts`, regels in `packages/core/src/autoBackup.ts`) maakt zo'n bestand zelf, standaard elke week en zonder je bestanden, en zet het in Bestanden als `nexus-auto-backup-JJJJ-MM-DD-UUMM.json`. Zo staat het met een account ook in je opslag. Alleen de nieuwste 2, 4 of 8 blijven staan. De instellingen syncen met Profielen (`ProfilesState.autoBackup`). Welke back-ups er al zijn, ziet elk apparaat in Bestanden; met een account wacht NEXUS daarom op de eerste sync van Bestanden, zodat een nieuw toestel zonder gegevens geen lege back-up maakt. Eén tab doet het (Web Locks), twee minuten na het opstarten en daarna elk halfuur.

## Help

De app **Help** staat in elk profiel, net als Profielen en Instellingen. Ze legt per app in een paar zinnen uit waarvoor die dient, met enkele tips, en je kunt erin zoeken. De teksten staan in `apps/web/src/help/topics.ts`; een nieuwe app bouwt pas als ze daar een uitleg heeft.

## Probleem melden

Loopt een app vast, dan staat onder de foutmelding de knop **Probleem melden**; in **Help > Probleem melden** kan het ook, met een korte beschrijving. Eén klik zet de melding in de tabel `error_reports` van Supabase (migratie `20261029150000_error_reports.sql`): de fout, de versie en build, browser of Windows-app, en de laatste 30 regels van het logboek van NEXUS. Nooit notities, berichten of andere inhoud. Lezen doe je in Supabase onder **Table Editor > error_reports**; een gebruiker ziet alleen zijn eigen meldingen en kan er hoogstens 20 per dag sturen. Niet aangemeld of de tabel ontbreekt nog: dan kan je de melding kopiëren.

## Foundation (blueprint fase 0)

De basis voor de modules uit de *NEXUS Ecosystem Expansion Blueprint*:

- **Event bus** (`packages/core/src/events.ts`, `apps/web/src/events/bus.ts`): één vorm (`NexusEvent`, versie 1) voor wat er in NEXUS gebeurt. Het id is de idempotency key, dus een retry of een tweede tabblad geeft geen dubbel. De laatste 200 blijven op het toestel. Flow-runs en beschikbare updates staan er al op.
- **Schakelaars per module** (`features.ts`): **Instellingen > Nieuwe modules**. Een module die nog niet gebouwd is, kan niet aan; alle andere staan standaard aan, behalve de Developer Hub; uit betekent dat ze helemaal verdwijnt (kill switch). De schakelaars gaan mee met je profielen (veld `features`), dus met een account staan ze op elk toestel hetzelfde; wat je vroeger per toestel koos (`nexus.features`), neemt NEXUS één keer over. Op een eerste sync van een toestel blijven schakelaars van beide kanten bewaard.
- **Wat dit toestel kan** (`capabilities.ts`, `platform/capabilities.ts`): meldingen, web-push, mappen van je pc, inspreken, klembord, Windows-functies en Connect. Modules tonen alleen wat hier werkt.
- **RLS-tests** (`supabase/tests`): CI zet elke migratie op een lege Postgres (`stub.sql` speelt Supabase na) en controleert dat elke tabel RLS heeft, dat een tweede gebruiker niets van de eerste ziet of verwijdert, en dat je zonder aanmelden niets ziet. Lokaal: `supabase/tests/run.sh <database-url>`.

## Spaces (blueprint fase 1)

**Spaces** staat standaard aan (uit te zetten in **Instellingen > Nieuwe modules**). Een Space is een werkruimte binnen een profiel: ze onthoudt welke apps open staan en waar hun vensters staan.

- **Mijn Spaces:** bewaar je huidige vensters als Space, en open, hernoem, dupliceer, archiveer of verwijder er een (verwijderen vraagt eerst bevestiging). Een Space openen zet ook haar profiel aan en vervangt de open vensters; notities en andere gegevens zijn al bewaard.
- **Templates:** Studeren, Examens en Geld en planning zetten de juiste apps meteen naast elkaar.
- **Indeling:** een gewijzigde indeling is een concept tot je **Indeling bewaren** kiest; **Bewaarde indeling terugzetten** maakt het ongedaan. **Netjes naast elkaar zetten** schikt de open vensters.
- **Regels:** gaat een profiel aan (ook via School Mode), dan stelt NEXUS de Space voor die je daar het laatst gebruikte. Het opent ze pas na je klik.

Opslag: `user_settings` met key `spaces` (migratie `20261029170000_spaces.sql`). Per Space wint de nieuwste wijziging. Welke Space open is, wordt per toestel bewaard. Syncen start pas als de module aan staat. Op een gsm beheer je je Spaces, maar openen gebeurt op een groter scherm. Logica: `packages/core/src/spaces.ts`.

**Workspace Studio 2.0:** op het dashboard staat **Indeling aanpassen** (ook zonder Spaces). Daar sleep je een widget naar een andere plek, en sleep je de hoek rechtsonder om hem 1 tot 3 kolommen breed en 1 of 2 rijen hoog te maken. Er zijn ook knoppen voor wie niet sleept. Je kunt widgets verbergen en toevoegen, en met **Gsm** zie je hoe het op een telefoon staat: daar is alles één kolom breed, de hoogte blijft. De indeling hoort bij het actieve profiel (veld `layout` in Profielen) en synct zo naar je andere apparaten; geen SQL nodig. Logica: `packages/core/src/dashboardLayout.ts`, raster in `apps/web/src/profiles/Dashboard.tsx`.

## Universal Inbox (blueprint fase 2)

**Universal Inbox** staat standaard aan (uit te zetten in **Instellingen > Nieuwe modules**). De app **Inbox** verzamelt wat NEXUS meldt, op al je apparaten:

- **Bronnen:** flows, updates en deadlines (een dag vooraf en als ze verstreken zijn).
- **Tabs:** Inbox, Prioriteit (alleen hoog), Gepland (aan het sluimeren) en Archief.
- **Werken met items:** filter op bron, prioriteit, apparaat of ongelezen. Vink items aan om ze samen te markeren als gelezen, te archiveren of te laten sluimeren. Een klik opent de app waar het over gaat.
- **Sluimeren (Inbox 2.0):** over 1 uur, vanavond 19:00, morgen of maandag 08:00, of **Ander moment…** met een eigen datum en uur. Een item komt ongelezen en bovenaan terug, met "terug van sluimeren".
- **Regels per bron (Inbox 2.0):** onderaan kies je per bron Aan, Stil (komt binnen als gelezen, telt niet als nieuw) of Uit, een vaste prioriteit, en of items na 1, 7 of 30 dagen vanzelf naar het archief gaan. De regels syncen mee (`user_settings` sleutel `inbox`). Berichten van andere apps op je gsm komen er nooit in; die blijven end-to-end versleuteld in Meldingen.
- **Bezorgstatus (Inbox 2.0):** per item zie je op welke apparaten het binnenkwam en waar je het las. Een apparaat heet zoals in NEXUS Connect, anders Windows-app, Browser of Gsm (browser). Bezorging telt per apparaat op en verandert niets aan gelezen of gearchiveerd: de database voegt ze samen, ook van een oudere kopie.

Opslag: tabel `inbox_items` (migratie `20261029190000_inbox.sql`), één rij per event-id, dus er komen geen dubbels. Per item wint de nieuwste wijziging: de database negeert een oudere update. Items ouder dan 60 dagen worden opgeruimd, en er blijven er hoogstens 1000. Logica: `packages/core/src/inbox.ts`, web: `apps/web/src/inbox/store.ts`. Apps openen elkaar via `shell/openApp.ts`.

Inbox 2.0 heeft migratie `20261102090000_inbox_v2.sql` nodig (kolom `delivery`, functie `inbox_merge_delivery` en sleutel `inbox`). Zonder die stap synct de Inbox gewoon verder, alleen zonder bezorgstatus en zonder gedeelde regels; de app vraagt dan om de SQL.

## Time Machine (blueprint fase 3)

**Time Machine** staat standaard aan (uit te zetten in **Instellingen > Nieuwe modules**). De app **Time Machine** bewaart herstelpunten van je configuratie: profielen en lesrooster, flows en Spaces. Notities, deadlines en bestanden horen er niet bij; daarvoor is de back-up.

- **Herstelpunten:** vanzelf bij het openen van NEXUS, na een update en 30 seconden na een wijziging (alleen als er echt iets veranderde), of zelf met een naam.
- **Herstellen:** toont eerst per deel wat er verandert, en je kiest welke delen je terugzet. Vooraf komt er een herstelpunt van hoe het nu is. Na het herstel leest NEXUS alles terug; komt een deel niet exact terug, dan gaat alles terug naar hoe het was (rollback) en staat dat in Geschiedenis.
- **Eén onderdeel terugzetten (Time Machine 2.0):** onder elk deel staan de onderdelen die verschillen: een profiel, het schema, het lesrooster, een kalenderlink, de Dagstart, één flow, één Space, of pauze en stille uren. **Terugzetten** zet alleen dat onderdeel zoals toen en laat de rest zoals nu, met dezelfde veiligheid (herstelpunt vooraf, teruglezen, rollback). Geschiedenis toont "alleen …".
- **Bewaarbeleid (Time Machine 2.0):** automatisch aan of uit; **wat automatisch meegaat** (profielen, flows, Spaces; een eigen herstelpunt neemt altijd alles mee); hoeveel automatische herstelpunten blijven (10, 30, 50 of 100; 7, 30, 90 dagen of 1 jaar); **slim uitdunnen** (alles van de laatste dag, daarna één per dag en na een week één per week); en of eigen herstelpunten blijven tot je ze verwijdert of na 90 dagen of 1 jaar opgeruimd worden. Een herstelpunt van net voor een herstel blijft altijd minstens een dag. Een balk toont hoeveel van de ruimte gebruikt is.

Herstelpunten staan alleen op dit toestel (localStorage, hoogstens ongeveer 1,5 MB). Wat je herstelt, gaat via de gewone sync naar je andere toestellen: herstelde items krijgen een nieuwe wijzigingstijd en wat sindsdien bijkwam, wordt verwijderd zoals bij een gewone delete. Er is geen SQL voor nodig. Logica: `packages/core/src/timeMachine.ts`, web: `apps/web/src/timemachine/store.ts`.

## Bridge (blueprint fase 4)

**Bridge** staat standaard aan (uit te zetten in **Instellingen > Nieuwe modules**); het moet aan staan op het toestel dat verstuurt én op het toestel dat ontvangt. Met de app **Bridge** stuur je tekst en links naar je eigen toestellen met NEXUS (browser of Windows-app):

- **Versturen:** plak een link of typ een tekst (hoogstens 4000 tekens), kies een of meer toestellen en hoelang het beschikbaar blijft (1 uur, 1 dag of 7 dagen). Een gsm met web-push krijgt ook een melding, dus het komt aan als NEXUS daar dicht is.
- **Overdrachten:** de status per overdracht: verstuurd, afgeleverd, geopend, geweigerd, verlopen, geannuleerd of mislukt. Je kan annuleren zolang het niet afgeleverd is, en opnieuw proberen. Wat je ontvangt, open je zelf: Link openen (alleen http en https), Kopiëren of Als notitie bewaren. Het verschijnt ook in de Universal Inbox.
- **Apparaten en Toestemmingen:** welke toestellen iets kunnen ontvangen, en welke naar dit toestel mogen sturen.

Alles gaat als een end-to-end versleuteld bericht van NEXUS Connect, dus de server ziet de inhoud nooit. Er is geen SQL voor nodig. Elk toestel bewaart zijn eigen lijst (localStorage `nexus.bridge`); ontvangen inhoud verdwijnt na de vervaltijd. De gsm-app en het horloge (Kotlin, `Protocol.parseBridge` en `Notifier.showTransfer`) tonen een overdracht als melding en melden "afgeleverd" terug; een link opent op de gsm in de browser, en de melding verdwijnt bij de vervaltijd of als de afzender annuleert. Logica: `packages/core/src/bridge.ts`, web: `apps/web/src/bridge/store.ts`, routering in `connect/engine.ts` (`setBridgeHandler`, `sendBridge`).

**Bridge 2.0:** bij Versturen kies je **Tekst of link**, **Bestand** of **Verdergaan**.
- **Bestand** (tot 10 MB): het bestand wordt op het toestel versleuteld met een nieuwe AES-GCM-sleutel per overdracht. De versleutelde versie wacht in je eigen private opslag (bucket `nexus-files`, map `<jouw id>/bridge/`), en de sleutel gaat alleen mee in het versleutelde Connect-bericht. De ontvanger kiest **Opslaan** of **In Bestanden zetten**; daarna verdwijnt het bestand uit de opslag en vergeten beide toestellen de sleutel. Wat niemand ophaalde, ruimt de afzender op na de vervaltijd. Dit gebruikt de opslag van Bestanden: draai eenmalig `supabase/migrations/20261027130000_files.sql` als je dat nog niet deed. Code: `apps/web/src/bridge/files.ts`.
- **Klembord**: **Klembord ophalen** markeert de tekst als klembord. Met **Klembord meteen overnemen** (Toestemmingen) komt die tekst bij ontvangst meteen op het klembord, als NEXUS daar open en actief is.
- **Verdergaan**: kies een open venster of een van je laatste notities. Het andere toestel toont **Verdergaan** en opent dan dezelfde app of notitie (notities komen via je account mee).

Bestanden en Verdergaan gaan alleen naar NEXUS in de browser of de Windows-app; de gsm-app en het horloge krijgen tekst, links en klembord.

## Intelligence (blueprint fase 5)

**Intelligence** staat standaard aan (uit te zetten in **Instellingen > Nieuwe modules**). NEXUS kijkt dan naar je eigen gegevens en doet voorstellen voor een automatisering. Er gebeurt niets voor je op **Goedkeuren** drukt.

- **Drie regels:** *School* (je hebt op minstens twee dagen les, maar School Mode staat niet op een schema: een flow die School Mode 15 minuten voor de eerste les aanzet), *Deadlines* (je hebt deadlines binnen 7 dagen en geen flow die je waarschuwt: een seintje een dag op voorhand) en *Updates* (in de Windows-app: een avondvenster van 18:00 tot 23:00 om updates te installeren).
- **Voorstellen:** elk voorstel toont **Waarom**, **Gebruikte gegevens** (alleen dagen, uren en aantallen, nooit titels of inhoud) en **Wat goedkeuren doet**. Met **Aanpassen** wijzig je dagen, uur of tijd op voorhand. **Goedkeuren** maakt er een gewone flow van in Flow Studio (en zet Flow Studio aan als die uit stond).
- **Geen spam:** hoogstens één nieuw voorstel per uur. **Later** verbergt het een dag, **Weigeren** houdt die regel 14 dagen stil en hetzelfde voorstel komt nooit terug. Een voorstel waar je een week niets mee doet, verloopt. Een voorstel verdwijnt vanzelf als je het zelf al geregeld hebt.
- **Automatiseringen, Geschiedenis en Privacy:** regels aan- of uitzetten, de flows die uit een voorstel kwamen, wat je eerder koos, en je keuzes vergeten.

De regels draaien op het toestel, zonder AI en zonder server; alles staat in localStorage `nexus.intelligence`, dus er is geen SQL voor nodig. Logica: `packages/core/src/intelligence.ts`, web: `apps/web/src/intelligence/store.ts`, app: `apps/web/src/apps/Intelligence.tsx`.

**Intelligence 2.0:** in **NEXUS AI** opent de knop **Wat NEXUS AI mag zien** een lijst per module (Notities, Agenda en lesrooster, Herinneringen, Gewoontes, Cijfers, Focustijd, Financiën, Apparaten, Thema). Een module die uitstaat gaat niet mee: de app stuurt de acties ervan niet naar `/api/ai` (de server neemt alleen de namen in `tools` over; zonder lijst, zoals bij oudere apps, blijft alles beschikbaar), een poging ervan wordt tegengehouden zonder iets te lezen, en het Weekoverzicht en het geldadvies laten die gegevens weg. Na een wijziging begint een nieuw gesprek. Daar zie je ook welke acties "altijd toegestaan" zijn, met **Weer vragen** per actie. De **Geschiedenis van goedkeuringen** (ook op het tabblad Geschiedenis van Intelligence) toont elk antwoord op een toestemmingskaart van NEXUS AI en elk goedgekeurd, geweigerd, uitgesteld of verlopen voorstel van Intelligence, met filters. Beide blijven op het apparaat (localStorage `nexus.ai.context` en `nexus.ai.approvals`, de laatste 300); geen SQL nodig. Logica: `packages/core/src/aiContext.ts`, web: `apps/web/src/ai/context.ts` en `apps/web/src/ai/AiPrivacy.tsx`.

## Developer Hub (blueprint fase 6)

Zet **Developer Hub** aan in **Instellingen > Nieuwe modules**. Daarmee bouw je je eigen widgets voor het dashboard:

- **Projecten:** een manifest (`id`, `name`, `version`, `description`, `permissions`) en de code. Je begint met een voorbeeldproject dat je deadlines van deze week telt. Wijzigingen worden meteen bewaard.
- **SDK:** de methodes die een widget kan aanroepen met `await nexus.call('…')`: `agenda.deadlines`, `notes.recent` (alleen titels), `profile.active` en `notify` (een melding in de Inbox, hoogstens drie per minuut). Elke methode vraagt een permissie uit het manifest.
- **Sandbox:** de code draait in een afgeschermd venster (`iframe` met `sandbox="allow-scripts"`, zonder same-origin, en een eigen content policy `default-src 'none'`). Ze heeft dus geen netwerk, geen opslag, geen sessie of Supabase-token en geen toegang tot NEXUS. Alles loopt via de permission broker (`devhub/broker.ts`), die elke aanroep nakijkt en logt. Je kan permissies uitzetten om te zien wat er gebeurt als ze geweigerd worden.
- **Reviews:** de review kijkt het manifest, de grootte, de SDK-aanroepen, verboden code (netwerk, `eval`, opslag, `parent`), ongebruikte permissies en de versie na. Pas als alles klopt, publiceer je een versie. Installeren toont eerst een venster met de permissies; terugdraaien naar een vorige versie of de widget van het dashboard halen kan altijd.

Geïnstalleerde widgets staan onderaan het dashboard, elk in een eigen sandbox. Alles blijft op het toestel (localStorage `nexus.devhub`): er is geen SQL voor nodig en er komen geen externe extensies of uploads, zoals de blueprint voor de eerste versie vraagt. De Windows-app laat geen scripts toe in zo'n afgeschermd venster, dus widgets draaien in de browser en als web-app. Logica: `packages/core/src/extensions.ts`, web: `apps/web/src/devhub/`, app: `apps/web/src/apps/DeveloperHub.tsx`.

## Hardening (blueprint fase 7)

- **Rooktests in een echte browser** (`apps/web/e2e`, Playwright), als computer (1366×860) en als gsm (Pixel 7). Ze draaien in CI als job `smoke`:
  - elke app opent zonder fout, met alle modules aan, in het lichte (Focus) en het donkere (Pulse) thema;
  - toegankelijkheid met axe (WCAG 2 A en AA) op het dashboard en in elke app: geen ernstige of kritieke fouten;
  - offline: NEXUS start zonder internet uit de service worker, toont "Offline." en bewaart een nieuwe notitie;
  - de scenario's uit de blueprint: School-profiel, Space, flow en Inbox, en in Time Machine herstellen en dat herstel weer ongedaan maken.
- **Offline-melding** in beide schermen (`shell/OfflineBanner.tsx`), ook voor schermlezers.
- **Flow Studio naar Inbox:** ook een flow die je met **Uitvoeren** start, komt in de Inbox (eerder alleen de geplande).
- **Spaces:** een Space die je bewaart uit je open vensters telt als gebruikt. Verlaat je het profiel en kom je terug, dan biedt NEXUS die Space weer aan.

De Windows-app en de gsm-app hebben eigen builds in CI (`desktop.yml`, `android.yml`); hun rooktest blijft met de hand op een toestel.

## Wat werkt

- Bureaublad met startmenu (met zoeken), taakbalk, klok en app-iconen.
- Vensters verplaatsen, vergroten, minimaliseren, maximaliseren (dubbelklik op de titelbalk) en sluiten.
- Onder 768px breed: appgrid, apps op volledig scherm, onderste navigatie en de Android-terugknop.
- Notities in een lokale database, offline bruikbaar, gesynchroniseerd tussen tabbladen en (met een account) tussen apparaten.
- Aanmelden met e-mail en wachtwoord ("Wachtwoord vergeten?" stuurt een eenmalige link, daarna kies je een nieuw wachtwoord), sync-status in de taakbalk en de Account-app.
- Apparaten: gekoppelde apparaten met code, testmelding, naam wijzigen en intrekken.
- Meldingen: wat je gsm doorstuurt, met filter per app, zoeken en een systeemmelding als NEXUS op de achtergrond staat.
- Android companion: meldingstoegang, keuze per app, pauzeknop en een logboek zonder inhoud.
- Focus- en Pulse-thema als design tokens, direct wisselbaar en onthouden.
- PWA-manifest, iconen en service worker met offline fallback.

- Windows-app met systeemvak, Windows-meldingen en starten met Windows.
- Van NEXUS naar gsm en horloge: in Apparaten stuur je een melding naar je gsm. De companion houdt een live verbinding open zolang hij meldingstoegang heeft, toont de melding als Android-melding, en de horloge-app (OHealth) zet ze door naar je OnePlus Watch.

- NEXUS AI met acties die je toestemming vragen, herinneringen naar pc, gsm en horloge, en een ontwikkelaarsmodus.
- Web-push: meldingen op een gsm met NEXUS in Chrome, ook als NEXUS daar gesloten is.
- NEXUS Life: agenda met lessen, deadlines, afspraken en projecten, offline en gesynct, met meldingen vooraf.
- Bestanden: eigen bestanden op al je apparaten, mappen van je pc, en AI-samenvattingen met feedback.
- Profielen wissel je in de app Profielen.
- Studieplanner: focustimer, examenplanner en studieblokken voor je deadlines en examens.

Nog niet klaar: een eigen Wear OS-app, en deadlines toevoegen via NEXUS AI.
