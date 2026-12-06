/**
 * Database-check: which SQL steps (files in supabase/migrations) a NEXUS database still needs.
 * The Account app asks Supabase for the names of what exists and compares them with this list.
 */
export type SchemaNeed =
  | { table: string }
  | { fn: string }
  | { settingsKey: string }
  | { lifeKind: string }
  | { bucket: string }

export interface SchemaStep {
  /** The file in supabase/migrations. */
  file: string
  /** What stops working without it, in the words of the apps. */
  label: string
  needs: SchemaNeed[]
}

export const SCHEMA_CHECK_FILE = '20261029090000_schema_check.sql'

export const SCHEMA_STEPS: SchemaStep[] = [
  { file: '20261019000000_notes.sql', label: 'Notities syncen', needs: [{ table: 'notes' }] },
  { file: '20261019120000_connect.sql', label: 'NEXUS Connect (gsm, horloge, meldingen)', needs: [{ table: 'devices' }, { table: 'connect_messages' }] },
  { file: '20261020100000_settings.sql', label: 'Profielen en lesrooster syncen', needs: [{ table: 'user_settings' }, { settingsKey: 'profiles' }] },
  { file: '20261020140000_flows.sql', label: 'Flow Studio syncen', needs: [{ table: 'automation_flows' }, { table: 'automation_runs' }, { settingsKey: 'flows' }] },
  { file: '20261021100000_push.sql', label: 'Web-push naar je gsm', needs: [{ table: 'push_subscriptions' }, { table: 'push_schedule' }] },
  { file: '20261027090000_life.sql', label: 'Agenda: deadlines en projecten', needs: [{ table: 'life_items' }] },
  { file: '20261027120000_life_appointments.sql', label: 'Agenda: afspraken', needs: [{ lifeKind: 'appointment' }] },
  { file: '20261027130000_files.sql', label: 'Bestanden in je account', needs: [{ bucket: 'nexus-files' }] },
  { file: '20261027150000_grades_habits.sql', label: 'Cijfers en Gewoontes syncen', needs: [{ settingsKey: 'grades' }, { settingsKey: 'habits' }] },
  { file: '20261027160000_flashcards.sql', label: 'Leerkaarten syncen', needs: [{ settingsKey: 'flashcards' }] },
  { file: '20261028100000_finance.sql', label: 'Financiën syncen', needs: [{ settingsKey: 'finance' }] },
  { file: '20261028120000_exams_journal.sql', label: 'Examens en Dagboek syncen', needs: [{ settingsKey: 'exams' }, { settingsKey: 'journal' }] },
  { file: '20261028140000_study_groups.sql', label: 'Studiegroep', needs: [{ table: 'study_groups' }, { table: 'study_group_members' }, { table: 'study_group_items' }, { fn: 'join_study_group' }] },
  { file: '20261029120000_study_groups_live.sql', label: 'Studiegroep live en groepsdeadlines', needs: [{ table: 'study_group_tasks' }, { table: 'study_group_task_done' }] },
  { file: '20261029150000_error_reports.sql', label: 'Probleem melden', needs: [{ table: 'error_reports' }] },
  { file: '20261029170000_spaces.sql', label: 'Spaces syncen', needs: [{ settingsKey: 'spaces' }] },
  { file: '20261029190000_inbox.sql', label: 'Universal Inbox syncen', needs: [{ table: 'inbox_items' }] },
  { file: '20261030090000_flows_server.sql', label: 'Flows op de server', needs: [{ fn: 'flows_server_status' }] },
  { file: '20261030120000_modules.sql', label: 'Nieuwe modules syncen (Snel vastleggen, Kennis, Project Hub …)', needs: ['captures', 'briefing', 'knowledge', 'projecthub', 'studylab', 'gaming'].map((settingsKey) => ({ settingsKey })) },
  { file: '20261030150000_teams.sql', label: 'Teams: rollen, uitnodigingen en gedeelde projecten', needs: [{ table: 'team_invites' }, { table: 'team_projects' }, { table: 'team_project_tasks' }, { fn: 'join_team' }] },
  { file: '20261102090000_inbox_v2.sql', label: 'Inbox 2.0: regels en bezorgstatus syncen', needs: [{ fn: 'inbox_merge_delivery' }, { settingsKey: 'inbox' }] },
  { file: '20261102120000_flows_server_agenda.sql', label: 'Flows op de server volgen je lesrooster', needs: [{ fn: 'profiles_server_view' }] },
  { file: '20261102150000_class_teams.sql', label: 'Teams voor je klas', needs: [{ fn: 'find_class_teams' }] },
  { file: '20261103090000_team_gaming.sql', label: 'Gamevrienden: wie speelt en samen spelen', needs: [{ table: 'team_playing' }, { table: 'team_game_plans' }, { table: 'team_game_rsvp' }] },
  { file: '20261103120000_vault.sql', label: 'Vault: tags, verzamelingen en prullenbak syncen', needs: [{ settingsKey: 'vault' }] },
  { file: '20261103150000_push_actions.sql', label: 'Meldingsknoppen: Klaar en Later op je gsm en horloge', needs: [{ fn: 'push_action' }] },
  { file: '20261105090000_darts.sql', label: 'Darts syncen', needs: [{ settingsKey: 'darts' }] },
  { file: '20261106090000_contacts.sql', label: 'Contacten syncen', needs: [{ settingsKey: 'contacts' }] },
  { file: '20261113090000_team_chat.sql', label: 'Teamchat', needs: [{ table: 'team_messages' }] },
  { file: '20261113120000_task_comments.sql', label: 'Opmerkingen en @vermeldingen op taken', needs: [{ table: 'team_task_comments' }] },
  { file: '20261113150000_friends.sql', label: 'Vrienden toevoegen met een code of link', needs: [{ table: 'friend_profiles' }, { table: 'friendships' }] },
  { file: '20261113180000_direct_messages.sql', label: 'Privéberichten tussen vrienden', needs: [{ table: 'dm_messages' }] },
  { file: '20261113210000_presence.sql', label: 'Wie is er online bij vrienden en teams', needs: [{ table: 'user_presence' }] },
  { file: '20261113240000_admin.sql', label: 'Beheeroverzicht voor de beheerder', needs: [{ table: 'nexus_admins' }] },
  { file: '20261114090000_study_together.sql', label: 'Samen studeren met vrienden en teams', needs: [{ table: 'study_sessions' }, { table: 'study_session_members' }] },
  { file: '20261116090000_message_push.sql', label: 'Berichten op je gsm en horloge, met snel antwoorden', needs: [{ table: 'message_push' }] },
  { file: '20261116120000_goals.sql', label: 'Doelen syncen', needs: [{ settingsKey: 'goals' }] },
  { file: '20261116150000_darts_online.sql', label: 'Darts online tegen je vrienden', needs: [{ table: 'darts_online' }] },
  { file: '20261116180000_appointment_invites.sql', label: 'Vrienden uitnodigen voor een afspraak', needs: [{ table: 'appointment_invites' }] },
  { file: '20261116210000_note_shares.sql', label: 'Notities delen met vrienden en teams', needs: [{ table: 'note_shares' }] },
  { file: '20261116230000_free_busy.sql', label: 'Samen vrij moment zoeken met vrienden', needs: [{ table: 'free_busy' }] },
  { file: '20261117090000_card_duels.sql', label: 'Leerkaarten-duel met vrienden', needs: [{ table: 'card_duels' }] },
  { file: '20261117120000_admin_names.sql', label: 'Beheer: e-mailadres bij wie nog geen naam koos', needs: [{ fn: 'nexus_admin_name' }] },
  { file: '20261117140000_admin_users.sql', label: 'Beheer: lijst van alle accounts', needs: [{ fn: 'admin_user_list' }] },
  { file: '20261118090000_birthdays.sql', label: 'Verjaardagen en berichten van NEXUS', needs: [{ table: 'birthdays' }, { table: 'system_messages' }] },
  { file: '20261120090000_task_assigned_push.sql', label: 'Teams: melding als je een taak krijgt', needs: [{ fn: 'team_task_assigned_push' }] },
  { file: '20261124090000_hardening.sql', label: 'Database veiliger en sneller (aanbevolen)', needs: [{ fn: 'nexus_hardening_version' }] },
  { file: '20261125090000_agenda_feed.sql', label: 'Lessen en afspraken in Google Agenda', needs: [{ table: 'agenda_feeds' }, { fn: 'agenda_feed' }] },
  { file: '20261126110000_settings_docs.sql', label: 'Nieuwe apps syncen zonder eigen SQL', needs: [{ fn: 'nexus_settings_docs_version' }] },
  { file: '20261206090000_rpc_lockdown.sql', label: 'Minder databasefuncties bereikbaar zonder login (aanbevolen)', needs: [{ fn: 'nexus_rpc_lockdown_version' }] },
]

