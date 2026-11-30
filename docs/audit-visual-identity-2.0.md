# Audit Visual Identity 2.0

Controle van wat er van het masterplan (`docs/visual-identity-2.0.md`, hoofdstuk 13) gebouwd is, op `main` na #238 (commit `1d5f1a8`), 30 november 2026. Tijdens de audit is geen code veranderd.

**Onafhankelijkheid.** Deze audit is niet volledig onafhankelijk. Dezelfde assistent bouwde fase 1 (#233, #236), fase 2 (#235) en fase 5 (#237, #238). Fase 3 en 4 (taakbalk, Startmenu, vensters, dashboard: #228–#232, #234) komen uit een andere sessie. Weeg de bevindingen over fase 1, 2 en 5 daarom met wat extra scepsis.

## 1. Samenvatting

Visual Identity 2.0 staat stevig. Typecheck, alle 1113 unit-tests en de build slagen, en CI op `main` is groen, ook de Playwright-rooktest met axe. Een eigen axe-run (WCAG 2.0/2.1/2.2 AA) op het bureaublad vond geen overtredingen in Focus en Pulse, op desktop en gsm. Er waren geen paginafouten of consolefouten op de drie schermbreedtes en de twee gsm-breedtes. De gsm scrolt niet horizontaal. Met verminderde beweging staat de printplaat stil.

Er zijn geen kritieke of hoge bevindingen. Er zijn vier middelgrote:

- Het Startmenu geeft de focus niet terug na Escape.
- Op de gsm zijn tikdoelen 20 px hoog, terwijl de eigen regel 40–44 px vraagt.
- In Pulse lopen de sporen zichtbaar door de tegels heen, ook onder tekst.
- Het dashboard laat veel lege ruimte als er weinig gepland is.

Daarnaast zijn er zes kleine punten. Eén ervan gaat over een gat in de bewaker van het designsysteem.

**Oordeel: klaar, met punten.**

## 2. Bevindingen

| # | Ernst | Onderwerp |
|---|---|---|
| M1 | Middel | Focus verdwijnt na Escape in het Startmenu |
| M2 | Middel | Tikdoelen op de gsm te klein |
| M3 | Middel | Printplaat zichtbaar door tegels in Pulse |
| M4 | Middel | Lege ruimte op het dashboard |
| L1 | Laag | Bewaker `werkbank.test.ts` mist `border-l-*` en enkele kleuren |
| L2 | Laag | Agenda gebruikt paletkleuren voor deadline en herinnering |
| L3 | Laag | Snelkoppelingen: tweede rij half afgesneden |
| L4 | Laag | Startknop zonder `aria-haspopup` |
| L5 | Laag | Tabs in de Agenda op de gsm afgesneden zonder hint |
| L6 | Laag | Themakleuren dubbel als hex |

### M1. Focus verdwijnt na Escape in het Startmenu (middel)

- **Bewijs.** Met het toetsenbord werkt het zo:
  1. Focus op Start, Enter. De focus gaat naar "Zoek apps" (goed).
  2. Pijl omlaag. De focus gaat naar "Notities (favoriet)" (goed).
  3. Escape. De focus staat op `BODY`.

  Wie daarna op Enter drukt, doet niets. Gemeten met Playwright (`/tmp/kbd.mjs`).
- **Waar.** `apps/web/src/desktop/StartMenu.tsx:48` roept alleen `onClose()` aan.
- **Impact.** Wie met het toetsenbord werkt, verliest zijn plaats en moet opnieuw door de pagina tabben. Dit valt onder WCAG 2.4.3, focusvolgorde.
- **Oplossing.** Zet bij het sluiten (Escape, of klik buiten het menu terwijl de focus in het menu stond) de focus terug op de Startknop, bijvoorbeeld met een ref uit `Taskbar.tsx`. Voeg een componenttest toe die na Escape `document.activeElement` controleert.

### M2. Tikdoelen op de gsm te klein (middel)

- **Bewijs.** Op 360 en 412 px breed zijn alle tekstlinks op het dashboard 20 px hoog. Het gaat om "Agenda openen", "Lesrooster invullen", "Notities openen", "KlasHub openen" en de AI-voorstellen. De dagknoppen in "Agenda deze week" zijn ook 20 px hoog, en "Notitie bewaren" is 28 px. Gemeten met `getBoundingClientRect` (`/tmp/phone.mjs`).
- **Waar.** `apps/web/src/profiles/Dashboard.tsx:249` (`linkButton`) en de knoppen van de weekwidget.
- **Impact.** Axe keurt dit goed, want WCAG 2.5.8 sluit inline links uit. De eigen regel in `nexus-design-system` vraagt wel 40–44 px op de gsm. Dat zijn de knoppen die je op de gsm het vaakst aantikt.
- **Oplossing.** Geef `linkButton` op de gsm een groter tikvlak met `py-2.5` en `-my-2.5` (of `min-h-10 inline-flex items-center`), zodat de lay-out niet verschuift. Maak in de weekwidget de hele dagkaart de knop.

### M3. Printplaat zichtbaar door tegels in Pulse (middel)

- **Bewijs.** In `desk-pulse-1920.png` lopen sporen door de tegels Notities, AI Study, KlasHub en Snelkoppelingen. Eén spoor loopt vlak onder de tekst "Maak een studieplanning voor mijn deadlines". De lijnen zijn scherp, hoewel Pulse `--nx-blur: 12px` instelt. Waarom de vervaging hier niet zichtbaar is, heb ik niet vastgesteld.
- **Waar.** `apps/web/src/index.css`: `.nx-tile-quiet` met `--nx-quiet: 74%` in Pulse, plus `desktop/CircuitFlow.tsx`.
- **Impact.** Het masterplan wil de sporen achter de inhoud. Door de tegels heen maken ze de tekst onrustiger en trekken ze de aandacht weg van de inhoud.
- **Oplossing.** Kies eerst de goedkoopste: zet `--nx-quiet` in Pulse op ongeveer 90%. Een alternatief is dat `CircuitFlow` de rechthoeken van de tegels vermijdt bij het leggen van de sporen. Daarna controleer je de screenshots opnieuw.

### M4. Lege ruimte op het dashboard (middel)

- **Bewijs.**
  - Op 1920 px is "Niets gepland vandaag" een band van 160 px met één regel tekst.
  - "Deadlines en afspraken" is een groot vlak met "Niets gepland.".
  - De tegel Notities is een hoge, lege kolom.
  - Op de gsm toont "Agenda deze week" twee dagen in kaarten van ongeveer 250 px hoog, die leeg zijn.
- **Waar.** `apps/web/src/profiles/Dashboard.tsx` (hero en weekwidget) en `packages/core/src/dashboardLayout.ts` (vaste rijhoogtes).
- **Impact.** Een nieuw of rustig account ziet vooral lege vlakken. Het scherm voelt daardoor onaf, en op de gsm moet je ver scrollen om iets te vinden.
- **Oplossing.** Laat de hero krimpen als er niets gepland is. Toon de weekwidget op de gsm als een compacte lijst of een horizontale strook. Bekijk of lege tegels in `dashboardLayout` een lagere rij krijgen.

### L1. Bewaker mist `border-l-*` en enkele kleuren (laag)

- **Bewijs.** `flows/FlowCanvas.tsx:33-35` gebruikt `border-l-sky-500`, `border-l-amber-500` en `border-l-emerald-500`, en de test slaagt toch. De regex in `apps/web/src/werkbank.test.ts` kent alleen `border-<kleur>`. Ook `teal`, `violet`, `pink`, `slate` en `gray` ontbreken.
- **Oplossing.** Gebruik als patroon `(?:bg|text|border(?:-[trblxy])?|ring|fill|stroke)-(?:…|teal|violet|pink|slate|gray|zinc)-\d{2,3}`. Zet FlowCanvas over op `border-l-nx-info`, `border-l-nx-warning` en `border-l-nx-success`.

### L2. Agenda: paletkleuren buiten de kalenderkleuren (laag)

- **Bewijs.** `apps/Agenda.tsx:336-337` kleurt deadlines met `border-l-red-500` en herinneringen met `border-l-amber-500`. Dat zijn geen kalenderkleuren die de gebruiker kiest. Ze glippen erdoor omdat het hele bestand is vrijgesteld.
- **Oplossing.** Gebruik `border-l-nx-danger` en `border-l-nx-warning`. Verplaats de kalenderkleuren (`DOT` en `EDGE`) naar een eigen bestand, en stel alleen dat bestand vrij.

### L3. Snelkoppelingen: tweede rij half afgesneden (laag)

- **Bewijs.** Op 1920 px valt de tweede rij iconen mid-label weg ("Accou…", "Over NEXUS"). De lijst scrolt binnen de kaart (`Dashboard.tsx:956`), maar niets wijst daarop.
- **Oplossing.** Kies één van twee: een hoogte in hele rijen, of een vervaging onderaan met `mask-image` als er meer is.

### L4. Startknop zonder `aria-haspopup` (laag)

- **Waar.** `desktop/Taskbar.tsx:37`. De knop heeft `aria-expanded`, maar geen `aria-haspopup="menu"` en geen `aria-controls`.
- **Oplossing.** Voeg beide toe. Een schermlezer meldt dan dat de knop een menu opent.

### L5. Agenda-tabs op de gsm zonder scrollhint (laag)

- **Bewijs.** Op 360 px breed wordt "Projecten" afgesneden, en "Dagstart" en "Week" zijn onzichtbaar (`phone-focus-360-agenda.png`).
- **Oplossing.** Zet een vervaging aan de rechterrand, of scroll de actieve tab in beeld.

### L6. Themakleuren dubbel als hex (laag)

- **Waar.** `theme/ThemeContext.tsx:8` (theme-color, terecht) en `apps/Marketplace.tsx:83` herhalen `#0c1310` en `#e5e9e5` uit `index.css`.
- **Oplossing.** Laat Marketplace `THEME_COLORS` importeren, zodat een kleurwijziging maar op één plaats gebeurt.

## 3. Visuele beoordeling (echt bekeken)

**Desktop:** 1920×1080, 1366×768 en 1024×700, in Focus en Pulse. Bekeken met het bureaublad, het open Startmenu, en twee vensters (Notities, dan Agenda).

- Taakbalk:
  - Rustig.
  - Het actieve venster heeft een koperen of groene lijn met een soldeerpunt.
  - Bij 1024 px loopt niets over.
- Startmenu:
  - Duidelijke groepen (Favorieten, Alle apps 43).
  - Zoekveld met focusring.
  - Op 1024 px loopt de lijst door met scrollen. Goed.
- Vensters:
  - Het actieve venster heeft een accentrand.
  - De kop van de Agenda staat netjes op één lijn: titel links, knoppen rechts.
  - De weekkaarten passen in 7 kolommen op 1366 px en worden een lijst op 1024 px.
- Dashboard: zie M3, M4 en L3.
- Contrast: geen problemen gezien. Axe bevestigt dat.

**Gsm:** 360×860 en 412×860, in Focus en Pulse, met het startscherm en de Agenda.

- De kop "Je week" met de knoppen werkt na #238.
- De printplaat is gedempt en stoort niet.
- Er is geen horizontale scroll.
- Zie M2, M4 en L5.

**Niet bekeken:**

- Andere apps dan Notities en Agenda.
- Instellingen.
- De Windows-app (Tauri).
- Het horloge.
- Een account met veel gegevens: alle screenshots tonen een leeg account.

## 4. Uitgevoerde commando's en resultaten

| Commando | Resultaat |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test` | exit 0. Web: 142 bestanden, 501 tests geslaagd. Core: 106 bestanden, 612 tests geslaagd. |
| `npm run build` | exit 0. Entry `main-*.js` is 229,39 kB (gzip 72,79 kB). |
| `npx playwright test -c /tmp/pw.local.config.ts` (lokaal, preview op 4180) | 7 geslaagd, 3 overgeslagen, 2 gefaald. De 2 fouten zijn `apps.e2e.ts` (focus en pulse) door de time-out van 120 s. Dat is bekend in deze sandbox en gebeurt ook op eerdere commits. |
| `gh run list --branch main` | CI op `1d5f1a8` geslaagd, met de Playwright-rooktest en axe op alle apps. "Windows- en Linux-app" en "Pakketbron" zijn ook geslaagd. |
| Playwright-screenshots (`/tmp/audit/*.png`) | Geen paginafouten of consolefouten op 3 desktopbreedtes en 2 gsm-breedtes. Op desktop draaien 6 animaties. |
| Verminderde beweging (1366) | 0 pulsen, 6 sporen, 0 animaties |
| Axe-core (wcag2a, wcag2aa, wcag22aa) op het bureaublad | 0 overtredingen in Focus en Pulse, op 1366 en 360 |
| Toetsenbordtest Startmenu (`/tmp/kbd.mjs`) | Na Escape staat de focus op `BODY` (M1) |
| `grep transition-all`, paletklassen, hex | Geen `transition-all`. Paletkleuren alleen in `Agenda.tsx` en `FlowCanvas.tsx` (L1, L2). Hex in Marketplace, ThemeContext en SandboxFrame (L6; SandboxFrame is een sandbox en dus terecht). |

Dit komt uit eerdere metingen in dezelfde reeks:

- De printplaat kost de hoofdthread verwaarloosbaar weinig.
- Het contrast van de statustokens is 4,4–6,4:1 in Focus en 6,1–10,9:1 in Pulse.

## 5. Niet geverifieerd en beperkingen

- De lokale e2e-rooktest haalt de 120 s niet. Voor die test steun ik op CI.
- Alle screenshots tonen een leeg account. Lange lijsten, volle agenda's en lange titels zijn niet getest.
- Ik heb niet live getest met een schermlezer. Wat ik over toegankelijkheid zeg, steunt op axe en de toetsenbordtest.
- De Windows-app, de Linux-distro, het horloge en de Android-companion zijn niet bekeken.
- Ik heb de oorzaak van de scherpe sporen achter de vervaging (M3) niet vastgesteld.
- Ik heb geen prestatieprofiel op een trage gsm gemaakt. Wel bleef de entry-chunk gelijk aan wat eerder gemeten werd.

## 6. Prioriteiten

1. **M1**, focus terug na Escape. Klein, en het helpt meteen wie met het toetsenbord werkt.
2. **M2**, tikdoelen op de gsm. Dat is het meest gebruikte scherm.
3. **L1 en L2**, de bewaker dichten en de kleuren omzetten. Zo sluipen er geen paletkleuren meer binnen.
4. **M3**, de dekking van de tegels in Pulse.
5. **M4**, lege staten op het dashboard. Dit vraagt een ontwerpkeuze, dus eerst een keuzekaart.
6. **L3–L6**, bij gelegenheid.

## 7. Oordeel

**Klaar, met punten.** Er is niets dat NEXUS kapotmaakt of onbruikbaar maakt. M1 en M2 zijn kleine fixes en verdienen voorrang.
