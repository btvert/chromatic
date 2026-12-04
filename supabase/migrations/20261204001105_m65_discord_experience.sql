begin;
-- Additive; existing channels remain channel-only, legacy callers continue to work.
alter table public.guild_settings add column thread_mode text not null default 'channel' check(thread_mode in ('channel','both','threads'));
alter table public.quota_reservations add column policy_parent_id text;
create function public.m65_channel_allowed(channels text[],mode text,channel text,parent text) returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(case when parent is null then mode in ('channel','both') and channel=any(channels)
 else parent<>channel and mode in ('both','threads') and parent=any(channels) end,false)
$$;
create function public.m65_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text,p_choice text,p_parent text,p_private boolean)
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
 if not coalesce((select inference_enabled from public.service_controls where singleton),false) then return jsonb_build_object('ok',false,'reason','service_disabled'); end if;
 t := clock_timestamp();
 if p_request is null or p_request !~ '^[im]:[0-9]{1,20}$' or p_guild is null or p_user is null or p_user !~ '^[0-9]{1,20}$' or p_channel is null or p_roles is null or cardinality(p_roles)>250 or p_prompt_bytes is null or p_prompt_bytes<1 then
  return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if abs(extract(epoch from t)*1000-(substring(p_request from 3)::numeric / 4194304 + 1420070400000))>300000 then return jsonb_build_object('ok',false,'reason','stale'); end if;
 if exists(select 1 from public.quota_reservations where request_id=p_request) then return jsonb_build_object('ok',false,'reason','duplicate'); end if;
 select * into s from public.guild_settings where guild_id=p_guild;
 if not found or s.model is null then return jsonb_build_object('ok',false,'reason','not_configured'); end if;
 if not s.enabled then return jsonb_build_object('ok',false,'reason','guild_disabled'); end if;
 if p_private is null or not public.m65_channel_allowed(s.allowed_channels,s.thread_mode,p_channel,p_parent) then return jsonb_build_object('ok',false,'reason','channel'); end if;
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
 remember:=not p_private and s.memory_enabled and coalesce((select enabled from public.memory_preferences where guild_id=p_guild and user_id=p_user),false);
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
 insert into public.quota_reservations(request_id,guild_id,user_id,reserved_tokens,role_ids,model,funding_source,created_at,expires_at,channel_id,memory_user_epoch,memory_guild_epoch,provider,policy_parent_id)
 values(p_request,p_guild,p_user,tokens,p_roles,chosen_model,payer,t,t+interval '90 seconds',p_channel,case when remember then ug end,case when remember then gg end,chosen_provider,p_parent);
 return jsonb_build_object('ok',true,'model',chosen_model,'provider',chosen_provider,'instructions',s.system_instructions,'output_limit',output_budget,'funding',payer,'reserved_tokens',tokens,'history',history,'remember',remember);
