do $$
declare g text:='999999999999999961'; u text:='999999999999999962'; ch text:='999999999999999963'; ro text:='999999999999999964'; req text:='i:'||floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304)::text; r jsonb;
begin
 begin
 insert into public.guild_settings(guild_id,enabled,provider,model,allowed_channels,funding_source) values(g,true,'openai','gpt-4o-mini',array[ch],'personal');
 insert into public.role_policies(guild_id,role_id,allowed) values(g,ro,true);
 r:=public.m66_reserve(req,g,u,ch,array[ro],10,'personal',null,null,false);
 if r->>'reason' is distinct from 'consent' then raise exception 'missing consent %',r; end if;
 perform public.m66_consent(u,true);
 insert into public.moderation_suspensions(scope,subject_id) values('guild',g);
 if public.m66_gate(g,u)<>'suspended' then raise exception 'guild suspension bypass'; end if;
 delete from public.moderation_suspensions where scope='guild' and subject_id=g;
 insert into public.moderation_suspensions(scope,subject_id) values('user',u);
 if public.m66_gate(g,u)<>'suspended' then raise exception 'user suspension bypass'; end if;
 delete from public.moderation_suspensions where scope='user' and subject_id=u;
 r:=public.m66_reserve(req,g,u,ch,array[ro],10,'personal',null,null,false);
 if r->>'ok' is distinct from 'true' or r->>'instructions' not like 'Hosted safety rules%' or (r->>'reserved_tokens')::integer<>10+octet_length(r->>'instructions')+128+(r->>'output_limit')::integer then raise exception 'safety overhead %',r; end if;
 perform public.m66_event(req,'input','blocked',array['harassment']);
 perform public.m4_finish(req,'release',0,0,1);
 if not exists(select 1 from public.moderation_events where request_id=req and outcome='blocked') then raise exception 'missing moderation event'; end if;
 perform public.m66_consent(u,false);
 if public.m66_gate(g,u)<>'consent' then raise exception 'withdrawal bypass'; end if;
 perform public.m66_consent(u,true);
 perform public.m6_delete_account(u);
 if public.m66_gate(g,u)<>'consent' then raise exception 'account deletion consent retained'; end if;
 if has_function_privilege('anon','public.m66_consent(text,boolean)','EXECUTE') or has_function_privilege('authenticated','public.m66_reserve(text,text,text,text,text[],integer,text,text,text,boolean)','EXECUTE') or has_table_privilege('authenticated','public.moderation_events','SELECT') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='rollback test';
 exception when sqlstate 'ZX001' then null; end;
end $$;
select 'M6.6 moderation tests passed' as result;
