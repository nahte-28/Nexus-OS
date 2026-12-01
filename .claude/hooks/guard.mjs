#!/usr/bin/env node
// PreToolUse guard for Claude Code (Edit, Write, MultiEdit, NotebookEdit).
// Blocks two things the project rules forbid (CLAUDE.md):
//  - new lines in apps/web/src/about/changelog.ts (one file per PR in about/entries/ instead)
//  - writing to secret files (.env, .env.local, ..., nexus-update-key.txt); .env.example stays editable
//  - hand edits of package-lock.json (npm writes it; a hand edit breaks npm ci in CI and the session hook)
// Exit code 2 blocks the tool call and shows stderr to Claude.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

export function check(filePath) {
  if (!filePath) return null;
  const path = String(filePath).replaceAll('\\', '/');
  const name = basename(path);

  if (path.endsWith('apps/web/src/about/changelog.ts')) {
    return (
      'changelog.ts krijgt geen nieuwe regels meer (Ethan, 2026-11-27). ' +
      'Maak een eigen bestand apps/web/src/about/entries/<datum>-<korte-naam>.ts ' +
      '(export default { date, title, items } satisfies ChangelogEntry).'
    );
  }

  if (name === 'package-lock.json') {
    return (
      'package-lock.json schrijft npm zelf. Pas package.json aan en draai npm install ' +
      '(of npm install <pakket>@<versie>); bij een merge-conflict: npm install na het oplossen van package.json.'
    );
  }

  const isEnv = /^\.env(\..+)?$/.test(name) && name !== '.env.example';
  if (isEnv || name === 'nexus-update-key.txt') {
    return (
      `${name} bevat geheimen en blijft buiten Claude's bereik. ` +
      'Zet nieuwe variabelen als voorbeeld in .env.example en laat Ethan de echte waarde zelf invullen.'
    );
  }
  return null;
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    return; // Unreadable input: never block on a parsing problem.
  }
  const toolInput = input.tool_input ?? {};
  const reason = check(toolInput.file_path ?? toolInput.notebook_path);
  if (reason) {
    process.stderr.write(reason + '\n');
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]))) main();
