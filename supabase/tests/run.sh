#!/usr/bin/env bash
# Runs every migration in order on a fresh Postgres database, then
# the row-level security tests. Usage: supabase/tests/run.sh <database url>
set -euo pipefail
db="$1"
here="$(cd "$(dirname "$0")" && pwd)"
psql() { command psql "$db" -v ON_ERROR_STOP=1 -q "$@"; }
psql -f "$here/stub.sql"
for file in "$here"/../migrations/*.sql; do
  # pg_cron and pg_net come from the stub; plain Postgres cannot install them.
  sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$file" | psql -f - >/dev/null 2>&1 || {
    echo "Migratie mislukt: $(basename "$file")"
    sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$file" | psql -f -
    exit 1
  }
done
psql -f "$here/rls.sql"
psql -f "$here/flows_server.sql"
psql -f "$here/flows_agenda.sql"
psql -f "$here/teams.sql"
psql -f "$here/class_teams.sql"
psql -f "$here/team_gaming.sql"
psql -f "$here/push_actions.sql"
psql -f "$here/team_chat.sql"
psql -f "$here/task_comments.sql"
psql -f "$here/friends.sql"
psql -f "$here/direct_messages.sql"
psql -f "$here/presence.sql"
psql -f "$here/admin.sql"
psql -f "$here/study_together.sql"
psql -f "$here/message_push.sql"
psql -f "$here/darts_online.sql"
psql -f "$here/appointment_invites.sql"
psql -f "$here/note_shares.sql"
psql -f "$here/free_busy.sql"
psql -f "$here/card_duels.sql"
psql -f "$here/admin_names.sql"
psql -f "$here/admin_users.sql"
psql -f "$here/birthdays.sql"
psql -f "$here/task_assigned_push.sql"
psql -f "$here/agenda_feed.sql"
psql -f "$here/settings_docs.sql"
psql -f "$here/hardening.sql"
psql -f "$here/rpc_lockdown.sql"
# Every migration may run again (Database-check pastes them all at once), also with the test data above.
for file in "$here"/../migrations/*.sql; do
  sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$file" | psql -f - >/dev/null 2>&1 || {
    echo "Migratie kon niet opnieuw lopen: $(basename "$file")"
    sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$file" | psql -f -
    exit 1
  }
done
echo "Databasetests geslaagd"
