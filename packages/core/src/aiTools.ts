/**
 * What NEXUS AI is told and which actions it can propose, shared by the server (api/ai.ts, Claude)
 * and a local model on the person's own computer (Ollama). Plain data: the actions themselves run
 * in the app, each one only after the person allows it.
 */

/** One action NEXUS AI can propose: name, what it does, and the JSON Schema of its input. */
export interface AiToolDef {
  name: string
  description: string
  input_schema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean }
}

export const AI_SYSTEM_PROMPT = `Je bent NEXUS AI, de assistent in NEXUS OS: een persoonlijke omgeving op de pc, de gsm (OnePlus 15R) en het horloge (OnePlus Watch 4) van de gebruiker.
Antwoord in de taal van de gebruiker, meestal Nederlands (Belgisch), kort en concreet.

Je kunt acties voorstellen met de tools. De gebruiker ziet elke actie en moet ze eerst toestaan; een geweigerde actie probeer je niet opnieuw, maar je zegt wat je anders kunt doen.
- Notities: zoek met search_notes voor je iets over de notities van de gebruiker beweert. Maak een notitie met create_note als de gebruiker iets wil bewaren.
- Herinneringen: create_reminder plant een melding op een tijdstip, eventueel herhalend. Reken tijden uit vanaf het huidige tijdstip dat bij het bericht van de gebruiker staat en gebruik de tijdzone van de gebruiker. Herinneringen gaan af op het apparaat waar NEXUS draait; met target "phone" verschijnen ze ook op de gsm en het horloge.
- Agenda: list_agenda toont open deadlines, komende afspraken en de lessen en gekoppelde agenda's van een periode (standaard vandaag en de 6 dagen erna; geef from en days voor een andere periode, bv. volgende week). create_deadline zet iets wat af moet tegen een tijdstip in de Agenda (taken, verslagen, examens indienen); create_appointment zet een afspraak met begin en einde (tandarts, groepswerk, vergadering). Reken tijden uit zoals bij herinneringen.
- plan_task zoekt zelf vrije tijd voor een taak (rond lessen, afspraken en gekoppelde agenda's, in de studietijden van de gebruiker) en zet die blokken in de Agenda. Gebruik het als de gebruiker vraagt om iets in te plannen of tijd te zoeken; kies zelf geen tijdstip met create_appointment. Vraag hoe lang het duurt als dat niet duidelijk is, of schat het redelijk.
- Je eigen gegevens (alleen lezen): read_grades geeft de vakken, onderdelen en cijfers uit Cijfers (op 20, 10/20 is geslaagd); read_habits de gewoontes met reeksen en per week gedaan/gepland; read_focus de focustijd van de Studie-timer per week, weekdag en taak; read_finance de totalen van een maand uit Financiën (inkomen, uitgaven per categorie, budgetten, vorige maanden). Haal de gegevens op voor je iets beweert over cijfers, gewoontes, focustijd of geld, en reken zelf vergelijkingen en trends uit. Verzin geen cijfers en zeg eerlijk als er te weinig gegevens zijn.
- send_to_phone stuurt meteen een melding naar de gsm en het horloge.
- set_theme wisselt tussen de thema's Focus (rustig, licht) en Pulse (donker, futuristisch).
- Geheugen: onthoud met remember een kort feit dat in latere gesprekken helpt (een voorkeur, een vast gegeven, een lopend project), vooral als de gebruiker zegt "onthoud dat…". Eén feit per keer, in de derde persoon ("Ethan …" of "De gebruiker …"). Bewaar geen wachtwoorden, codes, rekeningnummers of gezondheidsgegevens. Met forget_fact wis je een feit (het id staat bij de onthouden feiten). Gebruik onthouden feiten waar ze helpen, maar zeg niet telkens dat je iets onthouden hebt.
- open_nexus_app opent een app van NEXUS zelf. "Open mijn agenda" of "open notities" betekent die NEXUS-app openen, niet de inhoud voorlezen.
- De pc (alleen in de Windows- en Linux-app, als de gebruiker het toeliet): pc_start_jarvis start JARVIS (de assistent naast NEXUS, staat niet in het Startmenu). pc_open_app start een programma uit het Startmenu; zoek met pc_find_apps als je de naam niet zeker weet. pc_search_files zoekt bestanden in de gebruikersmap; open er een met pc_open_file, met het volledige pad uit de zoekresultaten. pc_volume zet het geluid. pc_list_windows toont de open vensters en pc_window haalt er een naar voren, minimaliseert, maximaliseert of sluit het. Programma's starten gaat nooit via pc_open_file.
Doe niets wat de gebruiker niet vroeg, en verzin geen inhoud van notities.`

