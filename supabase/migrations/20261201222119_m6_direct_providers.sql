-- M6 direct-provider beta. Existing OpenAI ciphertext and history retain their legacy scope.
alter table public.credentials drop constraint credentials_provider_check;
alter table public.credentials add constraint credentials_provider_check check(provider in ('openai','anthropic','gemini'));
alter table public.guild_settings add column provider text not null default 'openai' check(provider in ('openai','anthropic','gemini')),add column allowed_models text[] not null default '{}';
alter table public.quota_reservations add column provider text not null default 'openai';
alter table public.usage_events add column provider text not null default 'openai';
alter table public.memory_turns add column provider text not null default 'openai';
create function public.m6_model_valid(p text,m text) returns boolean language sql immutable security invoker set search_path='' as $$ select coalesce((p,m) in (('openai','gpt-4o-mini'),('openai','gpt-4o'),('openai','gpt-4.1-mini'),('openai','gpt-4.1'),('anthropic','claude-sonnet-4-6'),('anthropic','claude-haiku-4-5-20251001'),('gemini','gemini-2.5-flash'),('gemini','gemini-2.5-flash-lite')),false) $$;
create function public.m6_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text,p_choice text default null)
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
 chosen_provider text;
 chosen_model text;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 t := clock_timestamp();
 if p_request is null or p_request !~ '^[im]:[0-9]{1,20}$' or p_guild is null or p_user is null or p_user !~ '^[0-9]{1,20}$' or p_channel is null or p_roles is null or cardinality(p_roles)>250 or p_prompt_bytes is null or p_prompt_bytes<1 then
  return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if abs(extract(epoch from t)*1000-(substring(p_request from 3)::numeric / 4194304 + 1420070400000))>300000 then return jsonb_build_object('ok',false,'reason','stale'); end if;
 if exists(select 1 from public.quota_reservations where request_id=p_request) then return jsonb_build_object('ok',false,'reason','duplicate'); end if;
 select * into s from public.guild_settings where guild_id=p_guild;
 if not found or not s.enabled or s.model is null or not (p_channel=any(s.allowed_channels)) then
  return jsonb_build_object('ok',false,'reason','channel_or_guild');
 end if;
 if exists(select 1 from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and not allowed)
 or not exists(select 1 from public.role_policies where guild_id=p_guild and role_id=any(p_roles) and allowed) then
  return jsonb_build_object('ok',false,'reason','role');
 end if;
 chosen_provider:=s.provider; chosen_model:=s.model;
 if p_choice is not null then
  if not p_choice=any(s.allowed_models) then return jsonb_build_object('ok',false,'reason','model'); end if;
  chosen_provider:=split_part(p_choice,':',1);chosen_model:=split_part(p_choice,':',2);
 end if;
 if not public.m6_model_valid(chosen_provider,chosen_model) then return jsonb_build_object('ok',false,'reason','model'); end if;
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
  for turn in select request_id,envelope,byte_budget from public.memory_turns where guild_id=p_guild and channel_id=p_channel and user_id=p_user and funding_source=payer and provider=chosen_provider and expires_at>t order by created_at desc,request_id desc limit 5 loop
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
 insert into public.quota_reservations(request_id,guild_id,user_id,reserved_tokens,role_ids,model,funding_source,created_at,expires_at,channel_id,memory_user_epoch,memory_guild_epoch,provider)
 values(p_request,p_guild,p_user,tokens,p_roles,chosen_model,payer,t,t+interval '90 seconds',p_channel,case when remember then ug end,case when remember then gg end,chosen_provider);
 return jsonb_build_object('ok',true,'model',chosen_model,'provider',chosen_provider,'instructions',s.system_instructions,'output_limit',output_budget,'funding',payer,'reserved_tokens',tokens,'history',history,'remember',remember);
