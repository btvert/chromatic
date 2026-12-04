do $$
declare g text:='999999999999999951'; u text:='999999999999999952'; ch text:='999999999999999953'; role text:='999999999999999954'; base numeric:=floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304); r jsonb; req text;
begin
 begin
 insert into public.guild_settings(guild_id,enabled,model,provider,allowed_models,allowed_channels,funding_source,memory_enabled) values(g,true,'gpt-4o-mini','openai',array['anthropic:claude-sonnet-4-6'],array[ch],'personal',true);
 insert into public.role_policies(guild_id,role_id,allowed) values(g,role,true);
 perform public.m5_memory(u,g,null,'on');
 req:='i:'||(base+1)::text;
 r:=public.m6_reserve(req,g,u,ch,array[role],12,'personal',null);
 if r->>'provider' is distinct from 'openai' or r->>'ok' is distinct from 'true' then raise exception 'legacy admission %',r; end if;
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(base+2)::text;
 r:=public.m6_reserve(req,g,u,ch,array[role],12,'personal','anthropic:claude-sonnet-4-6');
 if r->>'provider' is distinct from 'anthropic' or r->>'ok' is distinct from 'true' or jsonb_array_length(r->'history')<>0 then raise exception 'provider isolation %',r; end if;
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if not exists(select 1 from public.usage_events where request_id=req and provider='anthropic') then raise exception 'usage attribution'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(base+3)::text;
 r:=public.m6_reserve(req,g,u,ch,array[role],12,'personal','gemini:gemini-3.8-flash');
 if r->>'reason' is distinct from 'model' then raise exception 'retired model admitted %',r; end if;
 r:=public.m6_reserve(req,g,u,ch,array[role],12,'personal',null);
 if r->>'provider' is distinct from 'openai' or r->>'ok' is distinct from 'true' then raise exception 'supported provider admission %',r; end if;
 perform public.m6_delete_account(u);
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where guild_id=g and user_id=u) or exists(select 1 from public.user_settings where user_id=u) then raise exception 'delete resurrection'; end if;
 if not exists(select 1 from public.quota_reservations where request_id=req) then raise exception 'ledger lost'; end if;
 r:=public.m6_reserve('i:'||(base+4)::text,g,u,ch,array[role],12,'personal','anthropic:bad-model');
 if r->>'reason' is distinct from 'model' then raise exception 'model deny %',r; end if;
 update public.guild_settings set provider='anthropic',model='claude-sonnet-4-6' where guild_id=g;
 r:=public.m5_reserve('i:'||(base+5)::text,g,u,ch,array[role],12,'personal');
 if r->>'reason' is distinct from 'model' then raise exception 'legacy bypass %',r; end if;
 perform public.m6_uninstall(g);
 if exists(select 1 from public.guild_settings where guild_id=g and enabled) then raise exception 'uninstall'; end if;
 if has_function_privilege('anon','public.m6_reserve(text,text,text,text,text[],integer,text,text)','EXECUTE') or has_function_privilege('authenticated','public.m6_delete_account(text)','EXECUTE') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='rollback test';
 exception when sqlstate 'ZX001' then null; end;
end $$;
select 'M6 SQL smoke tests passed' as result;