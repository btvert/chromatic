-- M4: service-only quota ledger, atomic admission and reconciliation.
alter table public.guild_settings
 add column user_rpm integer not null default 6 check(user_rpm between 1 and 30),
 add column guild_rpm integer not null default 30 check(guild_rpm between 1 and 120),
 add column guild_concurrency integer not null default 2 check(guild_concurrency between 1 and 8),
 add column user_daily_tokens integer not null default 50000 check(user_daily_tokens between 1024 and 200000),
 add column guild_daily_tokens integer not null default 250000 check(guild_daily_tokens between 1024 and 1000000);
alter table public.quota_reservations
 add column role_ids text[] not null default '{}',
 add column charged_tokens integer check(charged_tokens >= 0),
 add column model text,
 add column funding_source text check(funding_source in ('personal','guild'));
create index quota_time on public.quota_reservations(created_at);
create index quota_user_time on public.quota_reservations(user_id,created_at);
create index quota_active on public.quota_reservations(expires_at) where state='reserved';

-- All admission decisions serialize on a short transaction lock, including global caps.
-- No prompt or credential is persisted; p_prompt_bytes is a conservative token upper bound.
create function public.m4_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 s public.guild_settings%rowtype;
 t timestamptz;
 payer text;
 input_budget integer;
 output_budget integer;
 tokens integer;
 role_limit integer;
 rp record;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 t := clock_timestamp();
 if p_request is null or p_request !~ '^[im]:[0-9]{1,20}$' or p_guild is null or p_user is null or p_user !~ '^[0-9]{1,20}$' or p_channel is null or p_roles is null or cardinality(p_roles)>250 or p_prompt_bytes is null or p_prompt_bytes<1 then
  return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if exists(select 1 from public.quota_reservations where request_id=p_request) then return jsonb_build_object('ok',false,'reason','duplicate'); end if;
 select * into s from public.guild_settings where guild_id=p_guild;
 if not found or not s.enabled or s.model is null or s.model not in ('gpt-4o-mini','gpt-4o','gpt-4.1-mini','gpt-4.1') or not (p_channel=any(s.allowed_channels)) then
  return jsonb_build_object('ok',false,'reason','channel_or_guild');
 end if;
 if exists(select 1 from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and not allowed)
 or not exists(select 1 from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and allowed) then
  return jsonb_build_object('ok',false,'reason','role');
 end if;
 input_budget:=p_prompt_bytes+octet_length(s.system_instructions)+128;
 output_budget:=least(s.output_limit,1024);
 if p_prompt_bytes>4096 or octet_length(s.system_instructions)>4096 or input_budget>least(s.input_limit,8192) or input_budget+output_budget>least(s.context_limit,8192) then
  return jsonb_build_object('ok',false,'reason','input_limit');
 end if;
 tokens:=input_budget+output_budget;
 select preferred_funding into payer from public.user_settings where user_id=p_user;
 payer:=coalesce(p_funding,payer,s.funding_source);
 if payer is null or payer not in ('personal','guild') then return jsonb_build_object('ok',false,'reason','funding'); end if;
 if exists(select 1 from public.quota_reservations where guild_id=p_guild and user_id=p_user and created_at>t-make_interval(secs=>greatest(2,least(s.cooldown_seconds,300)))) then return jsonb_build_object('ok',false,'reason','cooldown'); end if;
 select min(requests_per_minute) into role_limit from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and allowed;
 if (select count(*) from public.quota_reservations where guild_id=p_guild and user_id=p_user and created_at>t-interval '1 minute')>=least(s.user_rpm,coalesce(role_limit,s.user_rpm)) then return jsonb_build_object('ok',false,'reason','user_rate'); end if;
 for rp in select role_id,requests_per_minute from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and allowed and requests_per_minute is not null loop
  if (select count(*) from public.quota_reservations where guild_id=p_guild and rp.role_id=any(role_ids) and created_at>t-interval '1 minute')>=rp.requests_per_minute then return jsonb_build_object('ok',false,'reason','role_rate'); end if;
 end loop;
 if (select count(*) from public.quota_reservations where guild_id=p_guild and created_at>t-interval '1 minute')>=s.guild_rpm or (select count(*) from public.quota_reservations where created_at>t-interval '1 minute')>=240 then return jsonb_build_object('ok',false,'reason','rate'); end if;
 if exists(select 1 from public.quota_reservations where user_id=p_user and state='reserved' and expires_at>t)
 or (select count(*) from public.quota_reservations where guild_id=p_guild and state='reserved' and expires_at>t)>=s.guild_concurrency
 or (select count(*) from public.quota_reservations where state='reserved' and expires_at>t)>=16 then return jsonb_build_object('ok',false,'reason','concurrency'); end if;
 if (select coalesce(sum(coalesce(charged_tokens,reserved_tokens)),0) from public.quota_reservations where guild_id=p_guild and user_id=p_user and created_at>t-interval '24 hours')+tokens>s.user_daily_tokens
 or (select coalesce(sum(coalesce(charged_tokens,reserved_tokens)),0) from public.quota_reservations where guild_id=p_guild and created_at>t-interval '24 hours')+tokens>s.guild_daily_tokens
 or (select coalesce(sum(coalesce(charged_tokens,reserved_tokens)),0) from public.quota_reservations where created_at>t-interval '24 hours')+tokens>2000000 then return jsonb_build_object('ok',false,'reason','token_budget'); end if;
 insert into public.quota_reservations(request_id,guild_id,user_id,reserved_tokens,role_ids,model,funding_source,created_at,expires_at)
 values(p_request,p_guild,p_user,tokens,p_roles,s.model,payer,t,t+interval '90 seconds');
 return jsonb_build_object('ok',true,'model',s.model,'instructions',s.system_instructions,'output_limit',output_budget,'funding',payer,'reserved_tokens',tokens);
end $$;

-- Repeated finishes are harmless. Unknown provider outcomes retain the reservation charge.
create function public.m4_finish(p_request text,p_outcome text,p_input integer,p_output integer,p_latency integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare r public.quota_reservations%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_outcome is null or p_outcome not in ('release','success','failure') or p_latency is null or p_latency<0 or p_input is null or p_output is null or p_input<0 or p_output<0 or p_input>1000000 or p_output>1000000 then raise exception 'Invalid reconciliation'; end if;
 select * into r from public.quota_reservations where request_id=p_request for update;
 if not found then return false; end if;
 if r.state<>'reserved' then return true; end if;
 update public.quota_reservations set state=case when p_outcome='release' then 'released' else 'settled' end,
 charged_tokens=case when p_outcome='release' then 0 when p_outcome='success' then p_input+p_output else greatest(r.reserved_tokens,p_input+p_output) end
 where request_id=p_request;
 if p_outcome<>'release' then
 insert into public.usage_events(request_id,model,funding_source,input_tokens,output_tokens,latency_ms,status)
 values(p_request,r.model,r.funding_source,p_input,p_output,p_latency,p_outcome);
 end if;
 return true;
end $$;
revoke all on function public.m4_reserve(text,text,text,text,text[],integer,text) from public,anon,authenticated;
revoke all on function public.m4_finish(text,text,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.m4_reserve(text,text,text,text,text[],integer,text) to service_role;
grant execute on function public.m4_finish(text,text,integer,integer,integer) to service_role;
notify pgrst, 'reload schema';