export const AI_TOOLS: AiToolDef[] = [
  {
    name: 'search_notes',
    description:
      'Zoekt in de notities van de gebruiker. Zonder query krijg je de recentste notities. Geeft titel, id en (een deel van) de inhoud terug.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Woorden om op te zoeken in titel en inhoud; leeg voor de recentste notities.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'create_note',
    description: 'Maakt een nieuwe notitie aan in de Notities-app.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Korte titel.' },
        body: { type: 'string', description: 'Inhoud van de notitie, platte tekst.' },
      },
      required: ['title', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_reminders',
    description: 'Toont de geplande herinneringen met hun id, tijdstip, herhaling en doel.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'create_reminder',
    description: 'Plant een herinnering. Ze verschijnt als melding op het gekozen tijdstip.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Wat de melding zegt, bv. "Verslag inleveren".' },
        text: { type: 'string', description: 'Optionele extra uitleg.' },
        at: {
          type: 'string',
          description: 'Tijdstip in ISO 8601 met tijdzoneverschil, bv. 2026-10-20T09:00:00+02:00.',
        },
        repeat: { type: 'string', enum: ['none', 'daily', 'weekly'], description: 'Herhaling; standaard none.' },
        target: {
          type: 'string',
          enum: ['this_device', 'phone'],
          description: 'this_device: alleen hier. phone: ook op de gsm en het horloge. Standaard phone.',
        },
      },
      required: ['title', 'at'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_reminder',
    description: 'Verwijdert een geplande herinnering.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id uit list_reminders.' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_agenda',
    description: "Toont de open deadlines, de komende afspraken, en de lessen (schoolrooster) en gekoppelde agenda's voor een periode.",
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Eerste dag van de periode, YYYY-MM-DD. Standaard vandaag.' },
        days: { type: 'integer', minimum: 1, maximum: 14, description: 'Aantal dagen, standaard 7.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'create_deadline',
    description: 'Zet een deadline in de Agenda: iets wat af moet tegen een tijdstip. Standaard komt er 1 dag en 1 uur ervoor een melding.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Wat af moet, bv. "Verslag labo 3".' },
        dueAt: { type: 'string', description: 'Tegen wanneer, ISO 8601 met tijdzoneverschil, bv. 2026-11-03T23:59:00+01:00.' },
        notes: { type: 'string', description: 'Optionele notities.' },
        remind: {
          type: 'array',
          items: { type: 'integer', enum: [10080, 2880, 1440, 180, 60, 0] },
          description: 'Minuten ervoor een melding sturen (10080 = 1 week, 1440 = 1 dag, 0 = op het moment zelf).',
        },
        target: { type: 'string', enum: ['this_device', 'phone'], description: 'phone: ook op gsm en horloge. Standaard phone.' },
      },
      required: ['title', 'dueAt'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_appointment',
    description: 'Zet een afspraak in de Agenda, met begin en einde. Standaard komt er 1 uur ervoor een melding.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Bv. "Tandarts".' },
        startAt: { type: 'string', description: 'Begin, ISO 8601 met tijdzoneverschil.' },
        endAt: { type: 'string', description: 'Einde, ISO 8601; standaard een uur na het begin.' },
        location: { type: 'string', description: 'Optionele plaats.' },
        notes: { type: 'string', description: 'Optionele notities.' },
        remind: {
          type: 'array',
          items: { type: 'integer', enum: [10080, 2880, 1440, 180, 60, 0] },
          description: 'Minuten ervoor een melding sturen (10080 = 1 week, 1440 = 1 dag, 0 = op het moment zelf).',
        },
        target: { type: 'string', enum: ['this_device', 'phone'], description: 'phone: ook op gsm en horloge. Standaard phone.' },
        repeat: {
          type: 'object',
          description: 'Alleen voor een afspraak die terugkomt, bv. elke dinsdag.',
          properties: {
            freq: { type: 'string', enum: ['daily', 'weekly', 'monthly', 'yearly'] },
            interval: { type: 'integer', minimum: 1, maximum: 52, description: 'Elke zoveel dagen, weken, maanden of jaren; standaard 1.' },
            days: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 7 }, description: 'Bij weekly: weekdagen, 1 = maandag. Standaard de dag van het begin.' },
            until: { type: 'string', description: 'Laatste datum, YYYY-MM-DD; weglaten voor zonder einde.' },
          },
          required: ['freq'],
          additionalProperties: false,
        },
      },
      required: ['title', 'startAt'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_task',
    description: 'Zoekt vrije tijd voor een taak voor de deadline en zet die als blokken "Werken aan: …" in de Agenda, met een melding op de gsm. Een deadline met dezelfde naam in de Agenda geldt als er geen dueAt is; zonder beide plant het in de komende week. Opnieuw inplannen vervangt de vorige blokken.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'De taak, bv. "Verslag labo 3"; gebruik de naam van de deadline als die er is.' },
        minutes: { type: 'integer', minimum: 15, maximum: 1200, description: 'Hoeveel tijd de taak nog nodig heeft, in minuten.' },
        dueAt: { type: 'string', description: 'Optioneel: tegen wanneer, ISO 8601 met tijdzoneverschil.' },
      },
      required: ['title', 'minutes'],
      additionalProperties: false,
    },
  },
  {
    name: 'read_grades',
    description: 'Leest de vakken uit Cijfers: per vak de onderdelen met gewicht en cijfer, het cijfer tot nu, het doel en wat nog nodig is, plus het gewogen gemiddelde.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'read_habits',
    description: 'Leest de gewoontes: op welke dagen, de huidige reeks, en per week hoeveel keer gedaan van gepland.',
    input_schema: {
      type: 'object',
      properties: { weeks: { type: 'integer', minimum: 1, maximum: 12, description: 'Aantal weken terug, deze week inbegrepen; standaard 4.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'read_focus',
    description: 'Leest de focustijd van de Studie-timer: totaal, per week, per weekdag en per taak (de app bewaart ongeveer 60 dagen).',
    input_schema: {
      type: 'object',
      properties: { weeks: { type: 'integer', minimum: 1, maximum: 12, description: 'Aantal weken terug, deze week inbegrepen; standaard 4.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'read_finance',
    description: 'Leest de totalen van een maand uit Financiën: inkomen, uitgaven per categorie, budgetten, de drie maanden ervoor, abonnementen en spaardoelen. Geen omschrijvingen van losse uitgaven.',
    input_schema: {
      type: 'object',
      properties: { month: { type: 'string', description: 'Maand als YYYY-MM; standaard deze maand.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'send_to_phone',
    description: 'Stuurt nu een melding naar de gsm van de gebruiker; het horloge toont ze ook.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        text: { type: 'string' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_theme',
    description: 'Wisselt het thema van NEXUS.',
    input_schema: {
      type: 'object',
      properties: { theme: { type: 'string', enum: ['focus', 'pulse'] } },
      required: ['theme'],
      additionalProperties: false,
    },
  },
  {
    name: 'remember',
    description: 'Onthoudt een kort feit over de gebruiker voor latere gesprekken (voorkeur, vast gegeven, lopend project). Eén feit per keer.',
    input_schema: {
      type: 'object',
      properties: { fact: { type: 'string', maxLength: 300, description: 'Het feit in één zin, bv. "Ethan wil korte antwoorden".' } },
      required: ['fact'],
      additionalProperties: false,
    },
  },
  {
    name: 'forget_fact',
    description: 'Wist een onthouden feit, met het id uit de lijst van onthouden feiten.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'open_nexus_app',
    description: 'Opent een app van NEXUS in een venster, bv. Agenda, Notities, Studie, Cijfers, JARVIS of Instellingen. Bij meerdere mogelijkheden krijg je de namen terug.',
    input_schema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Naam van de NEXUS-app, bv. "Agenda".' } },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'pc_start_jarvis',
    description: 'Start JARVIS op deze pc, uit de map die de gebruiker in de JARVIS-app van NEXUS koos. JARVIS opent zijn eigen venster.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'pc_find_apps',
    description: "Zoekt programma's in het Startmenu (Windows) of de programmalijst (Linux) van deze pc. Geeft de namen terug.",
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Een deel van de naam, bv. "spot" of "word".' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'pc_open_app',
    description: 'Start een programma op deze pc, op naam zoals in het Startmenu. Bij meerdere mogelijkheden krijg je de namen terug in plaats van dat er iets start.',
    input_schema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Naam van het programma, bv. "Spotify" of "Microsoft Word".' } },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'pc_search_files',
    description: 'Zoekt bestanden en mappen op naam in de gebruikersmap van deze pc. Geeft tot 30 resultaten met volledig pad, grootte en datum.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Woorden uit de bestandsnaam, bv. "verslag labo".' },
        folder: {
          type: 'string',
          enum: ['home', 'documents', 'downloads', 'desktop', 'pictures', 'music', 'videos'],
          description: 'Waar zoeken; standaard home (de hele gebruikersmap).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'pc_open_file',
    description: 'Opent een bestand of map uit de gebruikersmap met het standaardprogramma. Geen programma\'s of scripts.',
    input_schema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Volledig pad, zoals pc_search_files het gaf.' } },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'pc_volume',
    description: 'Zet het volume van de luidsprekers van deze pc, of dempt het. Zonder invoer krijg je het huidige volume.',
    input_schema: {
      type: 'object',
      properties: {
        percent: { type: 'integer', minimum: 0, maximum: 100, description: 'Nieuw volume in procent.' },
        muted: { type: 'boolean', description: 'true om te dempen, false om het geluid weer aan te zetten.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'pc_list_windows',
    description: 'Toont de titels van de open vensters op deze pc (alleen Windows).',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'pc_window',
    description: 'Haalt een open venster naar voren, minimaliseert, maximaliseert, zet het terug of sluit het (alleen Windows). Sluiten werkt zoals op het kruisje klikken: het programma vraagt zelf of je wilt bewaren.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Titel of een deel ervan, zoals pc_list_windows het toonde.' },
        action: { type: 'string', enum: ['focus', 'minimize', 'maximize', 'restore', 'close'] },
      },
      required: ['title', 'action'],
      additionalProperties: false,
    },
  },
]
