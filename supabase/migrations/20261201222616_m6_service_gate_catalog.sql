create table public.service_controls(singleton boolean primary key default true check(singleton),inference_enabled boolean not null default true);
insert into public.service_controls(singleton) values(true);
alter table public.service_controls enable row level security;
revoke all on public.service_controls from public,anon,authenticated;
grant select on public.service_controls to service_role;
create or replace function public.m6_model_valid(p text,m text) returns boolean language sql immutable security invoker set search_path='' as $$ select coalesce((p,m) in (('openai','gpt-4o-mini'),('openai','gpt-4o'),('openai','gpt-4.1-mini'),('openai','gpt-4.1'),('anthropic','claude-sonnet-4-6'),('anthropic','claude-haiku-4-5-20251001'),('gemini','gemini-3.8-flash'),('gemini','gemini-3.5-flash-lite')),false) $$;
create or replace function public.m6_reserve(p_request text,p_guild text,p_user text,p_channel text,p_roles text[],p_prompt_bytes integer,p_funding text,p_choice text default null)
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
notify pgrst,'reload schema';
