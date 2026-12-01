-- Synthetic, rollback-only M5 smoke tests. Generate valid fresh Discord-shaped request IDs.
do $$
declare g text:='999999999999999961'; g2 text:='999999999999999962'; u text:='999999999999999963'; v text:='999999999999999964'; ch text:='999999999999999965'; ch2 text:='999999999999999966'; a text:='999999999999999967'; base numeric:=floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304); r jsonb; req text; i integer;
begin
 begin
 insert into public.guild_settings(guild_id,enabled,model,allowed_channels,funding_source) values(g,true,'gpt-4o-mini',array[ch,ch2],'personal'),(g2,true,'gpt-4o-mini',array[ch],'personal');
 insert into public.role_policies(guild_id,role_id,allowed) values(g,a,true),(g2,a,true);
 req:='i:'||(base+1)::text;
 r:=public.m5_reserve(req,g,u,ch,array[a],12,null);
 if r->>'ok' is distinct from 'true' or r->>'remember' is distinct from 'false' or jsonb_array_length(r->'history')<>0 then raise exception 'default memory %',r; end if;
 perform public.m5_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where request_id=req) then raise exception 'default persisted'; end if;
 if public.m5_memory(u,g,null,'on') then raise exception 'disabled guild opt in'; end if;
 update public.guild_settings set memory_enabled=true where guild_id=g;
 if not public.m5_memory(u,g,null,'on') then raise exception 'opt in failed'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(base+2)::text;
 r:=public.m5_reserve(req,g,u,ch,array[a],12,'personal');
 if r->>'remember' is distinct from 'true' then raise exception 'opt in missing %',r; end if;
 perform public.m5_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if not exists(select 1 from public.memory_turns where request_id=req) then raise exception 'memory absent'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(base+3)::text;
 r:=public.m5_reserve(req,g,u,ch,array[a],12,'personal');
 if r->>'ok' is distinct from 'true' or jsonb_array_length(r->'history')<>1 or (r->>'reserved_tokens')::integer<>1304 then raise exception 'history budget %',r; end if;
 perform public.m5_memory(u,g,ch,'reset');
 perform public.m5_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where guild_id=g and user_id=u) then raise exception 'reset resurrected memory'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 req:='i:'||(base+4)::text;
 r:=public.m5_reserve(req,g,u,ch,array[a],12,'personal');
 if r->>'ok' is distinct from 'true' then raise exception 'post reset %',r; end if;
 perform public.m5_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 for i in 5..8 loop
  req:='i:'||(base+i)::text;
  r:=public.m5_reserve(req,case when i=8 then g2 else g end,case when i=6 then v else u end,case when i=5 then ch2 else ch end,array[a],12,case when i=7 then 'guild' else 'personal' end);
  if r->>'ok' is distinct from 'true' or jsonb_array_length(r->'history')<>0 then raise exception 'scope isolation % %',i,r; end if;
  perform public.m5_finish(req,'release',0,0,10,null,null,null);
  update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id in (g,g2);
 end loop;
 update public.guild_settings set allowed_funding='guild' where guild_id=g;
 r:=public.m5_reserve('i:'||(base+9)::text,g,u,ch,array[a],12,'personal');
 if r->>'reason' is distinct from 'funding' then raise exception 'funding policy %',r; end if;
 update public.guild_settings set allowed_funding='both' where guild_id=g;
 req:='i:'||(base+10)::text;
 r:=public.m5_reserve(req,g,u,ch,array[a],12,'personal');
 if r->>'ok' is distinct from 'true' then raise exception 'disable setup %',r; end if;
 update public.guild_settings set memory_enabled=false where guild_id=g;
 perform public.m5_finish(req,'success',10,20,100,null,'{"version":1}'::jsonb,140);
 if exists(select 1 from public.memory_turns where guild_id=g) then raise exception 'disable resurrected'; end if;
 r:=public.m5_usage(u,null,1);
 if jsonb_array_length(r)<1 then raise exception 'usage missing'; end if;
 if has_function_privilege('service_role','public.m4_reserve(text,text,text,text,text[],integer,text)','EXECUTE') then raise exception 'legacy admission bypass'; end if;
 if has_function_privilege('anon','public.m5_reserve(text,text,text,text,text[],integer,text)','EXECUTE') or has_function_privilege('authenticated','public.m5_memory(text,text,text,text)','EXECUTE') or not has_function_privilege('service_role','public.m5_reserve(text,text,text,text,text[],integer,text)','EXECUTE') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='M5 passed';
 exception when sqlstate 'ZX001' then null; end;
end $$;
select 'M5 rollback-only assertions passed' as result;