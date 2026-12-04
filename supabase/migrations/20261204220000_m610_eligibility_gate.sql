begin;
-- Service-role-only freshness and session binding; no browser-provided eligibility.
create function public.m610_sync(p_user text,p_session text,p_checked timestamptz,p_chat boolean,p_memory boolean,p_adult boolean) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_checked is null or p_checked>clock_timestamp()+interval '5 seconds' or p_checked<clock_timestamp()-interval '30 seconds' or p_chat is null or p_memory is null or p_adult is null then return false; end if;
 update public.kid_live_eligibility set chat_allowed=p_chat,memory_allowed=p_chat and p_memory,adult_verified=p_adult,checked_at=p_checked
 where user_id=p_user and state='ready' and session_id=p_session and challenge_id is null and checked_at<=p_checked;
 return found;
end $$;
create function public.m610_gate(p_user text,p_session text,p_adult boolean,p_memory boolean) returns text language plpgsql security invoker set search_path='' as $$
declare r public.kid_live_eligibility%rowtype;
begin
 if p_adult is null or p_memory is null then return 'eligibility'; end if;
 select * into r from public.kid_live_eligibility where user_id=p_user;
 if not found then
  if p_session is null and not p_adult and not p_memory then return 'ok'; end if;
  return 'eligibility';
 end if;
 if r.state<>'ready' or r.session_id is null or r.session_id is distinct from p_session or r.challenge_id is not null or not r.chat_allowed or r.checked_at>clock_timestamp()+interval '5 seconds' or r.checked_at<clock_timestamp()-interval '60 seconds' or (p_adult and not r.adult_verified) or (p_memory and not r.memory_allowed) then return 'eligibility'; end if;
 return 'ok';
end $$;
create function public.m610_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text,p_choice text,p_parent text,p_private boolean,p_session text,p_adult boolean,p_memory boolean) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if public.m610_gate(p_user,p_session,p_adult,p_memory)<>'ok' then return jsonb_build_object('ok',false,'reason','eligibility'); end if;
 if p_private is null or (p_adult and (not p_private or p_memory or p_request not like 'i:%')) or (p_private and p_memory) then return jsonb_build_object('ok',false,'reason','visibility'); end if;
 if not p_private and exists(select 1 from public.guild_settings where guild_id=p_guild and response_visibility='private-only') then return jsonb_build_object('ok',false,'reason','visibility'); end if;
 -- Legacy admission's private bit also disables history. Keep actual delivery separate
 -- in the bot so general public output without memory remains available.
 return public.m67_reserve(p_request,p_guild,p_user,p_channel,p_roles,p_prompt_bytes,p_funding,p_choice,p_parent,p_private or not p_memory);
end $$;
revoke all on function public.m610_sync(text,text,timestamptz,boolean,boolean,boolean),public.m610_gate(text,text,boolean,boolean),public.m610_reserve(text,text,text,text,text[],integer,text,text,text,boolean,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.m610_sync(text,text,timestamptz,boolean,boolean,boolean),public.m610_gate(text,text,boolean,boolean),public.m610_reserve(text,text,text,text,text[],integer,text,text,text,boolean,text,boolean,boolean) to service_role;
-- Recheck live memory permission under the same transaction lock as settlement.
create function public.m610_finish(p_request text,p_outcome text,p_input integer,p_output integer,p_latency integer,p_error text,p_envelope jsonb,p_bytes integer,p_session text) returns boolean language plpgsql security invoker set search_path='' as $$
declare u text;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 select user_id into u from public.quota_reservations where request_id=p_request;
 if p_envelope is not null and (u is null or public.m610_gate(u,p_session,false,true)<>'ok') then
  p_envelope:=null;p_bytes:=null;
 end if;
 return public.m6_finish(p_request,p_outcome,p_input,p_output,p_latency,p_error,p_envelope,p_bytes);
end $$;
revoke all on function public.m610_finish(text,text,integer,integer,integer,text,jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.m610_finish(text,text,integer,integer,integer,text,jsonb,integer,text) to service_role;
notify pgrst,'reload schema';
commit;