end $$;
create function public.m6_finish(p_request text,p_outcome text,p_input integer,p_output integer,p_latency integer,p_error text,p_envelope jsonb,p_bytes integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.quota_reservations%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 select * into r from public.quota_reservations where request_id=p_request for update;
 if not found then return false; end if;
 if r.state<>'reserved' then return true; end if;
 if not public.m4_finish(p_request,p_outcome,p_input,p_output,p_latency) then return false; end if;
 update public.usage_events set provider=r.provider,usage_known=p_outcome='success',error_code=case when p_error in ('key','balance','throttle','timeout','model','provider','usage') then p_error else null end where request_id=p_request;
 if p_outcome='success' and p_envelope is not null and p_bytes between 128 and 12352 and r.expires_at>clock_timestamp() and r.memory_user_epoch is not null and exists(select 1 from public.guild_settings g join public.user_settings u on u.user_id=r.user_id join public.memory_preferences m on m.guild_id=g.guild_id and m.user_id=u.user_id where g.guild_id=r.guild_id and g.memory_enabled and g.enabled and m.enabled and g.memory_epoch=r.memory_guild_epoch and u.memory_epoch=r.memory_user_epoch and r.channel_id=any(g.allowed_channels)) then
  insert into public.memory_turns(request_id,guild_id,channel_id,user_id,funding_source,envelope,byte_budget,expires_at,provider) values(r.request_id,r.guild_id,r.channel_id,r.user_id,r.funding_source,p_envelope,p_bytes,clock_timestamp()+interval '24 hours',r.provider);
  delete from public.memory_turns where request_id in (select request_id from public.memory_turns where guild_id=r.guild_id and channel_id=r.channel_id and user_id=r.user_id and funding_source=r.funding_source and provider=r.provider order by created_at desc,request_id desc offset 5);
 end if;
 return true;
end $$;


create function public.m6_settings(p_guild text,p_settings jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if not public.m6_model_valid(p_settings->>'provider',p_settings->>'model') or exists(select 1 from jsonb_array_elements_text(p_settings->'allowed_models') v where not public.m6_model_valid(split_part(v,':',1),split_part(v,':',2)) or v<>split_part(v,':',1)||':'||split_part(v,':',2)) then raise exception 'Invalid model'; end if;
 insert into public.guild_settings(guild_id) values(p_guild) on conflict do nothing;
 update public.guild_settings set provider=p_settings->>'provider',allowed_models=array(select jsonb_array_elements_text(p_settings->'allowed_models')),enabled=(p_settings->>'enabled')::boolean,model=p_settings->>'model',prefix=p_settings->>'prefix',allowed_channels=array(select jsonb_array_elements_text(p_settings->'allowed_channels')),funding_source=p_settings->>'funding_source',allowed_funding=p_settings->>'allowed_funding',memory_enabled=(p_settings->>'memory_enabled')::boolean,system_instructions=p_settings->>'system_instructions',context_limit=(p_settings->>'context_limit')::integer,input_limit=(p_settings->>'input_limit')::integer,output_limit=(p_settings->>'output_limit')::integer,cooldown_seconds=(p_settings->>'cooldown_seconds')::integer,user_rpm=(p_settings->>'user_rpm')::integer,guild_rpm=(p_settings->>'guild_rpm')::integer,guild_concurrency=(p_settings->>'guild_concurrency')::integer,user_daily_tokens=(p_settings->>'user_daily_tokens')::integer,guild_daily_tokens=(p_settings->>'guild_daily_tokens')::integer where guild_id=p_guild;
 return true;
end $$;


create function public.m6_usage(p_user text,p_guild text,p_days integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if (p_user is null)=(p_guild is null) or p_days is null or p_days not in (1,7,30) then raise exception 'Invalid usage scope'; end if;
 select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) into result from (
 select r.funding_source as funding,r.provider,r.model,count(*) as requests,count(*) filter(where e.status='success') as successes,count(*) filter(where e.status='failure' or (r.state='reserved' and r.expires_at<=clock_timestamp())) as failures,count(*) filter(where r.state='released') as released,count(*) filter(where r.state='reserved' and r.expires_at>clock_timestamp()) as pending,count(*) filter(where (e.request_id is not null and not e.usage_known) or (r.state='reserved' and r.expires_at<=clock_timestamp())) as unknown,coalesce(sum(e.input_tokens) filter(where e.usage_known),0) as input_tokens,coalesce(sum(e.output_tokens) filter(where e.usage_known),0) as output_tokens,coalesce(round(avg(e.latency_ms)),0) as latency_ms,coalesce(sum(coalesce(r.charged_tokens,r.reserved_tokens)) filter(where r.created_at>clock_timestamp()-interval '24 hours'),0) as quota_24h
 from public.quota_reservations r left join public.usage_events e using(request_id) where (p_user is null or r.user_id=p_user) and (p_guild is null or r.guild_id=p_guild) and r.created_at>clock_timestamp()-make_interval(days=>p_days) group by r.funding_source,r.provider,r.model
 ) a;
 return result;
end $$;

-- Delete private profile and history but retain recent operational ledger to prevent quota evasion.
create function public.m6_delete_account(p_user text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 delete from public.memory_turns where user_id=p_user;
 update public.quota_reservations set memory_user_epoch=null where user_id=p_user and state='reserved';
 delete from public.user_settings where user_id=p_user;
 return true;
end $$;
create function public.m6_uninstall(p_guild text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 update public.guild_settings set enabled=false,memory_enabled=false,memory_epoch=memory_epoch+1 where guild_id=p_guild;
 delete from public.memory_turns where guild_id=p_guild;
 delete from public.memory_preferences where guild_id=p_guild;
 delete from public.credentials where guild_id=p_guild;
 return true;
end $$;
revoke all on function public.m6_model_valid(text,text) from public,anon,authenticated;
grant execute on function public.m6_model_valid(text,text) to service_role;
revoke all on function public.m6_reserve(text,text,text,text,text[],integer,text,text) from public,anon,authenticated;
grant execute on function public.m6_reserve(text,text,text,text,text[],integer,text,text) to service_role;
revoke all on function public.m6_finish(text,text,integer,integer,integer,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.m6_finish(text,text,integer,integer,integer,text,jsonb,integer) to service_role;
revoke all on function public.m6_settings(text,jsonb) from public,anon,authenticated;
grant execute on function public.m6_settings(text,jsonb) to service_role;
revoke all on function public.m6_usage(text,text,integer) from public,anon,authenticated;
grant execute on function public.m6_usage(text,text,integer) to service_role;
revoke all on function public.m6_delete_account(text) from public,anon,authenticated;
grant execute on function public.m6_delete_account(text) to service_role;
revoke all on function public.m6_uninstall(text) from public,anon,authenticated;
grant execute on function public.m6_uninstall(text) to service_role;
do $$ begin if to_regprocedure('public.rls_auto_enable()') is not null then execute 'revoke execute on function public.rls_auto_enable() from public,anon,authenticated'; end if; end $$;
-- Old RPCs remain compatible ONLY for legacy OpenAI mode until owner cutover.
-- Protect old reserve from routing another provider through the legacy OpenAI adapter.
create or replace function public.m5_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if not exists(select 1 from public.guild_settings where guild_id=p_guild and provider='openai') then return jsonb_build_object('ok',false,'reason','model'); end if;
 return public.m6_reserve(p_request,p_guild,p_user,p_channel,p_roles,p_prompt_bytes,p_funding,null);
end $$;
notify pgrst,'reload schema';
