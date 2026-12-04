do $$
declare g text:='999999999999999991'; u text:='999999999999999992'; ch text:='999999999999999993'; ro text:='999999999999999994'; req text:='i:'||floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304)::text; r jsonb;
begin
 begin
 perform public.m67_visibility(g,'private-only');
 if not exists(select 1 from public.guild_settings where guild_id=g and response_visibility='private-only') then raise exception 'visibility save'; end if;
 begin perform public.m67_visibility(g,'invalid');raise exception 'invalid accepted'; exception when raise_exception then if sqlerrm<>'Invalid visibility' then raise; end if; end;
 update public.guild_settings set enabled=true,provider='openai',model='gpt-4o-mini',allowed_channels=array[ch],funding_source='personal' where guild_id=g;
 insert into public.role_policies(guild_id,role_id,allowed) values(g,ro,true);
 perform public.m66_consent(u,true);
 r:=public.m66_reserve(req,g,u,ch,array[ro],10,'personal',null,null,false);
 if r->>'reason' is distinct from 'visibility' then raise exception 'legacy visibility bypass %',r; end if;
 r:=public.m67_reserve(req,g,u,ch,array[ro],10,'personal',null,null,false);
 if r->>'reason' is distinct from 'visibility' then raise exception 'private only bypass %',r; end if;
 r:=public.m67_reserve(req,g,u,ch,array[ro],10,'personal',null,null,true);
 if r->>'ok' is distinct from 'true' or r->>'remember' is distinct from 'false' then raise exception 'private reservation %',r; end if;
 if has_function_privilege('anon','public.m67_visibility(text,text)','EXECUTE') or has_table_privilege('authenticated','public.kid_test_eligibility','SELECT') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='rollback';
 exception when sqlstate 'ZX001' then null; end;
end $$;