/** What nexus_schema_status() returns. */
export interface SchemaStatus {
  tables: string[]
  functions: string[]
  constraints: Record<string, string>
  buckets: string[]
}

export function parseSchemaStatus(value: unknown): SchemaStatus | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [])
  const constraints: Record<string, string> = {}
  if (typeof v.constraints === 'object' && v.constraints !== null) {
    for (const [k, def] of Object.entries(v.constraints)) if (typeof def === 'string') constraints[k] = def
  }
  return { tables: strings(v.tables), functions: strings(v.functions), constraints, buckets: strings(v.buckets) }
}

/** Whether a check constraint (as pg_get_constraintdef writes it) allows this text value. */
function allows(def: string | undefined, value: string): boolean {
  return def !== undefined && def.includes(`'${value}'`)
}

function met(need: SchemaNeed, s: SchemaStatus): boolean {
  if ('table' in need) return s.tables.includes(need.table)
  if ('fn' in need) return s.functions.includes(need.fn)
  if ('bucket' in need) return s.buckets.includes(need.bucket)
  if ('settingsKey' in need) return s.tables.includes('user_settings') && allows(s.constraints.user_settings_key_check, need.settingsKey)
  return s.tables.includes('life_items') && allows(s.constraints.life_items_kind_check, need.lifeKind)
}

/** The steps still to run, in the order of their files. */
export function missingSteps(status: SchemaStatus, steps: SchemaStep[] = SCHEMA_STEPS): SchemaStep[] {
  return steps.filter((step) => !step.needs.every((n) => met(n, status)))
}

/**
 * Without the check function NEXUS can still see which tables exist (one probe each); the steps
 * that only change a constraint stay unknown until the check itself is installed.
 */
export function missingFromTables(present: (table: string) => boolean, steps: SchemaStep[] = SCHEMA_STEPS): { missing: SchemaStep[]; unknown: SchemaStep[] } {
  const missing: SchemaStep[] = []
  const unknown: SchemaStep[] = []
  for (const step of steps) {
    const tables = step.needs.filter((n): n is { table: string } => 'table' in n)
    if (tables.some((n) => !present(n.table))) missing.push(step)
    else if (tables.length < step.needs.length) unknown.push(step)
  }
  return { missing, unknown }
}

/** Every table a probe has to look at in [missingFromTables]. */
export const SCHEMA_TABLES = [...new Set(SCHEMA_STEPS.flatMap((s) => s.needs.flatMap((n) => ('table' in n ? [n.table] : []))))]
