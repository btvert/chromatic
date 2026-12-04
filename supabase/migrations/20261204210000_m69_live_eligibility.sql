begin;
create table public.kid_live_eligibility(
 user_id text primary key check(user_id ~ '^[0-9]{1,20}$'),
 state text not null check(state in ('claiming','ready','deleting')),
 session_id text unique,challenge_id text unique,claim_nonce uuid,
 chat_allowed boolean not null default false,memory_allowed boolean not null default false,adult_verified boolean not null default false,
 checked_at timestamptz not null default clock_timestamp(),
 constraint kid_live_refs check((state='claiming' and claim_nonce is not null and session_id is null and challenge_id is null) or
 (state='ready' and claim_nonce is null and ((session_id is not null) <> (challenge_id is not null))) or
 (state='deleting' and claim_nonce is null and not(session_id is not null and challenge_id is not null))),
 constraint kid_live_grants check((state='ready' and session_id is not null) or not(chat_allowed or memory_allowed or adult_verified)),
 constraint kid_live_memory check(not memory_allowed or chat_allowed)
);
alter table public.kid_live_eligibility enable row level security;
revoke all on public.kid_live_eligibility from public,anon,authenticated;
grant select,insert,update,delete on public.kid_live_eligibility to service_role;
create function public.m69_begin_claim(p_user text,p_nonce uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_user is null or p_user !~ '^[0-9]{1,20}$' or p_nonce is null then raise exception 'Invalid claim'; end if;
 insert into public.kid_live_eligibility(user_id,state,claim_nonce) values(p_user,'claiming',p_nonce) on conflict(user_id) do nothing;
 return found;
end $$;
create function public.m69_begin_delete(p_user text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_user is null or p_user !~ '^[0-9]{1,20} raise exception 'Invalid account'; end if;
 insert into public.kid_live_eligibility(user_id,state) values(p_user,'deleting')
 on conflict(user_id) do update set state='deleting',chat_allowed=false,memory_allowed=false,adult_verified=false,checked_at=clock_timestamp()
 where public.kid_live_eligibility.state<>'claiming';
 return found;
end $$;
-- An unresolved provider reference must not be silently discarded by account deletion.
create or replace function public.m6_delete_account(p_user text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if exists(select 1 from public.kid_live_eligibility where user_id=p_user and (state<>'deleting' or session_id is not null or challenge_id is not null)) then raise exception 'Live verification cleanup pending'; end if;
 delete from public.memory_turns where user_id=p_user;
 update public.quota_reservations set memory_user_epoch=null where user_id=p_user and state='reserved';
 delete from public.user_settings where user_id=p_user;
 delete from public.kid_live_eligibility where user_id=p_user and state='deleting' and session_id is null and challenge_id is null;
 return true;
end $$;
revoke all on function public.m69_begin_claim(text,uuid),public.m69_begin_delete(text) from public,anon,authenticated;
grant execute on function public.m69_begin_claim(text,uuid),public.m69_begin_delete(text) to service_role;
notify pgrst,'reload schema';
commit;
 then raise exception 'Invalid account'; end if;
 insert into public.kid_live_eligibility(user_id,state) values(p_user,'deleting')
 on conflict(user_id) do update set state='deleting',chat_allowed=false,memory_allowed=false,adult_verified=false,checked_at=clock_timestamp()
 where public.kid_live_eligibility.state<>'claiming';
 return found;
end $$;
-- An unresolved provider reference must not be silently discarded by account deletion.
create or replace function public.m6_delete_account(p_user text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if exists(select 1 from public.kid_live_eligibility where user_id=p_user and (state<>'deleting' or session_id is not null or challenge_id is not null)) then raise exception 'Live verification cleanup pending'; end if;
 delete from public.memory_turns where user_id=p_user;
 update public.quota_reservations set memory_user_epoch=null where user_id=p_user and state='reserved';
 delete from public.user_settings where user_id=p_user;
 delete from public.kid_live_eligibility where user_id=p_user and state='deleting' and session_id is null and challenge_id is null;
 return true;
end $$;
revoke all on function public.m69_begin_claim(text,uuid),public.m69_begin_delete(text) from public,anon,authenticated;
grant execute on function public.m69_begin_claim(text,uuid),public.m69_begin_delete(text) to service_role;
notify pgrst,'reload schema';
commit;
