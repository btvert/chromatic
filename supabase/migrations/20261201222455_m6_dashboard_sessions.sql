-- Revocable dashboard sessions; only opaque SHA-256 hashes and Discord identity metadata.
create table public.dashboard_sessions(session_hash text primary key check(session_hash ~ '^[a-f0-9]{64}$'),user_id text not null check(user_id ~ '^[0-9]{1,20}$'),expires_at timestamptz not null);
create index dashboard_sessions_expiry on public.dashboard_sessions(expires_at);
create index dashboard_sessions_user on public.dashboard_sessions(user_id);
alter table public.dashboard_sessions enable row level security;
revoke all on public.dashboard_sessions from public,anon,authenticated;
grant select,insert,update,delete on public.dashboard_sessions to service_role;
create or replace function public.m6_delete_account(p_user text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 delete from public.dashboard_sessions where user_id=p_user;
 delete from public.memory_turns where user_id=p_user;
 update public.quota_reservations set memory_user_epoch=null where user_id=p_user and state='reserved';
 delete from public.user_settings where user_id=p_user;
 return true;
end $$;
create function public.m6_cleanup() returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform public.m5_cleanup();
 delete from public.dashboard_sessions where session_hash in(select session_hash from public.dashboard_sessions where expires_at<=clock_timestamp() order by expires_at limit 500);
 return true;
end $$;
revoke all on function public.m6_cleanup() from public,anon,authenticated;
grant execute on function public.m6_cleanup() to service_role;
notify pgrst,'reload schema';