end $$;
create or replace function public.m6_finish(p_request text,p_outcome text,p_input integer,p_output integer,p_latency integer,p_error text,p_envelope jsonb,p_bytes integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.quota_reservations%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 select * into r from public.quota_reservations where request_id=p_request for update;
 if not found then return false; end if;
 if r.state<>'reserved' then return true; end if;
 if not public.m4_finish(p_request,p_outcome,p_input,p_output,p_latency) then return false; end if;
 update public.usage_events set provider=r.provider,usage_known=p_outcome='success',error_code=case when p_error in ('key','balance','throttle','timeout','model','provider','usage') then p_error else null end where request_id=p_request;
 if p_outcome='success' and p_envelope is not null and p_bytes between 128 and 12352 and r.expires_at>clock_timestamp() and r.memory_user_epoch is not null and exists(select 1 from public.guild_settings g join public.user_settings u on u.user_id=r.user_id join public.memory_preferences m on m.guild_id=g.guild_id and m.user_id=u.user_id where g.guild_id=r.guild_id and g.memory_enabled and g.enabled and m.enabled and g.memory_epoch=r.memory_guild_epoch and u.memory_epoch=r.memory_user_epoch and public.m65_channel_allowed(g.allowed_channels,g.thread_mode,r.channel_id,r.policy_parent_id)) then
  insert into public.memory_turns(request_id,guild_id,channel_id,user_id,funding_source,envelope,byte_budget,expires_at,provider) values(r.request_id,r.guild_id,r.channel_id,r.user_id,r.funding_source,p_envelope,p_bytes,clock_timestamp()+interval '24 hours',r.provider);
  delete from public.memory_turns where request_id in (select request_id from public.memory_turns where guild_id=r.guild_id and channel_id=r.channel_id and user_id=r.user_id and funding_source=r.funding_source and provider=r.provider order by created_at desc,request_id desc offset 5);
 end if;
 return true;
end $$;


create or replace function public.m6_settings(p_guild text,p_settings jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if not public.m6_model_valid(p_settings->>'provider',p_settings->>'model') or exists(select 1 from jsonb_array_elements_text(p_settings->'allowed_models') v where not public.m6_model_valid(split_part(v,':',1),split_part(v,':',2)) or v<>split_part(v,':',1)||':'||split_part(v,':',2)) then raise exception 'Invalid model'; end if;
 insert into public.guild_settings(guild_id) values(p_guild) on conflict do nothing;
 update public.guild_settings set thread_mode=coalesce(p_settings->>'thread_mode',thread_mode),provider=p_settings->>'provider',allowed_models=array(select jsonb_array_elements_text(p_settings->'allowed_models')),enabled=(p_settings->>'enabled')::boolean,model=p_settings->>'model',prefix=p_settings->>'prefix',allowed_channels=array(select jsonb_array_elements_text(p_settings->'allowed_channels')),funding_source=p_settings->>'funding_source',allowed_funding=p_settings->>'allowed_funding',memory_enabled=(p_settings->>'memory_enabled')::boolean,system_instructions=p_settings->>'system_instructions',context_limit=(p_settings->>'context_limit')::integer,input_limit=(p_settings->>'input_limit')::integer,output_limit=(p_settings->>'output_limit')::integer,cooldown_seconds=(p_settings->>'cooldown_seconds')::integer,user_rpm=(p_settings->>'user_rpm')::integer,guild_rpm=(p_settings->>'guild_rpm')::integer,guild_concurrency=(p_settings->>'guild_concurrency')::integer,user_daily_tokens=(p_settings->>'user_daily_tokens')::integer,guild_daily_tokens=(p_settings->>'guild_daily_tokens')::integer where guild_id=p_guild;
 return true;
end $$;



create function public.m65_preference(p_user text,p_funding text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_user !~ '^[0-9]{1,20}$' or (p_funding is not null and p_funding not in ('personal','guild')) then raise exception 'Invalid preference'; end if;
 insert into public.user_settings(user_id,preferred_funding) values(p_user,p_funding) on conflict(user_id) do update set preferred_funding=excluded.preferred_funding;
 return true;
end $$;

-- Trusted Discord adapter verifies live Manage Guild and target guild membership before invoking.
-- Serialize with quota admission and dashboard settings; only requested fields are changed.
create function public.m65_config(p_guild text,p_action text,p_patch jsonb,p_target text,p_value text,p_rpm integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.guild_settings%rowtype; n public.guild_settings%rowtype; k text; v integer; lo integer; hi integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(410042,4);
 if p_guild is null or p_guild !~ '^[0-9]{1,20}$' or p_action is null or p_patch is null or jsonb_typeof(p_patch)<>'object' then raise exception 'Invalid configuration'; end if;
 insert into public.guild_settings(guild_id) values(p_guild) on conflict do nothing;
 select * into s from public.guild_settings where guild_id=p_guild for update;
 n:=s;
 if p_action='clear-memory' then
  perform public.m5_clear_guild(p_guild); return jsonb_build_object('ok',true);
 elsif p_action in ('role-allow','role-deny','role-remove') then
  if p_target is null or p_target !~ '^[0-9]{1,20}$' or (p_rpm is not null and (p_action<>'role-allow' or p_rpm not between 1 and 120)) then raise exception 'Invalid role'; end if;
  if p_action='role-remove' then delete from public.role_policies where guild_id=p_guild and role_id=p_target;
  else insert into public.role_policies(guild_id,role_id,allowed,requests_per_minute) values(p_guild,p_target,p_action='role-allow',p_rpm) on conflict(guild_id,role_id) do update set allowed=excluded.allowed,requests_per_minute=excluded.requests_per_minute; end if;
  return jsonb_build_object('ok',true);
 elsif p_action in ('channel-add','channel-remove') then
  if p_target is null or p_target !~ '^[0-9]{1,20}$' then raise exception 'Invalid channel'; end if;
  if p_action='channel-add' and not p_target=any(n.allowed_channels) then n.allowed_channels:=array_append(n.allowed_channels,p_target);
  elsif p_action='channel-remove' then n.allowed_channels:=array_remove(n.allowed_channels,p_target); if cardinality(n.allowed_channels)=0 then n.enabled:=false; end if; end if;
 elsif p_action in ('model-default','model-add','model-remove') then
  if p_value is null or p_value<>split_part(p_value,':',1)||':'||split_part(p_value,':',2) or not public.m6_model_valid(split_part(p_value,':',1),split_part(p_value,':',2)) then raise exception 'Invalid model'; end if;
  if p_action='model-default' then n.provider:=split_part(p_value,':',1); n.model:=split_part(p_value,':',2);
  elsif p_action='model-add' and not p_value=any(n.allowed_models) then n.allowed_models:=array_append(n.allowed_models,p_value);
  elsif p_action='model-remove' then n.allowed_models:=array_remove(n.allowed_models,p_value); end if;
 elsif p_action='patch' then
  if exists(select 1 from jsonb_object_keys(p_patch) as keys(key) where key not in ('enabled','allowed_funding','funding_source','prefix','memory_enabled','thread_mode','system_instructions','input_limit','output_limit','context_limit','cooldown_seconds','user_rpm','guild_rpm','guild_concurrency','user_daily_tokens','guild_daily_tokens')) then raise exception 'Unsupported field'; end if;
  select * into n from jsonb_populate_record(s,p_patch);
 else raise exception 'Invalid action'; end if;
 if n.enabled is null or n.memory_enabled is null or n.allowed_funding is null or n.allowed_funding not in ('both','personal','guild') or (n.funding_source is not null and n.funding_source not in ('personal','guild')) or (n.funding_source is not null and n.allowed_funding<>'both' and n.allowed_funding<>n.funding_source) then return jsonb_build_object('ok',false,'reason','Default funding must be permitted by the allowed funding policy.'); end if;
 if n.prefix is null or length(trim(n.prefix))=0 or length(n.prefix)>32 or n.system_instructions is null or octet_length(n.system_instructions)>4096 or n.thread_mode is null or n.thread_mode not in ('channel','both','threads') then return jsonb_build_object('ok',false,'reason','Invalid prefix, instructions or thread mode.'); end if;
 for k,lo,hi in select * from (values ('input_limit',256,8192),('output_limit',1,1024),('context_limit',256,8192),('cooldown_seconds',2,300),('user_rpm',1,30),('guild_rpm',1,120),('guild_concurrency',1,8),('user_daily_tokens',1024,200000),('guild_daily_tokens',1024,1000000)) as ranges(key,minimum,maximum) loop
  v:=(to_jsonb(n)->>k)::integer;
  if v is null or v not between lo and hi then return jsonb_build_object('ok',false,'reason','Invalid limit: '||k); end if;
 end loop;
 if p_patch->>'enabled'='true' then
  if not public.m6_model_valid(n.provider,n.model) or cardinality(n.allowed_channels)=0 or n.funding_source is null or not exists(select 1 from public.role_policies where guild_id=p_guild and allowed) then return jsonb_build_object('ok',false,'reason','Set a model, funding, at least one allowed channel and role before enabling.'); end if;
  if n.funding_source='guild' and not exists(select 1 from public.credentials where guild_id=p_guild and provider=n.provider and key_version=1) then return jsonb_build_object('ok',false,'reason','Configure the server provider key in the dashboard first.'); end if;
 end if;
 update public.guild_settings set enabled=n.enabled,provider=n.provider,model=n.model,allowed_models=n.allowed_models,allowed_channels=n.allowed_channels,allowed_funding=n.allowed_funding,funding_source=n.funding_source,prefix=n.prefix,memory_enabled=n.memory_enabled,thread_mode=n.thread_mode,system_instructions=n.system_instructions,input_limit=n.input_limit,output_limit=n.output_limit,context_limit=n.context_limit,cooldown_seconds=n.cooldown_seconds,user_rpm=n.user_rpm,guild_rpm=n.guild_rpm,guild_concurrency=n.guild_concurrency,user_daily_tokens=n.user_daily_tokens,guild_daily_tokens=n.guild_daily_tokens where guild_id=p_guild;
 return jsonb_build_object('ok',true);
end $$;
-- Legacy direct-channel callers use the same new admission gate, never bypass threads-only.
create or replace function public.m6_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text,p_choice text default null) returns jsonb language sql security invoker set search_path='' as $$
 select public.m65_reserve(p_request,p_guild,p_user,p_channel,p_roles,p_prompt_bytes,p_funding,p_choice,null,false)
$$;
revoke all on function public.m65_channel_allowed(text[],text,text,text),public.m65_reserve(text,text,text,text,text[],integer,text,text,text,boolean),public.m65_config(text,text,jsonb,text,text,integer),public.m65_preference(text,text) from public,anon,authenticated;
grant execute on function public.m65_channel_allowed(text[],text,text,text),public.m65_reserve(text,text,text,text,text[],integer,text,text,text,boolean),public.m65_config(text,text,jsonb,text,text,integer),public.m65_preference(text,text) to service_role;
notify pgrst,'reload schema';
commit;
