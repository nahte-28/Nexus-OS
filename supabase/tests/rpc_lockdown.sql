-- Minder functies via /rpc (20261206090000_rpc_lockdown.sql).
\set ON_ERROR_STOP 1
reset role;
do $$
declare n int;
begin
  -- 1. Hulpfuncties: niet zonder login, wel ingelogd.
  if has_function_privilege('anon', 'public.are_friends(uuid, uuid)', 'execute') then raise exception 'anon kan are_friends nog'; end if;
  if has_function_privilege('anon', 'public.is_study_group_member(uuid)', 'execute') then raise exception 'anon kan is_study_group_member nog'; end if;
  if not has_function_privilege('authenticated', 'public.are_friends(uuid, uuid)', 'execute') then raise exception 'ingelogd kan are_friends niet meer'; end if;
  if not has_function_privilege('authenticated', 'public.is_study_group_member(uuid)', 'execute') then raise exception 'ingelogd kan is_study_group_member niet meer'; end if;

  -- Met een eenmalige code blijft het werken zonder login.
  if not has_function_privilege('anon', 'public.push_action(text, text, text)', 'execute') then raise exception 'push_action zonder login werkt niet meer'; end if;
  if not has_function_privilege('anon', 'public.agenda_feed(text)', 'execute') then raise exception 'agenda_feed zonder login werkt niet meer'; end if;

  -- Geen enkele SECURITY DEFINER-functie meer open voor anon, buiten de functies met een code.
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
      and p.proname <> all (array['message_reply_keys', 'message_reply', 'push_action', 'agenda_feed']);
  if n > 0 then raise exception '% SECURITY DEFINER-functies nog open voor anon', n; end if;

  -- 2. Triggerfuncties: voor niemand als RPC.
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prorettype = 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  if n > 0 then raise exception '% triggerfuncties nog op te roepen als RPC', n; end if;
end $$;

-- 3. Rijbeveiliging met de hulpfuncties werkt nog voor ingelogde gebruikers.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000010c1', 'lock-a@example.com') on conflict do nothing;
set role authenticated;
set test.uid = '00000000-0000-0000-0000-0000000010c1';
select count(*) from public.study_groups;
select public.are_friends('00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-0000000010c2');
select public.nexus_rpc_lockdown_version();
reset role;

-- 4. Zonder login: een tabel met zulke regels lezen geeft niets, geen fout.
set role anon;
do $$ begin
  if (select count(*) from public.study_groups) <> 0 then raise exception 'anon ziet studiegroepen'; end if;
end $$;
reset role;
