#!/usr/bin/env node
// SQL housekeeping for NEXUS (CLAUDE.md, "SQL-werkwijze").
//
//   node scripts/sql.mjs bundle [dir]  Copies every migration to <dir> and writes
//                                      <dir>/alles-in-een-keer.sql (all migrations, sorted).
//                                      Default dir: /mnt/project-files/supabase
//   node scripts/sql.mjs check         Fails when a migration has no SCHEMA_STEPS step or no test,
//                                      or a test is missing from supabase/tests/run.sh (used in CI).
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const migrationsDir = join(root, 'supabase', 'migrations');
const testsDir = join(root, 'supabase', 'tests');

// Migrations from before the rule "one test per migration"; rls.sql covers their basics.
// Don't add to this list: a new migration gets supabase/tests/<name>.sql.
const NO_OWN_TEST = new Set([
  'notes', 'connect', 'settings', 'flows', 'push', 'life', 'life_appointments', 'files',
  'grades_habits', 'flashcards', 'budget', 'finance', 'exams_journal', 'study_groups',
  'schema_check', 'study_groups_live', 'error_reports', 'spaces', 'inbox', 'modules', 'inbox_v2',
  'flows_server_agenda', 'vault', 'darts', 'contacts', 'goals',
]);
// Budget was folded into Financiën; its table check lives in the finance step.
const NO_STEP = new Set(['20261028090000_budget.sql']);
// Test helpers that run.sh loads in its own way.
const NOT_A_TEST = new Set(['stub.sql']);

export function migrations() {
  return readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
}

/** The text of alles-in-een-keer.sql for the given migrations ({ name, sql }). */
export function bundle(files) {
  const head =
    '-- NEXUS: alle SQL-stappen in één keer (alle migraties van supabase/migrations, op volgorde).\n' +
    '-- Elke stap mag opnieuw lopen, ook als je ze al eens uitvoerde. Plak in Supabase › SQL Editor › New query en klik Run.\n';
  return head + files.map(({ name, sql }) => `\n-- ===== ${name} =====\n${sql.replace(/\s*$/, '\n')}`).join('');
}

/** Problems that would break the SQL workflow; empty when everything is in place. */
export function problems({ files, tests, runSh, schemaCheck }) {
  const out = [];
  for (const file of files) {
    const name = file.replace(/^\d+_/, '').replace(/\.sql$/, '');
    if (!NO_STEP.has(file) && !schemaCheck.includes(`'${file}'`)) {
      out.push(`${file}: geen stap in SCHEMA_STEPS (packages/core/src/schemaCheck.ts)`);
    }
    if (!NO_OWN_TEST.has(name) && !tests.includes(`${name}.sql`)) {
      out.push(`${file}: geen test supabase/tests/${name}.sql`);
    }
  }
  for (const test of tests) {
    if (!NOT_A_TEST.has(test) && !runSh.includes(`/${test}"`)) {
      out.push(`supabase/tests/${test}: niet opgenomen in supabase/tests/run.sh`);
    }
  }
  return out;
}

function main([command, dir = '/mnt/project-files/supabase']) {
  const files = migrations();
  if (command === 'bundle') {
    mkdirSync(dir, { recursive: true });
    for (const file of files) copyFileSync(join(migrationsDir, file), join(dir, file));
    const text = bundle(files.map((name) => ({ name, sql: readFileSync(join(migrationsDir, name), 'utf8') })));
    writeFileSync(join(dir, 'alles-in-een-keer.sql'), text);
    console.log(`${files.length} migraties gekopieerd en gebundeld in ${join(dir, 'alles-in-een-keer.sql')}`);
  } else if (command === 'check') {
    const found = problems({
      files,
      tests: readdirSync(testsDir).filter((f) => f.endsWith('.sql')),
      runSh: readFileSync(join(testsDir, 'run.sh'), 'utf8'),
      schemaCheck: readFileSync(join(root, 'packages', 'core', 'src', 'schemaCheck.ts'), 'utf8'),
    });
    if (found.length) {
      console.error(found.join('\n'));
      process.exit(1);
    }
    console.log(`SQL-werkwijze in orde: ${files.length} migraties met stap en test.`);
  } else {
    console.error('Gebruik: node scripts/sql.mjs bundle [map] | check');
    process.exit(2);
  }
}

if (process.argv[1] && basename(process.argv[1]) === 'sql.mjs') main(process.argv.slice(2));
