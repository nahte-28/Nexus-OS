-- NEXUS: minder functies bereikbaar via /rest/v1/rpc, naar de beveiligingscheck van 2026-12-04
-- (docs/beveiliging/2026-12-04.md, punt 17). Verandert niets aan wat je ziet of kan; mag opnieuw lopen.
-- Volgt op 20261124090000_hardening.sql.
--
-- 1. De hulpfuncties van rijbeveiliging (are_friends, is_study_group_member, ...) zijn niet meer op
--    te roepen zonder login. Alle beleidsregels die ze gebruiken gelden alleen voor ingelogde
--    gebruikers ("to authenticated"), dus anon heeft ze niet nodig. Zo kan niemand zonder login
--    nog nagaan of twee accounts bevriend zijn.
-- 2. Triggerfuncties in public zijn voor niemand meer als RPC op te roepen (nexus_private is al dicht). Triggers zelf blijven werken:
--    Postgres controleert het uitvoerrecht niet wanneer een trigger afgaat.
-- De functies met een eenmalige code (agenda_feed, push_action, message_reply*) blijven open.

-- 1. Hulpfuncties van rijbeveiliging: alleen nog voor ingelogd en de server.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array['are_friends', 'is_study_group_member', 'study_group_can_edit',
        'study_group_can_manage', 'study_group_role', 'is_nexus_admin', 'note_share_right'])
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

-- 2. Triggerfuncties: geen RPC.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- Voor Database-check: deze stap is gelopen.
create or replace function public.nexus_rpc_lockdown_version()
returns int language sql immutable set search_path = public as $$ select 1 $$;
revoke execute on function public.nexus_rpc_lockdown_version() from public, anon;
grant execute on function public.nexus_rpc_lockdown_version() to authenticated;
