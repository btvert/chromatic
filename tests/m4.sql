-- Fixtures are rolled back, including on successful assertions.
do $test$
declare g text:='999999999999999991'; u text:='999999999999999992'; v text:='999999999999999993'; ch text:='999999999999999994'; a text:='999999999999999995'; b text:='999999999999999996'; d text:='999999999999999997'; r jsonb;
begin
 begin
 insert into public.guild_settings(guild_id,enabled,model,allowed_channels,funding_source,guild_concurrency) values(g,true,'gpt-4o-mini',array[ch],'personal',1);
 insert into public.role_policies(guild_id,role_id,allowed,requests_per_minute) values(g,a,true,3),(g,b,true,1),(g,d,false,null);
 r:=public.m4_reserve('i:999999999999999981',g,u,'0',array[a],12,null); if r->>'reason' is distinct from 'channel_or_guild' then raise exception 'channel test %',r; end if;
 r:=public.m4_reserve('i:999999999999999981',g,u,ch,array[a,d],12,null); if r->>'reason' is distinct from 'role' then raise exception 'deny test %',r; end if;
 r:=public.m4_reserve('i:999999999999999981',g,u,ch,array[]::text[],12,null); if r->>'reason' is distinct from 'role' then raise exception 'empty role test %',r; end if;
 r:=public.m4_reserve('i:999999999999999981',g,u,ch,array[a],4096,null); if r->>'reason' is distinct from 'input_limit' then raise exception 'input test %',r; end if;
 r:=public.m4_reserve('i:999999999999999981',g,u,ch,array[a,b],12,null); if r->>'ok' is distinct from 'true' then raise exception 'allow test %',r; end if;
 r:=public.m4_reserve('i:999999999999999981',g,u,ch,array[a],12,null); if r->>'reason' is distinct from 'duplicate' then raise exception 'duplicate test %',r; end if;
 r:=public.m4_reserve('i:999999999999999982',g,u,ch,array[a],12,null); if r->>'reason' is distinct from 'cooldown' then raise exception 'cooldown test %',r; end if;
 r:=public.m4_reserve('i:999999999999999982',g,v,ch,array[a],12,null); if r->>'reason' is distinct from 'concurrency' then raise exception 'lease test %',r; end if;
 if not public.m4_finish('i:999999999999999981','success',10,20,100) then raise exception 'finish failed'; end if;
 if not public.m4_finish('i:999999999999999981','failure',0,0,100) then raise exception 'idempotence failed'; end if;
 if not exists(select 1 from public.quota_reservations where request_id='i:999999999999999981' and state='settled' and charged_tokens=30) then raise exception 'settlement failed'; end if;
 if not exists(select 1 from public.usage_events where request_id='i:999999999999999981' and status='success' and input_tokens=10 and output_tokens=20) then raise exception 'usage failed'; end if;
 r:=public.m4_reserve('i:999999999999999982',g,v,ch,array[a,b],12,null); if r->>'reason' is distinct from 'role_rate' then raise exception 'role aggregate test %',r; end if;
 r:=public.m4_reserve('i:999999999999999982',g,v,ch,array[a],12,null); if r->>'ok' is distinct from 'true' then raise exception 'recovered lease test %',r; end if;
 perform public.m4_finish('i:999999999999999982','release',0,0,10);
 if not exists(select 1 from public.quota_reservations where request_id='i:999999999999999982' and charged_tokens=0 and state='released') then raise exception 'release failed'; end if;
 update public.role_policies set allowed=false where guild_id=g and role_id=a;
 r:=public.m4_reserve('i:999999999999999983',g,v,ch,array[a],12,null); if r->>'reason' is distinct from 'role' then raise exception 'revocation test %',r; end if;
 update public.role_policies set allowed=true,requests_per_minute=null where guild_id=g and role_id=a;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 r:=public.m4_reserve('i:999999999999999983',g,v,ch,array[a],12,null); if r->>'ok' is distinct from 'true' then raise exception 'failure setup %',r; end if;
 perform public.m4_finish('i:999999999999999983','failure',0,0,10);
 if not exists(select 1 from public.quota_reservations where request_id='i:999999999999999983' and state='settled' and charged_tokens=reserved_tokens) then raise exception 'unknown provider outcome not charged'; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where guild_id=g;
 r:=public.m4_reserve('i:999999999999999984',g,u,ch,array[a],12,null); if r->>'ok' is distinct from 'true' then raise exception 'expiry setup %',r; end if;
 update public.quota_reservations set created_at=created_at-interval '2 minutes',expires_at=expires_at-interval '2 minutes' where request_id='i:999999999999999984';
 r:=public.m4_reserve('i:999999999999999985',g,u,ch,array[a],12,null); if r->>'ok' is distinct from 'true' then raise exception 'expired lease not recovered %',r; end if;
 raise exception using errcode='ZX001',message='M4 test assertions passed; rollback fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if has_function_privilege('anon','public.m4_reserve(text,text,text,text,text[],integer,text)','EXECUTE') or has_function_privilege('authenticated','public.m4_reserve(text,text,text,text,text[],integer,text)','EXECUTE') or not has_function_privilege('service_role','public.m4_reserve(text,text,text,text,text[],integer,text)','EXECUTE') then raise exception 'reserve ACL'; end if;
 if has_function_privilege('anon','public.m4_finish(text,text,integer,integer,integer)','EXECUTE') or has_function_privilege('authenticated','public.m4_finish(text,text,integer,integer,integer)','EXECUTE') or not has_function_privilege('service_role','public.m4_finish(text,text,integer,integer,integer)','EXECUTE') then raise exception 'finish ACL'; end if;
end $test$;
select 'M4 SQL assertions completed; fixtures rolled back' as result;
