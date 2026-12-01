-- M5 context, privacy and usage. Existing credentials and quota history preserved.
alter table public.guild_settings add column allowed_funding text not null default 'both' check(allowed_funding in ('both','guild','personal')), add column memory_epoch bigint not null default 0;
alter table public.user_settings add column memory_epoch bigint not null default 0;
alter table public.quota_reservations add column channel_id text, add column memory_user_epoch bigint, add column memory_guild_epoch bigint;
alter table public.usage_events add column error_code text, add column usage_known boolean not null default false;
update public.usage_events set usage_known=true where status='success';
create table public.memory_preferences(guild_id text references public.guild_settings on delete cascade,user_id text references public.user_settings on delete cascade,enabled boolean not null default false,primary key(guild_id,user_id));
create table public.memory_turns(request_id text primary key references public.quota_reservations on delete cascade,guild_id text not null references public.guild_settings on delete cascade,channel_id text not null,user_id text not null references public.user_settings on delete cascade,funding_source text not null check(funding_source in ('personal','guild')),envelope jsonb not null check(jsonb_typeof(envelope)='object' and octet_length(envelope::text)<=24000),byte_budget integer not null check(byte_budget between 128 and 12352),created_at timestamptz not null default clock_timestamp(),expires_at timestamptz not null);
create index memory_scope on public.memory_turns(guild_id,channel_id,user_id,funding_source,created_at desc);
create index memory_expiry on public.memory_turns(expires_at);
create index memory_user on public.memory_turns(user_id,guild_id);
create index memory_pref_user on public.memory_preferences(user_id);
alter table public.memory_preferences enable row level security;
alter table public.memory_turns enable row level security;
revoke all on public.memory_preferences,public.memory_turns from public,anon,authenticated;
grant select,insert,update,delete on public.memory_preferences,public.memory_turns to service_role;

-- Serialize guild memory changes with admission/finish. Disable clears history and invalidates pending writes.
create function public.m5_guild_memory_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.memory_enabled is distinct from new.memory_enabled then
  new.memory_epoch:=old.memory_epoch+1;
  if not new.memory_enabled then delete from public.memory_turns where guild_id=old.guild_id; end if;
 end if;
 return new;
end $$;
create trigger m5_guild_memory_guard before update of memory_enabled on public.guild_settings for each row execute function public.m5_guild_memory_guard();

create function public.m5_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 s public.guild_settings%rowtype;
 t timestamptz;
 payer text;
 input_budget integer;
 output_budget integer;
 tokens integer;
 role_limit integer;
 history jsonb:='[]'::jsonb;
 turn record;
 ug bigint;
 gg bigint;
 remember boolean:=false;
 rp record;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 t := clock_timestamp();
 if p_request is null or p_request !~ '^[im]:[0-9]{1,20}$' or p_guild is null or p_user is null or p_user !~ '^[0-9]{1,20}$' or p_channel is null or p_roles is null or cardinality(p_roles)>250 or p_prompt_bytes is null or p_prompt_bytes<1 then
  return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if abs(extract(epoch from t)*1000-(substring(p_request from 3)::numeric / 4194304 + 1420070400000))>300000 then return jsonb_build_object('ok',false,'reason','stale'); end if;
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
 select preferred_funding into payer from public.user_settings where user_id=p_user;
 payer:=coalesce(p_funding,payer,s.funding_source);
 if payer is null or payer not in ('personal','guild') then return jsonb_build_object('ok',false,'reason','funding'); end if;
 if s.allowed_funding<>'both' and s.allowed_funding<>payer then return jsonb_build_object('ok',false,'reason','funding'); end if;
 select memory_epoch into ug from public.user_settings where user_id=p_user;
 gg:=s.memory_epoch;
 remember:=s.memory_enabled and coalesce((select enabled from public.memory_preferences where guild_id=p_guild and user_id=p_user),false);
 if remember then
  for turn in select request_id,envelope,byte_budget from public.memory_turns where guild_id=p_guild and channel_id=p_channel and user_id=p_user and funding_source=payer and expires_at>t order by created_at desc,request_id desc limit 5 loop
   exit when input_budget+turn.byte_budget>least(s.input_limit,8192) or input_budget+turn.byte_budget+output_budget>least(s.context_limit,8192);
   input_budget:=input_budget+turn.byte_budget;
   history:=jsonb_build_array(jsonb_build_object('request_id',turn.request_id,'envelope',turn.envelope,'byte_budget',turn.byte_budget))||history;
  end loop;
 end if;
 tokens:=input_budget+output_budget;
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
 insert into public.quota_reservations(request_id,guild_id,user_id,reserved_tokens,role_ids,model,funding_source,created_at,expires_at,channel_id,memory_user_epoch,memory_guild_epoch)
 values(p_request,p_guild,p_user,tokens,p_roles,s.model,payer,t,t+interval '90 seconds',p_channel,case when remember then ug end,case when remember then gg end);
 return jsonb_build_object('ok',true,'model',s.model,'instructions',s.system_instructions,'output_limit',output_budget,'funding',payer,'reserved_tokens',tokens,'history',history,'remember',remember);
