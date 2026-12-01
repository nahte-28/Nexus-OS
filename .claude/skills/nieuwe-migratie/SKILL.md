---
name: nieuwe-migratie
description: Make a new NEXUS Supabase migration with everything the SQL workflow needs - migration, RLS test, run.sh line, SCHEMA_STEPS step and the bundle for Ethan. Use when Ethan types /nieuwe-migratie.
disable-model-invocation: true
argument-hint: <korte-naam> <wat de migratie doet>
---

# Nieuwe migratie

Arguments: `$ARGUMENTS` (first word: short snake_case name, rest: what it is for).
Read `nexus-security` first; it holds the RLS rules. Then do every step below, in order.

1. **Migration**: `supabase/migrations/<YYYYMMDDHHMMSS>_<naam>.sql`, a timestamp later than the
   newest file there. Start with a Dutch comment: what it does, "Mag opnieuw lopen.", and which
   migration it follows. Re-runnable: `create table if not exists`, `drop policy if exists` before
   each `create policy`, `create or replace function`. RLS on every table, policies
   `to authenticated` with `(select auth.uid()) = user_id`. No plpgsql `select … into` in public
   functions. `security definer` functions get `set search_path = public` and explicit grants.
   Example: `supabase/migrations/20261125090000_agenda_feed.sql`.
2. **Test**: `supabase/tests/<naam>.sql` with two users, proving user B cannot read, change or
   delete user A's rows, and that anon gets nothing. Example: `supabase/tests/agenda_feed.sql`.
3. **run.sh**: add `psql -f "$here/<naam>.sql"` at the end of `supabase/tests/run.sh`.
4. **SCHEMA_STEPS**: add `{ file, label, needs }` in `packages/core/src/schemaCheck.ts`, label in
   Dutch (what Ethan gets), needs = the new tables (`table`), functions (`fn`) or settings keys.
5. **Check**: `npm run sql:check` and `npm test -w @nexus/core` must pass.
6. **Bundle**: `npm run sql:bundle` (copies to `/mnt/project-files/supabase/` and rewrites
   `alles-in-een-keer.sql`).
7. **Tell Ethan**, in the reply and in the PR: Supabase › SQL Editor › New query › paste the new
   migration (or `alles-in-een-keer.sql`) › Run. If Supabase warns, "Run without RLS" only when he
   asks. Never run SQL on the production database yourself.
