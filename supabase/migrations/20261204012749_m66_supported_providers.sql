begin;
select pg_catalog.pg_advisory_xact_lock(410042,4);
-- Never silently switch a configured server to another payer/provider. Require reconfiguration.
update public.guild_settings set enabled=false,provider='openai',model=null where provider not in ('openai','anthropic');
update public.guild_settings set allowed_models=array(select m from unnest(allowed_models) m where m in ('openai:gpt-4o-mini','openai:gpt-4o','openai:gpt-4.1-mini','openai:gpt-4.1','anthropic:claude-sonnet-4-6','anthropic:claude-haiku-4-5-20251001')) where not allowed_models <@ array['openai:gpt-4o-mini','openai:gpt-4o','openai:gpt-4.1-mini','openai:gpt-4.1','anthropic:claude-sonnet-4-6','anthropic:claude-haiku-4-5-20251001']::text[];
-- Retired encrypted credentials cannot be used or managed by the new UI; remove those alone.
-- Preserve historical usage and quota accounting; existing retention handles memory/ledger.
delete from public.credentials where provider not in ('openai','anthropic');
create or replace function public.m6_model_valid(p text,m text) returns boolean language sql immutable security invoker set search_path='' as $$ select coalesce((p,m) in (('openai','gpt-4o-mini'),('openai','gpt-4o'),('openai','gpt-4.1-mini'),('openai','gpt-4.1'),('anthropic','claude-sonnet-4-6'),('anthropic','claude-haiku-4-5-20251001')),false) $$;
alter table public.credentials add constraint credentials_active_provider check(provider in ('openai','anthropic'));
alter table public.guild_settings add constraint guild_active_provider check(provider in ('openai','anthropic')),
 add constraint guild_active_alternatives check(allowed_models <@ array['openai:gpt-4o-mini','openai:gpt-4o','openai:gpt-4.1-mini','openai:gpt-4.1','anthropic:claude-sonnet-4-6','anthropic:claude-haiku-4-5-20251001']::text[]);
revoke all on function public.m6_model_valid(text,text) from public,anon,authenticated;
grant execute on function public.m6_model_valid(text,text) to service_role;
notify pgrst,'reload schema';
commit;
