#!/usr/bin/env node
// PostToolUse hook for Claude Code (Edit, Write, MultiEdit).
// After a change to a migration, a SQL test, run.sh or SCHEMA_STEPS, runs the same check as
// `npm run sql:check` (scripts/sql.mjs, also in CI) so a missing step or test shows up right away
// instead of in CI. Exit code 2 shows stderr to Claude; the edit itself is already done.
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrations, problems } from '../../scripts/sql.mjs';

const root = join(fileURLToPath(import.meta.url), '..', '..', '..');

/** True for the files the SQL workflow ties together (CLAUDE.md, "SQL-werkwijze"). */
export function relevant(filePath) {
  if (!filePath) return false;
  const path = String(filePath).replaceAll('\\', '/');
  return (
    /(^|\/)supabase\/migrations\/[^/]+\.sql$/.test(path) ||
    /(^|\/)supabase\/tests\/[^/]+\.(sql|sh)$/.test(path) ||
    path.endsWith('packages/core/src/schemaCheck.ts')
  );
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    return; // Unreadable input: never fail on a parsing problem.
  }
  if (!relevant(input.tool_input?.file_path)) return;
  const testsDir = join(root, 'supabase', 'tests');
  const found = problems({
    files: migrations(),
    tests: readdirSync(testsDir).filter((f) => f.endsWith('.sql')),
    runSh: readFileSync(join(testsDir, 'run.sh'), 'utf8'),
    schemaCheck: readFileSync(join(root, 'packages', 'core', 'src', 'schemaCheck.ts'), 'utf8'),
  });
  if (found.length) {
    process.stderr.write(
      'SQL-werkwijze nog niet rond (zie CLAUDE.md of /nieuwe-migratie; geen probleem als je dit nu nog doet):\n' +
        found.map((p) => `- ${p}`).join('\n') +
        '\n',
    );
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]))) main();
