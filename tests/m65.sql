-- Run on isolated staging with M6 and M6.5 applied. Fixtures roll back.
do $$
declare g text:='999999999999999971'; u text:='999999999999999972'; ch text:='999999999999999973'; ro text:='999999999999999974'; th text:='999999999999999975'; th2 text:='999999999999999976'; b numeric:=floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304); r jsonb; req text;
begin
 begin
 insert into public.guild_settings(guild_id,enabled,model,provider,allowed_channels,funding_source,memory_enabled) values(g,true,'gpt-4o-mini','openai',array[ch],'personal',true);
 insert into public.role_policies(guild_id,role_id,allowed) values(g,ro,true);
 perform public.m5_memory(u,g,null,'on');
 if not public.m65_channel_allowed(array[ch],'channel',ch,null) or public.m65_channel_allowed(array[ch],'channel',th,ch) or public.m65_channel_allowed(array[ch],'threads',ch,null) or not public.m65_channel_allowed(array[ch],'threads',th,ch) or public.m65_channel_allowed(array[ch],'both',th,th2) then raise exception 'channel policy'; end if;
 r:=public.m65_reserve('i:'||(b+1)::text,g,u,th,array[ro],12,'personal',null,ch,false);
 if r->>'reason' is distinct from 'channel' then raise exception 'thread not denied: %',r; end if;
 r:=public.m65_config(g,'patch','{"thread_mode":"threads"}',null,null,null);
 if r->>'ok' is distinct from 'true' then raise exception 'config %',r; end if;
 r:=public.m65_reserve('i:'||(b+2)::text,g,u,ch,array[ro],12,'personal',null,null,false);
 if r->>'reason' is distinct from 'channel' then raise exception 'parent not denied %',r; end if;
 r:=public.m6_reserve('i:'||(b+22)::text,g,u,ch,array[ro],12,'personal',null);
 if r->>'reason' is distinct from 'channel' then raise exception 'legacy parent bypass %',r; end if;
 req:='i:'||(b+3)::text;
 r:=public.m65_reserve(req,g,u,th,array[ro],12,'personal',null,ch,false);
 if r->>'ok' is distinct from 'true' or r->>'remember' is distinct from 'true' then raise exception 'thread admission %',r; end if;
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if not exists(select 1 from public.memory_turns where request_id=req and channel_id=th) then raise exception 'thread memory lost'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(b+4)::text;
 r:=public.m65_reserve(req,g,u,th,array[ro],12,'personal',null,ch,true);
 if r->>'ok' is distinct from 'true' or r->>'remember' is distinct from 'false' or jsonb_array_length(r->'history')<>0 then raise exception 'private history leak %',r; end if;
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where request_id=req) then raise exception 'private memory stored'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(b+5)::text;
 r:=public.m65_reserve(req,g,u,th2,array[ro],12,'personal',null,ch,false);
 if r->>'ok' is distinct from 'true' or jsonb_array_length(r->'history')<>0 then raise exception 'cross-thread history leak %',r; end if;
 perform public.m65_config(g,'patch','{"thread_mode":"channel"}',null,null,null);
 perform public.m6_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where request_id=req) then raise exception 'revoked thread memory stored'; end if;
 r:=public.m65_config(g,'patch','{"allowed_funding":"guild","funding_source":"personal"}',null,null,null);
 if r->>'ok' is distinct from 'false' then raise exception 'invalid funding accepted'; end if;
 perform public.m65_config(g,'patch','{"prefix":"?ai"}',null,null,null);
 perform public.m65_config(g,'patch','{"cooldown_seconds":20}',null,null,null);
 if not exists(select 1 from public.guild_settings where guild_id=g and prefix='?ai' and cooldown_seconds=20 and model='gpt-4o-mini') then raise exception 'partial update lost'; end if;
 perform public.m65_config(g,'channel-remove','{}',ch,null,null);
 if exists(select 1 from public.guild_settings where guild_id=g and enabled) then raise exception 'empty enabled'; end if;
 if has_function_privilege('anon','public.m65_config(text,text,jsonb,text,text,integer)','EXECUTE') or has_function_privilege('authenticated','public.m65_reserve(text,text,text,text,text[],integer,text,text,text,boolean)','EXECUTE') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='rollback test';
 exception when sqlstate 'ZX001' then null; end;
end $$;
select 'M6.5 SQL smoke tests passed' as result;
