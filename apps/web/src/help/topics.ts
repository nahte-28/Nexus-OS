import type { AppId } from '@nexus/core'

export interface HelpTopic {
  /** One sentence on what the app is for. */
  summary: string
  /** Short how-tos, one per line. */
  tips: string[]
}

/** An explanation for every app; the type makes a new app fail to build until it has one. */
export const HELP: Record<AppId, HelpTopic> = {
  agenda: {
    summary: 'Je deadlines, projecten en afspraken op één plek, met een overzicht van wat eraan komt.',
    tips: [
      'Met Integratie (Instellingen › Apps aan/uit) zie je onder een deadline of project wat erbij hoort, en opent een aangetikte melding meteen de juiste deadline.',
      'Overzicht toont wat vandaag en deze week op je wacht, als lijst of als rooster per week met elke agenda in haar kleur.',
      'Een deadline kan een melding sturen naar je gsm en horloge, ook als je pc uit staat.',
      'Een afspraak kan elke dag, week, maand of jaar terugkomen; één keer overslaan kan in Overzicht.',
      'Overlapt een afspraak met een les of een andere afspraak, dan zie je dat meteen.',
      'Bij een afspraak tik je op Vrienden uitnodigen. Wie aanvaardt, krijgt ze in zijn eigen Agenda, en verander of verwijder je de afspraak, dan verandert ze bij hem mee. Een herhaalde afspraak kan je niet delen.',
      'Zoek een vrij moment (bij Vrienden uitnodigen): kies een of meer vrienden, en NEXUS toont momenten in de komende week waarop jullie allemaal vrij zijn, tussen 9 en 22 uur. Tik er een aan om je afspraak daarheen te verzetten. Vrienden zien alleen wanneer je bezet bent (lessen, afspraken en gekoppelde agenda\'s), nooit wat. Zet het vinkje uit als je dat niet wil.',
      'Inplannen bij een deadline: kies hoeveel tijd je nodig hebt, en NEXUS zoekt vrije momenten voor de deadline, rond je lessen, afspraken en gekoppelde agenda\'s, in je studietijden uit Studie › Planning. Met In Agenda zetten komen ze erin als "Werken aan: …", met een melding op je gsm. Je kan het ook aan NEXUS AI vragen, bv. "plan 2 uur in voor mijn verslag".',
      'Dagstart stuurt elke ochtend een kort overzicht; Week maakt op zondag een terugblik.',
    ],
  },
  study: {
    summary: 'Focustimer, studieplanner, examenplanner en je studiegroep.',
    tips: [
      'Focus start een pomodoro van 25 minuten; je horloge kan er ook een starten.',
      'De planner verdeelt je deadlines over vrije momenten rond je lessen en afspraken.',
      'Blok: maak een blokschema tot je laatste examen. Kies wanneer je blok begint, hoe lang je per dag studeert en je rustdagen; de dag voor elk examen is herhaling van dat vak.',
      'Groep: maak een studiegroep en deel de uitnodigingscode, dan zien jullie elkaars deadlines, examens en studietijd, en delen jullie groepsdeadlines.',
      'Samen: start een focussessie of doe mee met die van je vrienden en teams. Iedereen ziet dezelfde timer en wie meedoet; elk blok dat je afmaakt, komt in je focuslog.',
      'Open sessies staan ook op je horloge, onder Samen studeren. Doe daar mee of verlaat ze; zit je in een sessie, dan trilt het horloge bij elke wissel tussen focus en pauze. NEXUS moet daarvoor open en aangemeld zijn op je pc of gsm.',
      'Bij een groepsdeadline zet je met 💬 een opmerking; typ @ om iemand van de groep te vermelden.',
    ],
  },
  grades: {
    summary: 'Hou je cijfers per vak bij en zie je gemiddelde.',
    tips: ['Voeg per vak toetsen toe met hun gewicht.', 'Open een vak en kijk bij "Wat moet ik halen?" welk punt je minstens nodig hebt op je volgende examen.', 'Je cijfers synchroniseren tussen je apparaten als je aangemeld bent.'],
  },
  habits: {
    summary: 'Gewoontes die je elke dag of week wilt doen, met een reeks en een herinnering.',
    tips: ['Vink een gewoonte af in de app of op je horloge.', 'Een herinnering komt ook op je gsm als NEXUS op je pc dicht is.'],
  },
  journal: {
    summary: 'Een kort dagboek per dag, met je stemming.',
    tips: ['Schrijf een paar zinnen per dag; oudere dagen vind je terug in de lijst.', 'Je dagboek is alleen voor jou; andere accounts kunnen het nooit lezen.'],
  },
  flashcards: {
    summary: 'Leerkaarten die terugkomen net voor je ze zou vergeten.',
    tips: ['Maak een stapel per vak en voeg kaarten toe, of laat NEXUS AI ze maken uit een notitie.', 'Herhaal elke dag de kaarten die klaarstaan; hoe goed je ze kende bepaalt wanneer ze terugkomen.', 'Duel: open een stapel en tik op Daag een vriend uit. NEXUS maakt van hoogstens 10 kaarten meerkeuzevragen, jullie beantwoorden dezelfde vragen en wie de meeste juist heeft, wint. De juiste antwoorden zie je pas na je eigen beurt. Een stapel heeft daarvoor minstens 4 kaarten met verschillende antwoorden nodig.'],
  },
  insights: {
    summary: 'Grafieken van je week: focustijd, afgeronde deadlines, gewoontes en meer.',
    tips: ['Alles wordt op je toestel berekend uit je eigen gegevens.'],
  },
  finance: {
    summary: 'Je inkomsten, uitgaven, budgetten, spaardoelen en abonnementen.',
    tips: [
      'Met Integratie (Instellingen › Apps aan/uit) toont het tabblad Kalender je abonnementen en vaste bedragen per dag van de maand.',
      'Importeer een CSV van je bank om uitgaven niet met de hand te moeten typen.',
      'Vaste bedragen worden elke maand vanzelf geboekt.',
      'Delen houdt bij wat je met vrienden deelt en wie nog moet betalen.',
    ],
  },
  files: {
    summary: 'Je eigen bestanden in NEXUS, en mappen van je pc.',
    tips: ['Bestanden die je uploadt staan in je account en zijn op elk apparaat te openen.', 'Een map van je pc koppelen kan in Chrome en Edge.', 'Met de module Vault: tags, verzamelingen, koppelingen naar projecten en notities, versies, een prullenbak van 30 dagen en deellinks die vervallen (bij Details).'],
  },
  notes: {
    summary: 'Notities die offline werken en synchroniseren zodra je online bent.',
    tips: ['Snelle notitie: Alt+N, of de knop op je gsm, ook met inspreken.', 'Zoek in al je notities met Ctrl+K.', 'Met Delen geef je een vriend of een team toegang tot een notitie, om te lezen of om mee te bewerken. Wat anderen met jou deelden, staat onder Gedeeld met mij en werkt alleen met internet.'],
  },
  notifications: {
    summary: 'De meldingen van je gsm op je pc, en omgekeerd.',
    tips: ['Koppel eerst je gsm in Apparaten.', 'Meldingen zijn end-to-end versleuteld: de server kan ze niet lezen.'],
  },
  assistant: {
    summary: 'NEXUS AI: vraag iets, laat een samenvatting maken of laat een deadline of herinnering plannen.',
    tips: [
      'Bij Eigen sleutel zet je je eigen sleutel van Anthropic (console.anthropic.com). Dan gebruik je NEXUS AI op je eigen account en betaal je je eigen gebruik; de sleutel blijft versleuteld op dit apparaat en gaat niet mee met syncen.',
      'Je kunt NEXUS AI ook met Nemotron van NVIDIA laten praten: kies het bij Eigen sleutel en zet je eigen NVIDIA-sleutel (build.nvidia.com). Wat NEXUS AI dan leest gaat naar NVIDIA in plaats van Anthropic.',
      'Elke actie vraagt eerst je toestemming voor ze gebeurt.',
      'NEXUS AI werkt alleen als je aangemeld bent met een toegelaten account.',
      'Met Wat NEXUS AI mag zien zet je per module uit wat de AI mag lezen of veranderen, en zie je elke goedkeuring terug.',
      'De koperen kern bovenaan toont wat NEXUS AI doet: rustig als hij wacht, draaiende sporen als hij nadenkt, een kloppend hart als hij voorleest, en een hart dat meegroeit met je stem als hij luistert.',
      'Met Ctrl+Alt+Spatie praat je tegen NEXUS AI: hij opent en luistert meteen. Als je even stil bent (of nog eens drukt), stuurt hij je vraag. In de Windows- en Linux-app werkt dat ook vanuit elk ander programma. Zet eerst spraak aan bij Wat NEXUS AI mag zien.',
      'Zet "Hey NEXUS" zeggen aan bij Wat NEXUS AI mag zien › Spraak. Zolang NEXUS open en zichtbaar is, luistert een klein spraakmodel op je toestel naar die twee woorden; daarna luistert NEXUS AI naar je vraag. Het microfoontje bovenaan of in de taakbalk toont dat het aanstaat; klik erop om het uit te zetten. Met het scherm uit of NEXUS op de achtergrond luistert het niet.',
      'Dicteren in elke app (Windows-app): druk Ctrl+Alt+D in eender welk programma, je hoort een piepje en praat. Druk nog eens: Whisper schrijft het uit op je eigen pc, laat "euh" weg en NEXUS typt de tekst waar je cursor staat. Je klembord blijft onaangeroerd. Kies daarvoor Whisper bij Spraak.',
      'NEXUS AI onthoudt wat je hem vraagt te onthouden ("onthoud dat…"). Alles wat hij onthoudt, zie en wis je bij Wat NEXUS AI mag zien.',
      'In de Windows- en Linux-app kan NEXUS AI ook je pc bedienen: programma\'s starten, bestanden zoeken en openen, het volume en je vensters regelen. Zet daarvoor "Je pc" aan bij Wat NEXUS AI mag zien. Programma\'s en scripts openen als bestand doet hij nooit.',
    ],
  },
  reminders: {
    summary: 'Herinneringen op een vast tijdstip, ook naar je gsm en horloge.',
    tips: ['Een herinnering werkt offline op je pc.', 'Met de gsm-app of webmeldingen komt ze ook als je pc uit staat.'],
  },
  devices: {
    summary: 'NEXUS Connect: koppel je gsm, horloge en pc.',
    tips: [
      'Koppelen gaat met een code die je op het andere toestel invult.',
      'Op je horloge staat bovenaan Vandaag: je lessen en afspraken van vandaag, je gewoontes om af te vinken en hoe je doelen ervoor staan.',
      'Zonder gsm-app kan je in Chrome op je gsm webmeldingen aanzetten.',
      'Een webmelding van een deadline heeft de knoppen Klaar en Later: Klaar vinkt de deadline af, Later toont de melding over een uur opnieuw.',
      'Met webmeldingen aan komen ook privéberichten en de teamchat op je gsm en horloge, met de snelle antwoorden Oké 👍 en Ik reageer straks. Onder Berichten kies je welke.',
      'De apps voor Windows, Linux, je gsm en je horloge, met uitleg om te installeren, staan op /download. Die link kun je ook naar anderen sturen.',
    ],
  },
  account: {
    summary: 'Aanmelden, synchroniseren en de controle van de database.',
    tips: [
      'Over jou: je naam, wat je doet en waar. Kies je "Ik werk" of "Iets anders", dan wordt het profiel School het profiel Werk, zonder schoolapps; met "Ik studeer" komen die terug.',
      'Wachtwoord vergeten? Je krijgt een eenmalige link per mail en kiest daarna een nieuw wachtwoord hier.',
      'Database-check toont welke SQL-stappen in Supabase nog ontbreken, met de SQL om te kopiëren.',
    ],
  },
  klashub: {
    summary: 'Opent KlasHub, de studiehub van de klas, op zijn eigen site.',
    tips: ['KlasHub heeft zijn eigen account; je meldt je daar apart aan.'],
  },
  flows: {
    summary: 'Flow Studio (beta): laat NEXUS iets doen als iets gebeurt, zoals een melding bij een bijna volle budgetpot.',
    tips: ['Begin met een sjabloon en test met een proefrun voor je de flow aanzet.', 'In de Bouwer kies je Lijst of Canvas; op het canvas sleep je blokken erbij, van plaats of naar de prullenbak.', 'Een flow kan ook iets aanmaken: een notitie, een herinnering (over zoveel minuten) of een deadline (over zoveel dagen). In de titel vult {titel} de naam van de deadline of het item in dat de flow startte.', 'Met Wachten zet je tijd tussen twee acties; onder Betrouwbaarheid kies je nieuwe pogingen en een time-out, onder Versies zet je een vorige versie terug.', 'Flows draaien zolang NEXUS ergens openstaat. Een flow op een vast tijdstip die een profiel kiest, loopt met de SQL voor flows op de server ook als alles dicht is, en volgt dan ook je lesrooster.'],
  },
  profiles: {
    summary: 'Profielen (School, Persoonlijk, Gaming, Developer) bepalen welke apps en welk thema je ziet.',
    tips: [
      'School Mode zet het profiel School vanzelf aan tijdens je lesuren. Onder Automatisch kan het ook volgens je lesrooster: het profiel wisselt wanneer een les begint.',
      'Overzicht zegt waarom een profiel actief is, en Geschiedenis toont elke wissel met de reden.',
      'Je apps staan op je bureaublad, onder de titel, in groepen: School, Planning, Samen, Persoonlijk en Systeem. Ook het NEXUS-teken links in de taakbalk (Start) toont al je apps. De volgorde die je bij Apps & widgets kiest, geldt binnen elke groep.',
      'Bij Apps & widgets kies je per profiel welke apps je ziet, ook de extra apps zoals Darts of Teams. Vink je er een uit, dan is ze alleen in dat profiel weg.',
      'Je profielen zijn op al je apparaten dezelfde.',
      'Met Indeling aanpassen op het dashboard sleep en vergroot je de widgets van je profiel, met een voorbeeld op de gsm.',
    ],
  },
  settings: {
    summary: 'Thema, meldingen, back-up, de rondleiding en welke apps je ziet.',
    tips: ['Apps aan/uit: zet uit wat je niet gebruikt. De app verdwijnt dan overal, maar je gegevens blijven bewaard.', 'Back-up maakt één bestand met al je gegevens, dat je later terugzet. De automatische back-up doet dat elke week zelf en bewaart het in Bestanden.', 'Rondleiding starten toont de uitleg van het begin opnieuw.', 'Spotify: koppel je account (Premium nodig) en kies een playlist voor studeren en een voor gamen. Start je de focustimer of een Gaming-sessie, dan begint de muziek; in een pauze pauzeert ze. In de Windows- of Linux-app plak je de koppelcode die je in de browser krijgt.'],
  },
  developer: {
    summary: 'Logboek en technische informatie, alleen zichtbaar in ontwikkelaarsmodus.',
    tips: ['Handig bij een probleem: hier zie je wat er misliep.'],
  },
  about: {
    summary: 'Welke versie van NEXUS je gebruikt.',
    tips: ['Vermeld de versie als je een probleem meldt.'],
  },
  spaces: {
    summary: 'Werkruimtes binnen je profielen: een Space onthoudt welke apps open staan en waar hun vensters staan.',
    tips: [
      'Zet je vensters zoals je wilt en kies "Huidige vensters bewaren als Space".',
      'Een template (Studeren, Examens, Geld en planning) zet meteen de juiste apps naast elkaar.',
      'Een gewijzigde indeling geldt pas als je ze bewaart; tot dan kan je terug naar de bewaarde.',
      'Wisselen sluit je vensters, maar je notities en andere gegevens zijn al bewaard.',
      'Vensters met het toetsenbord: Alt+² (de toets links van 1) naar het volgende venster, Alt+Shift+← of → om vast te klikken, Alt+Shift+↑ om te maximaliseren, Alt+Shift+↓ om te minimaliseren en Alt+Shift+W om te sluiten. Alle sneltoetsen staan in Snel vastleggen › Sneltoetsen.',
    ],
  },
  inbox: {
    summary: 'Universal Inbox: alles wat NEXUS je meldt op één plek, op al je apparaten.',
    tips: [
      'Prioriteit toont alleen wat dringend is, zoals een deadline binnen een dag of een mislukte flow.',
      'Vink items aan om ze samen te archiveren of te laten sluimeren, ook tot een eigen moment met Ander moment…. Ze staan dan in Gepland en komen ongelezen terug.',
      'Klik op een item om de app te openen waar het over gaat. Rechts zie je op welke apparaten het binnenkwam en waar je het las.',
      'Onder Regels per bron kies je per bron Aan, Stil of Uit, een vaste prioriteit en of het vanzelf naar het archief gaat. Berichten van je gsm komen er nooit in; die staan in Meldingen.',
    ],
  },
  timemachine: {
    summary: 'Time Machine: herstelpunten van je profielen en lesrooster, flows en Spaces, zodat je een wijziging kan terugdraaien.',
    tips: [
      'NEXUS maakt vanzelf een herstelpunt bij het openen, na een update en na een wijziging; een eigen herstelpunt maak je met een naam.',
      'Herstellen toont eerst wat er verandert, en je kiest welke delen je terugzet. Met Eén onderdeel terugzetten zet je bijvoorbeeld alleen één flow of één profiel terug.',
      'In Instellingen kies je het bewaarbeleid: wat automatisch meegaat, hoe lang herstelpunten blijven en of ze slim uitgedund worden.',
      'Voor elk herstel komt er een herstelpunt van hoe het nu is, dus je kan het herstel zelf ook terugdraaien.',
      'Herstelpunten staan alleen op dit toestel. Notities, deadlines en bestanden horen er niet bij; daarvoor is de back-up in Instellingen.',
    ],
  },
  bridge: {
    summary: 'Bridge: tekst, links, bestanden en je klembord naar een van je eigen toestellen sturen, of daar verdergaan, end-to-end versleuteld.',
    tips: [
      'Plak een link of typ een tekst, kies het toestel en verstuur. Een gsm met meldingen aan krijgt het ook als NEXUS daar dicht is.',
      'De gsm-app en het horloge tonen wat je stuurt als melding; tik op een link om hem op je gsm te openen.',
      'In Overdrachten zie je of het afgeleverd of geopend is; zolang het niet afgeleverd is, kan je het nog annuleren.',
      'Wat je ontvangt, open je zelf: Link openen, Kopiëren of Als notitie bewaren. Na de gekozen tijd verdwijnt het.',
      'In Toestemmingen kies je welke toestellen naar dit toestel mogen sturen. Bridge moet aan staan op het toestel dat ontvangt.',
      'Bestanden tot 10 MB gaan versleuteld via je eigen opslag; de ontvanger kiest Opslaan of In Bestanden zetten.',
      'Met Verdergaan open je op je andere toestel dezelfde app of notitie; met Klembord ophalen deel je je klembord.',
    ],
  },
  intelligence: {
    summary: 'Intelligence: voorstellen voor flows, met uitleg, die pas iets doen als jij ze goedkeurt.',
    tips: [
      'Elk voorstel toont waarom het verschijnt, welke gegevens de regel gebruikte en wat goedkeuren doet.',
      'Goedkeuren maakt een gewone flow in Flow Studio; met Aanpassen verander je eerst de dag, het uur of hoelang vooraf.',
      'Later brengt een voorstel morgen terug; Weigeren houdt die regel 14 dagen stil.',
      'Drie regels: School, Deadlines en Updates. Je zet ze aan of uit in Automatiseringen. Ze draaien op dit toestel, zonder AI.',
      'Geschiedenis toont al je goedkeuringen, van voorstellen en van NEXUS AI, met filters.',
    ],
  },
  capture: {
    summary: 'Snel vastleggen: links, ideeën en taken meteen bewaren en later een plek geven.',
    tips: [
      'Kies in Snelle notitie (Alt+N of Ctrl+Shift+Spatie) "Later sorteren" en sorteer het in Te sorteren naar een notitie, deadline of herinnering.',
      'In de Windows- en Linux-app werkt Ctrl+Shift+Spatie ook als je in een ander programma bezig bent: NEXUS komt naar voren met Snelle notitie open.',
      'Een snelkoppeling of bladwijzer naar nexus://snel opent Snelle notitie in de Windows- en Linux-app; nexus://snel?text=… vult de tekst al in.',
      'Sjablonen zetten tekst en soort klaar voor wat je vaak bewaart.',
      'Geschiedenis toont de laatste 200 keer dat je iets vastlegde.',
    ],
  },
  studylab: {
    summary: 'Study Lab: per vak je onderwerpen, eigen oefenvragen en hoe ver je staat.',
    tips: [
      'Maak in Vakken een vak met zijn onderwerpen en kies per onderwerp hoe zeker je bent. Een vak kan een stapel Leerkaarten krijgen.',
      'In Vragen maak je open vragen of meerkeuzevragen. Oefenen stelt eerst wat je fout had en wat je nog nooit probeerde.',
      'Voortgang per onderwerp komt voor de helft uit je laatste antwoorden en voor de helft uit hoe zeker je je voelt.',
      'Het Dashboard toont wat je eerst oefent, je studietijd van de week en je examens; KlasHub open je er alleen, Study Lab leest er niets uit.',
    ],
  },
  gaming: {
    summary: 'Gaming Companion: je games, sessies, builds en speeltijd.',
    tips: [
      'Je voert alles zelf in: NEXUS koppelt geen gameplatform en leest niets uit.',
      'Noteer na het spelen een sessie; Statistieken toont je speeltijd per week en per game.',
      'Met Spotify gekoppeld (Instellingen › Spotify) start je gamingplaylist zodra je de Gaming-timer start, ook vanaf je horloge.',
      'Discord-status: in de Windows- of Linux-app zien je vrienden op Discord wat je speelt zolang de Gaming-timer loopt, als Discord op die pc open staat. Aan- of uitzetten, en of de naam van de game te zien is, doe je in Instellingen › Discord.',
      'Builds bewaren een loadout of instellingen met tags, en kopieer je met één klik.',
      'Met een plan in uren per week waarschuwt de app vanaf 80 % en als je erover gaat.',
      'Op het dashboard van Gaming start je de timer: het profiel Gaming staat aan tot je stopt, en de sessie komt vanzelf in je logboek.',
      'De Slaapbewaker (Instellingen) zegt op een avond voor een lesdag wanneer je moet stoppen, volgens je eerste les.',
      'Op je horloge start en stop je de timer ook (Gaming, onder Focus); de stopmelding komt dan ook als NEXUS dicht is.',
      'In Vrienden zie je wie uit je teams aan het gamen is en plan je samen een sessie; kies per team of het jou ziet gamen.',
    ],
  },
  goals: {
    summary: 'Doelen: doelen voor je semester die zichzelf bijhouden met je cijfers, focustijd en gewoontes.',
    tips: [
      'Kies wat je wilt halen: een gemiddelde of een cijfer voor één vak (uit Cijfers), een aantal studiepunten, focusuren per week (uit Studie) of hoe vaak je een gewoonte doet (uit Gewoontes).',
      'Een doel loopt standaard tot het einde van het semester: 31 januari of 30 juni. Bij Aanpassen verander je het doel of de einddatum.',
      'Op schema betekent: als het zo doorgaat, haal je het. Bij focustijd telt het deel van de week dat al voorbij is; bij een vak zie je hoeveel je nog nodig hebt op de rest.',
      'Focustijd telt wat je met de focustimer op dit toestel studeerde, ook samen met vrienden en op je horloge.',
    ],
  },
  darts: {
    summary: 'Darts: een scorebord voor 301, 501 en 701 met uitgooi-tips en je statistieken.',
    tips: [
      'Start een wedstrijd met 1 tot 4 spelers en tik na elke beurt het totaal van je drie pijlen in, zoals op een scorebord.',
      'Online: daag een vriend uit. Jullie gooien elk op je eigen toestel en zien de stand live; de match komt daarna in je Geschiedenis.',
      'Spel: 170, 301, 501, 701, 1001 of een eigen startscore (2 tot 1001). Legs en sets kies je als best of 3, 5, 7 …; met sets wint wie eerst genoeg sets heeft.',
      'Koppels: vink Koppels aan voor 2 tegen 2. De spelers van een koppel gooien om beurt, en wie van het koppel begint wisselt elke leg. Statistieken tellen per speler.',
      'Bij double-out is een beurt die onder nul gaat, op 1 eindigt of niet met een dubbel kan uitgooien, een bust: ze telt niet.',
      'Kun je uitgooien, dan toont Darts een route, bv. T20 T20 Bull. Gooi je uit met minder dan drie pijlen, kies dan 1 of 2 pijlen.',
      'Een fout getikt? Ongedaan maken neemt de laatste beurt terug, ook als die een leg won.',
      'Kun je uitgooien, dan vraagt het scorebord hoeveel pijlen op een dubbel gingen. Daarmee berekent Darts je checkout-percentage. Liever niet? Zet het uit bij Instellingen.',
      'Na elke wedstrijd zie je een samenvatting: per speler het gemiddelde, first 9, checkout %, hoogste finish en beurt, beste en slechtste leg, 180\'s, 140+, 100+ en 60+, en daaronder elke leg. In Geschiedenis open je die samenvatting later opnieuw.',
      'Cricket: kies bij Spelen de spelvorm Cricket. Gooi 20 tot 15 en de bull dicht met drie treffers per nummer; tik per pijl Single, Double of Triple en dan het nummer. Treffers op een nummer dat jij dicht hebt en een ander nog niet, zijn punten. Wie alles dicht heeft en de meeste punten, wint de leg. Je MPR (treffers per beurt) staat bij Statistieken.',
      'Op je horloge speel je een leg 501 of 301, of een training: Around the Clock, Doubles rond, Bob\'s 27 of Scoring op T20. Die rondes komen in Oefenen en je statistieken.',
      'Oefenen: Around the Clock (1 tot 20 en de bull), Doubles rond (D1 tot D20 en de bull), Bob\'s 27 (start op 27, per double drie pijlen), Scoring op T20 (tien beurten, je gemiddelde) en Checkout-training (een finish uitgooien in hoogstens 9 pijlen). Je resultaten staan bij Statistieken.',
      'Bijnamen: zet je eigen bijnaam en je vaste spelers bij Instellingen. Bij een nieuwe wedstrijd tik je een vaste speler aan, en de bijnamen staan op het scorebord en in de geschiedenis.',
      'Op je horloge (NEXUS-app, onderdeel Darts) tel je een leg van 501 of 301 bij met uitgooi-tip. Als ze uit is of je stopt, komt ze bij Geschiedenis en Statistieken.',
      'Onder Online staat de Ranglijst: jij en elke vriend tegen wie je online speelde, met gewonnen matchen, gemiddelde en hoogste finish, en per vriend jullie onderlinge stand. Van een vriend tellen alleen de matchen tegen jou. Vul je eigen naam in bij Instellingen.',
      'Een online match tegen een vriend staat ook op je horloge, onder Darts online. Ben jij aan de beurt, dan tik je daar je score in. NEXUS moet daarvoor open en aangemeld zijn op je pc of gsm.',
      'Statistieken tellen voor jouw naam (Instellingen), en met de keuzelijst Speler zie je die van een medespeler: gemiddelde per drie pijlen, first 9, 180\'s, 140+, hoogste finish en beste leg.',
      'Heb je een dartskalender gekoppeld (Profielen › Andere agenda\'s), dan staan je volgende dartsafspraken bovenaan.',
    ],
  },
  clock: {
    summary: 'Klok: wekkers, een timer, een stopwatch en een wereldklok.',
    tips: [
      'Een wekker is een herinnering die elke dag of elke week afgaat, ook op je gsm en horloge. Je ziet en wist hem ook in Herinneringen.',
      'De timer en de stopwatch lopen door als je Klok sluit. Is de timer om, dan krijg je een melding zolang NEXUS openstaat.',
      'In Wereldklok zet je tot 8 steden, met het tijdsverschil met hier en of het daar al morgen is.',
      'Klok is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  jarvis: {
    summary: 'JARVIS: de persoonlijke assistent op je pc starten vanuit NEXUS.',
    tips: [
      'Werkt in de Windows-app (en de Linux-app): vul één keer de map van je JARVIS-installatie in en kies JARVIS starten. JARVIS opent zijn eigen venster.',
      'NEXUS start alleen "uv run jarvis" in die map, en alleen als daar het JARVIS-project staat.',
      'Koppel JARVIS aan NEXUS via Settings › Capabilities in JARVIS, met de URL https://nexus-os-lime.vercel.app/api/mcp.',
      'JARVIS is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  network: {
    summary: 'Netwerkcheck: hoe snel je internet is, welke wifikanalen druk zijn en welke toestellen er op je netwerk zitten.',
    tips: [
      'Snelheid werkt overal: tik op Test starten. NEXUS meet de vertraging, de download en de upload bij de testservers van Cloudflare en zegt waarvoor die snelheid genoeg is. Je laatste 10 tests blijven op dit toestel.',
      'Wifi en Toestellen zie je in de Windows- en Linux-app. Op 2,4 GHz overlappen alleen kanalen 1, 6 en 11 niet; zit een buurnetwerk op jouw kanaal, dan stelt NEXUS een rustiger kanaal voor. Dat zet je zelf in de instellingen van je router.',
      'Windows toont wifinetwerken in de buurt alleen als Locatie aanstaat (Instellingen › Privacy en beveiliging › Locatie).',
      'Toestellen: geef je eigen toestellen een naam. Een toestel dat NEXUS nog niet eerder zag, krijgt het label nieuw. Namen blijven op deze computer.',
      'Welke apps je bandbreedte gebruiken, zie je in Windows in Taakbeheer › Prestaties of Resourcemonitor › Netwerk.',
      'NEXUS kijkt alleen: het verandert niets aan je computer of router en vraagt nooit je routerwachtwoord.',
      'Netwerkcheck is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  calculator: {
    summary: 'Rekenmachine: rekenen met haakjes, procenten en een komma.',
    tips: [
      'Tik of typ een berekening, bv. (12,5 + 7) × 3, en druk op Enter of =.',
      'Procenten werken zoals op een zakrekenmachine: 200 + 10% is 220, 80 × 25% is 20.',
      'Je laatste 20 berekeningen staan onder Geschiedenis, alleen op dit toestel. Tik erop om verder te rekenen.',
      'Rekenmachine is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  weather: {
    summary: 'Weer: het weer van nu, de komende uren en de week.',
    tips: [
      'Zoek een plaats op naam of kies Mijn locatie. Je kunt tot 6 plaatsen bewaren en er bovenaan tussen wisselen.',
      'Het weer komt van Open-Meteo. NEXUS stuurt alleen de plaats mee, afgerond op ongeveer een kilometer, en vernieuwt hoogstens om het halfuur (of als je op Vernieuwen tikt).',
      'Zonder internet zie je het laatst opgehaalde weer, met het uur waarop het binnenkwam.',
      'Het weer van je eerste plaats staat ook in je Dagstart en bovenaan de Dagbriefing, met een tip als je een paraplu nodig hebt. Uitzetten kan met het vinkje in Weer.',
      'Met de NEXUS-app op je horloge zie je het weer van vandaag bovenaan de tegel en de app. Daarvoor moet NEXUS ergens openstaan; ouder dan 12 uur wordt het niet getoond.',
      'Weer is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  linuxapps: {
    summary: 'Linux-apps: de programma\'s op je Linux-computer, vanuit NEXUS te openen.',
    tips: [
      'Tik op een app om ze te openen in een eigen venster. Zoeken kan op naam of beschrijving; in Start verschijnen ze ook als je typt.',
      'Kies je op het aanmeldscherm NEXUS OS, dan is NEXUS je hele bureaublad. Alt+Tab wisselt van venster, Super+Spatie brengt NEXUS terug, Super+Enter opent een terminal.',
      'Afmelden, slaapstand, opnieuw opstarten en uitschakelen staan onderaan in Start.',
      'Draai je NEXUS OS vanaf de usb-stick, dan staat in Start de knop NEXUS OS installeren. Het wachtwoord op de usb-stick is live.',
      'Nieuwe apps installeer je in het tabblad Apps installeren: zoek in Flathub (bv. Spotify, VLC, Discord) en tik op Installeren. Er is geen wachtwoord nodig; Alles bijwerken haalt nieuwe versies.',
      'Ook met apt geïnstalleerde apps (bv. sudo apt install gimp) verschijnen na Vernieuwen.',
    ],
  },
  system: {
    summary: 'Systeem: wifi, geluid, beeld, Bluetooth en updates van je Linux-computer.',
    tips: [
      'Wifi: tik op Verbinden en typ het wachtwoord. Een bewaard netwerk verbindt daarna vanzelf; met Vergeten vraagt NEXUS het wachtwoord opnieuw.',
      'Geluid: schuif het volume van je luidspreker en microfoon, of kies waar het geluid naartoe gaat (bv. je koptelefoon of HDMI-scherm).',
      'Beeld: kies de resolutie en hoe groot tekst en vensters zijn. NEXUS zet je keuze terug bij het aanmelden. Op een laptop regel je hier ook de helderheid.',
      'Bluetooth: zet je apparaat in koppelmodus, tik op Apparaten zoeken en dan op Koppelen.',
      'Updates: beveiligingsupdates van Debian installeren elke dag vanzelf. De andere updates zie je hier en installeer je met Alles installeren en je wachtwoord.',
      'Systeem zie je alleen in de Linux-app van NEXUS.',
    ],
  },
  browser: {
    summary: 'Browser: een startpagina met zoekbalk en je bladwijzers.',
    tips: [
      'Typ een adres (bv. vrt.be) of een zoekterm en tik Ga. Een zoekterm gaat naar je zoekmachine, die je onderaan kiest.',
      'Voeg bladwijzers toe met + Bladwijzer, eventueel in een map zoals School. Ze staan in je account, dus op elk toestel dezelfde.',
      'Met Bewerken verplaats, wijzig of verwijder je een bladwijzer.',
      'In de webversie en op je gsm opent een site in je gewone browser: de meeste sites laten niet toe dat ze binnen een andere site draaien.',
      'Browser is een module: je zet ze aan of uit in Instellingen › Apps aan/uit.',
    ],
  },
  admin: {
    summary: 'Beheer: voor de beheerder van NEXUS een overzicht van accounts, wie online is, teams en foutmeldingen.',
    tips: [
      'Je ziet alleen tellingen en namen. Wie nog geen naam koos, staat er met zijn e-mailadres; dat ziet alleen de beheerder. Wat mensen in notities, berichten of bestanden schrijven, staat hier nooit; privéberichten zijn versleuteld en worden alleen geteld.',
      'Bij Alle accounts staat iedereen, ook wie offline is: naam (of e-mailadres zonder naam), wanneer laatst actief en sinds wanneer. Van wie Onzichtbaar koos, zie je alleen de laatste aanmelding.',
      'Wie in Vrienden Onzichtbaar koos, telt niet mee als online.',
      'Bij Laatste foutmeldingen staat wat mensen met Probleem melden doorstuurden.',
      'Het oudste account wordt de eerste beheerder. Iemand anders beheerder maken doe je in de SQL Editor van Supabase; het voorbeeld staat bovenaan het SQL-bestand van Beheer.',
    ],
  },
  friends: {
    summary: 'Vrienden: voeg mensen toe met je eigen code of link.',
    tips: [
      'Kies eerst je naam voor vrienden. Je vrienden zien alleen die naam, nooit je e-mailadres.',
      'Deel je vriendencode of de link (Link kopiëren of Delen). Wie hem opent of de code invult, stuurt je een verzoek dat jij aanvaardt of weigert.',
      'Stuurt iemand jou een verzoek terwijl jij hem ook al vroeg, dan zijn jullie meteen vrienden.',
      'Lekte je code uit? Tik op Nieuwe code: de oude code en link werken dan niet meer, je vrienden blijven.',
      'Bij een nieuw verzoek of als iemand je verzoek aanvaardt, krijg je een melding zolang NEXUS openstaat.',
      'Bij Berichten stuur je een vriend een privébericht. Het wordt op je toestel versleuteld voor elk toestel van jullie twee (pc, browser en de Windows- of Linux-app); NEXUS zelf kan het niet lezen.',
      'Een toestel dat je later koppelt, kan oudere berichten niet lezen: die waren niet voor dat toestel versleuteld. Heb je webmeldingen aan in Chrome op je gsm, dan komt een nieuw bericht daar en op je horloge als melding, met twee snelle antwoorden. In de gsm-app zelf staan geen privéberichten.',
      'Een groen bolletje betekent dat NEXUS bij je vriend openstaat, oranje dat die bezet is. Bij Jouw status kies je Beschikbaar, Bezet of Onzichtbaar en een korte status. Onzichtbaar toont je voor iedereen offline.',
      'Verjaardagen: wie bij Profielen › Over jou een verjaardag invult, staat bij zijn vrienden onder Verjaardagen (alleen dag en maand). Op de dag zelf krijgt de jarige om 8 uur een bericht van NEXUS, en zijn vrienden een seintje met de knop Feliciteer. Zet het vinkje bij Over jou uit als je vrienden het niet mogen zien.',
    ],
  },
  contacts: {
    summary: 'Contacten: je adresboek met verjaardagen.',
    tips: [
      'Tik op + Nieuw voor een contact met telefoon, e-mail, adres, verjaardag en een notitie. Favorieten staan bovenaan.',
      'Zoeken werkt op naam, e-mail en nummer; 0470 vindt ook +32 470.',
      'Op iemands verjaardag krijg je een melding (standaard om 09:00, ook op gsm en horloge). Je kiest het uur bij Instellingen, of zet het per contact uit.',
      'Wie jarig is, staat in de Agenda (Overzicht, in Lijst en Rooster) en in je Dagstart.',
      'Exporteer op je gsm je contacten als .vcf en importeer dat bestand bij Instellingen. Alles exporteren geeft een .vcf voor je gsm of een ander programma.',
      'Je contacten volgen je naar je andere apparaten zodra de SQL-stap Contacten syncen gedaan is (Account › Database-check).',
    ],
  },
  teams: {
    summary: 'Teams: je studiegroepen met rollen, uitnodigingen en gedeelde projecten.',
    tips: [
      'Bij Leden zie je wie van je team nu online is. Je eigen status kies je in Vrienden › Jouw status.',
      'Een team is dezelfde groep als in Studie › Groep: wat leden delen en de groepsdeadlines staan daar.',
      'Eigenaar, beheerder, lid of kijker: bij Leden staat wat elke rol mag. Kijkers lezen alleen mee.',
      'Bij Uitnodigingen kopieer of deel je een uitnodiging als link; wie ze opent, heeft de code al ingevuld.',
      'Onder Teams van je klas vul je je klas in (bv. 1IT3) en sluit je aan bij teams die open staan voor je klas.',
      'Klasagenda: de groepsdeadlines van een klasteam komen vanzelf in je Agenda, met herinneringen. Bij Instellingen zet je dat per team aan of uit.',
      'Een uitnodiging heeft een rol, vervalt na een uur tot 30 dagen en kan maar een aantal keer werken.',
      'Bij Projecten werkt het hele team op één bord; Mijn taken toont wat aan jou is toegewezen.',
      'Bij Chat praat het hele team samen, ook kijkers. Enter verstuurt, Shift+Enter begint een nieuwe regel. Je verwijdert je eigen berichten; de eigenaar en beheerders kunnen elk bericht weghalen.',
      'Een nieuw bericht geeft een melding op elk toestel waar NEXUS openstaat, en komt in de Universal Inbox. Wie het team verlaat, neemt zijn berichten mee. Een team bewaart de laatste 500 berichten.',
      'Onder elke taak van een project staat 💬: schrijf er een opmerking. Typ @ en kies iemand van het team om die persoon te vermelden; die krijgt een melding. Bij de groepsdeadlines in Studie › Groep werkt het net zo.',
    ],
  },
  marketplace: {
    summary: 'Marketplace: extra widgets, thema\'s, Flow-recepten en sjablonen, allemaal gemaakt door NEXUS zelf.',
    tips: [
      'Een widget toont eerst welke gegevens hij mag lezen; pas na Toestaan komt hij op je dashboard.',
      'Een thema geldt voor het profiel dat nu aan staat; elk profiel kan een ander thema hebben.',
      'Een Flow-recept komt uit in Flow Studio, maar staat nog uit tot je het nakijkt en aanzet.',
      'Er komt niets van derden: alles zit al in NEXUS en gaat door dezelfde review als je eigen widgets.',
    ],
  },
  offline: {
    summary: 'Offline-centrum: wat er zonder internet werkt, wat nog wacht om verstuurd te worden en hoe je synchronisaties liepen.',
    tips: [
      'Overzicht toont of je online bent, hoeveel wijzigingen wachten en welk onderdeel een probleem heeft. Nu syncen stuurt alles meteen.',
      'Wachtrij: wat dit apparaat nog moet versturen. Het gaat vanzelf mee zodra je weer online bent.',
      'Samengevoegd: wanneer twee apparaten hetzelfde wijzigden; per onderdeel wint de laatste wijziging.',
      'Per app staat wat volledig, deels of alleen online werkt.',
    ],
  },
  sentinel: {
    summary: 'Sentinel: je account, apparaten, sessies en toestemmingen op één plek, met wat je eraan kunt doen.',
    tips: [
      'Overzicht zet bovenaan wat je aandacht vraagt, zoals een apparaat dat al 30 dagen niet gezien is.',
      'Bij Apparaten trek je een toestel in dat je kwijt bent; bij Sessies meld je alle andere apparaten af.',
      'Toestemmingen toont wat NEXUS AI mag zien en zonder vragen mag doen, je widgets en welke teams je zien gamen.',
      'Activiteit is een log op dit apparaat: aanmelden, nieuwe of ingetrokken apparaten en wat je hier aanpaste.',
      'Wordt er een nieuw apparaat gekoppeld, dan krijg je dat in je Inbox. Sentinel is geen virusscanner.',
    ],
  },
  controlcenter: {
    summary: 'Control Center: de status van NEXUS, snelknoppen en je favoriete apps op één plek.',
    tips: [
      'Bovenaan staat wat het eerst je aandacht vraagt; alles in orde is groen.',
      'Een statuskaart opent de app die erbij hoort, bv. Apparaten of de Agenda.',
      'Snelknoppen pauzeren je flows, zetten stille uren aan, openen Snelle notitie of syncen meteen.',
      'Favorieten kies je met de ster en zet je in volgorde met de pijltjes; ze gelden voor dit apparaat.',
    ],
  },
  knowledge: {
    summary: 'Kennis: je notities als doorzoekbare kennisbank, met collecties, tags, verwijzingen en versies.',
    tips: [
      'Het zijn dezelfde notities als in Notities: wat je daar of in Snel vastleggen bewaart, staat hier ook.',
      'Schrijf in Markdown (# kop, **vet**, - lijst) en klik op Voorbeeld. Met [[Titel]] verwijs je naar een andere notitie; bestaat die nog niet, dan maak je ze met één klik.',
      'Tags geef je onder de notitie of met #tag in de tekst. Collecties groeperen notities, bv. per vak.',
      'Geschiedenis bewaart een versie als je een notitie verlaat (de laatste 20). Terugzetten bewaart eerst wat er nu staat.',
    ],
  },
  projecthub: {
    summary: 'Project Hub: je projecten van idee tot oplevering, met een bord, mijlpalen en een tijdlijn.',
    tips: [
      'Elk project is ook een project in de Agenda: de deadlines ervan staan mee op de Tijdlijn.',
      'Op het Bord sleep je een taak naar een andere kolom, of gebruik je de pijltjes. Klik op een taak voor prioriteit, datum, mijlpaal en waar ze op wacht.',
      'Met "In Agenda zetten" wordt een taak met een datum een deadline, met een melding de dag ervoor.',
      'Activiteit toont wat er veranderde: nieuwe taken, verplaatsingen, mijlpalen en de status.',
    ],
  },
  briefing: {
    summary: 'Dagbriefing: je dag in één overzicht, met wat eerst moet en waar je tijd hebt.',
    tips: [
      'Overzicht toont je dag, de belangrijkste prioriteiten en de vrije blokken van minstens een uur tussen 08:00 en 20:00.',
      'Prioriteiten zet te late deadlines bovenaan, dan die van vandaag, examens van de komende week, deadlines van de komende dagen en gewoontes. Een deadline of gewoonte vink je daar meteen af.',
      'In Bezorging kies je uur, dagen en of de Dagstart naar je gsm en horloge gaat. Met de Dagbriefing aan staan te laat, examens, gewoontes en je langste vrije blok mee in die melding.',
      'Geschiedenis toont elke verstuurde Dagstart, één keer per dag en per kanaal, ook als meerdere apparaten openstonden.',
    ],
  },
  devhub: {
    summary: 'Developer Hub: je eigen widgets bouwen, testen in een sandbox en na een review op je dashboard zetten.',
    tips: [
      'Met Integratie (Instellingen › Apps aan/uit) toont Platform Health hoe NEXUS er op dit apparaat voor staat: sync, modules, opslag en gebeurtenissen.',
      'Begin met het voorbeeldproject in Projecten: een manifest (naam, versie, permissies) en de code van de widget.',
      'In Sandbox draait je code afgeschermd: zonder netwerk, opslag of toegang tot je account. Gegevens vraag je met nexus.call, en alleen met een toegestane permissie.',
      'Reviews kijkt je code na. Pas als alles klopt, publiceer je een versie; installeren vraagt eerst je toestemming voor de permissies.',
      'Een oudere versie terugzetten of de widget weghalen kan altijd in Reviews. Widgets draaien in de browser, niet in de Windows-app.',
    ],
  },
  help: {
    summary: 'Deze uitleg, per app.',
    tips: [
      'Zoek bovenaan op een app of een woord.',
      'Loopt er iets mis, gebruik dan "Probleem melden".',
      'Met de module Launcher (Instellingen › Apps aan/uit) toont Ctrl+K ook Recent, Vastgezet (Alt+P) en opdrachten zoals "Herinnering zetten", die vooraf zeggen wat ze doen.',
      'Typ in de Launcher gewoon een zin, zoals "herinner me morgen om 9u aan de bib", "deadline verslag vrijdag" of "open de agenda". NEXUS vult de opdracht in; je kijkt ze na en kiest Uitvoeren.',
    ],
  },
}