end $$;


-- Old admission is deliberately unavailable to API clients after cutover.
revoke execute on function public.m4_reserve(text,text,text,text,text[],integer,text) from service_role,public,anon,authenticated;

create function public.m5_memory(p_user text,p_guild text,p_channel text,p_action text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_user is null or p_user !~ '^[0-9]{1,20}$' or p_action is null or p_action not in ('on','off','clear','reset') then raise exception 'Invalid memory action'; end if;
 if p_action in ('on','off') and p_guild is null then raise exception 'Guild required'; end if;
 if p_action='reset' and (p_guild is null or p_channel is null) then raise exception 'Channel required'; end if;
 if p_action='on' and not exists(select 1 from public.guild_settings where guild_id=p_guild and memory_enabled) then return false; end if;
 insert into public.user_settings(user_id) values(p_user) on conflict do nothing;
 update public.user_settings set memory_epoch=memory_epoch+1 where user_id=p_user;
 if p_action in ('on','off') then
  insert into public.memory_preferences(guild_id,user_id,enabled) values(p_guild,p_user,p_action='on') on conflict(guild_id,user_id) do update set enabled=excluded.enabled;
 end if;
 if p_action<>'on' then delete from public.memory_turns where user_id=p_user and (p_guild is null or guild_id=p_guild) and (p_action<>'reset' or channel_id=p_channel); end if;
 return true;
end $$;
create function public.m5_clear_guild(p_guild text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 update public.guild_settings set memory_epoch=memory_epoch+1 where guild_id=p_guild;
 delete from public.memory_turns where guild_id=p_guild;
 return true;
end $$;

-- Guild settings writes use this RPC to acquire the same lock before the row update.
create function public.m5_settings(p_guild text,p_settings jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 insert into public.guild_settings(guild_id) values(p_guild) on conflict do nothing;
 update public.guild_settings set enabled=(p_settings->>'enabled')::boolean,model=p_settings->>'model',prefix=p_settings->>'prefix',allowed_channels=array(select jsonb_array_elements_text(p_settings->'allowed_channels')),funding_source=p_settings->>'funding_source',allowed_funding=p_settings->>'allowed_funding',memory_enabled=(p_settings->>'memory_enabled')::boolean,system_instructions=p_settings->>'system_instructions',context_limit=(p_settings->>'context_limit')::integer,input_limit=(p_settings->>'input_limit')::integer,output_limit=(p_settings->>'output_limit')::integer,cooldown_seconds=(p_settings->>'cooldown_seconds')::integer,user_rpm=(p_settings->>'user_rpm')::integer,guild_rpm=(p_settings->>'guild_rpm')::integer,guild_concurrency=(p_settings->>'guild_concurrency')::integer,user_daily_tokens=(p_settings->>'user_daily_tokens')::integer,guild_daily_tokens=(p_settings->>'guild_daily_tokens')::integer where guild_id=p_guild;
 return true;
end $$;

create function public.m5_finish(p_request text,p_outcome text,p_input integer,p_output integer,p_latency integer,p_error text,p_envelope jsonb,p_bytes integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.quota_reservations%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 select * into r from public.quota_reservations where request_id=p_request for update;
 if not found then return false; end if;
 if r.state<>'reserved' then return true; end if;
 if not public.m4_finish(p_request,p_outcome,p_input,p_output,p_latency) then return false; end if;
 update public.usage_events set usage_known=p_outcome='success',error_code=case when p_error in ('key','balance','throttle','timeout','model','provider','usage') then p_error else null end where request_id=p_request;
 if p_outcome='success' and p_envelope is not null and p_bytes between 128 and 12352 and r.expires_at>clock_timestamp() and r.memory_user_epoch is not null and exists(select 1 from public.guild_settings g join public.user_settings u on u.user_id=r.user_id join public.memory_preferences m on m.guild_id=g.guild_id and m.user_id=u.user_id where g.guild_id=r.guild_id and g.memory_enabled and g.enabled and m.enabled and g.memory_epoch=r.memory_guild_epoch and u.memory_epoch=r.memory_user_epoch and r.channel_id=any(g.allowed_channels)) then
  insert into public.memory_turns(request_id,guild_id,channel_id,user_id,funding_source,envelope,byte_budget,expires_at) values(r.request_id,r.guild_id,r.channel_id,r.user_id,r.funding_source,p_envelope,p_bytes,clock_timestamp()+interval '24 hours');
  delete from public.memory_turns where request_id in (select request_id from public.memory_turns where guild_id=r.guild_id and channel_id=r.channel_id and user_id=r.user_id and funding_source=r.funding_source order by created_at desc,request_id desc offset 5);
 end if;
 return true;
end $$;

create function public.m5_usage(p_user text,p_guild text,p_days integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if (p_user is null)=(p_guild is null) or p_days is null or p_days not in (1,7,30) then raise exception 'Invalid usage scope'; end if;
 select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) into result from (
 select r.funding_source as funding,count(*) as requests,count(*) filter(where e.status='success') as successes,count(*) filter(where e.status='failure' or (r.state='reserved' and r.expires_at<=clock_timestamp())) as failures,count(*) filter(where r.state='released') as released,count(*) filter(where r.state='reserved' and r.expires_at>clock_timestamp()) as pending,count(*) filter(where (e.request_id is not null and not e.usage_known) or (r.state='reserved' and r.expires_at<=clock_timestamp())) as unknown,coalesce(sum(e.input_tokens) filter(where e.usage_known),0) as input_tokens,coalesce(sum(e.output_tokens) filter(where e.usage_known),0) as output_tokens,coalesce(round(avg(e.latency_ms)),0) as latency_ms,coalesce(sum(coalesce(r.charged_tokens,r.reserved_tokens)) filter(where r.created_at>clock_timestamp()-interval '24 hours'),0) as quota_24h
 from public.quota_reservations r left join public.usage_events e using(request_id) where (p_user is null or r.user_id=p_user) and (p_guild is null or r.guild_id=p_guild) and r.created_at>clock_timestamp()-make_interval(days=>p_days) group by r.funding_source
 ) a;
 return result;
end $$;
create function public.m5_cleanup() returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 delete from public.memory_turns where request_id in(select request_id from public.memory_turns where expires_at<=clock_timestamp() order by expires_at limit 500);
 delete from public.quota_reservations where request_id in(select request_id from public.quota_reservations where created_at<clock_timestamp()-interval '30 days' and (state<>'reserved' or expires_at<=clock_timestamp()) order by created_at limit 500);
 return true;
end $$;
revoke all on function public.m5_reserve(text,text,text,text,text[],integer,text) from public,anon,authenticated;
grant execute on function public.m5_reserve(text,text,text,text,text[],integer,text) to service_role;
revoke all on function public.m5_finish(text,text,integer,integer,integer,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.m5_finish(text,text,integer,integer,integer,text,jsonb,integer) to service_role;
revoke all on function public.m5_memory(text,text,text,text) from public,anon,authenticated;
grant execute on function public.m5_memory(text,text,text,text) to service_role;
revoke all on function public.m5_clear_guild(text) from public,anon,authenticated;
grant execute on function public.m5_clear_guild(text) to service_role;
revoke all on function public.m5_settings(text,jsonb) from public,anon,authenticated;
grant execute on function public.m5_settings(text,jsonb) to service_role;
revoke all on function public.m5_usage(text,text,integer) from public,anon,authenticated;
grant execute on function public.m5_usage(text,text,integer) to service_role;
revoke all on function public.m5_cleanup() from public,anon,authenticated;
grant execute on function public.m5_cleanup() to service_role;
revoke all on function public.m5_guild_memory_guard() from public,anon,authenticated;
notify pgrst,'reload schema';
