do $$
declare g text:='999999999999999981'; u text:='999999999999999982'; ch text:='999999999999999983'; ro text:='999999999999999984'; req text:='i:'||floor((extract(epoch from clock_timestamp())*1000-1420070400000)*4194304)::text; r jsonb;
begin
 begin
 if public.m6_model_valid('gemini','gemini-3.8-flash') or not public.m6_model_valid('anthropic','claude-sonnet-4-6') or not public.m6_model_valid('openai','gpt-4o-mini') then raise exception 'catalog mismatch'; end if;
 insert into public.guild_settings(guild_id,enabled,provider,model,allowed_channels,funding_source) values(g,true,'openai','gpt-4o-mini',array[ch],'personal');
 insert into public.role_policies(guild_id,role_id,allowed) values(g,ro,true);
 begin
 update public.guild_settings set provider='gemini',model='gemini-3.8-flash' where guild_id=g;
 raise exception 'retired default accepted';
 exception when check_violation then null; end;
 begin
 update public.guild_settings set allowed_models=array['gemini:gemini-3.8-flash'] where guild_id=g;
 raise exception 'retired alternate accepted';
 exception when check_violation then null; end;
 begin
 insert into public.credentials(guild_id,provider,key_version,nonce,tag,ciphertext) values(g,'gemini',1,decode(repeat('00',12),'hex'),decode(repeat('00',16),'hex'),decode('00','hex'));
 raise exception 'retired key accepted';
 exception when check_violation then null; end;
 begin
 perform public.m65_config(g,'model-default','{}',null,'gemini:gemini-3.8-flash',null);
 raise exception 'retired admin model accepted';
 exception when raise_exception then if sqlerrm<>'Invalid model' then raise; end if; end;
 r:=public.m65_reserve(req,g,u,ch,array[ro],10,'personal','gemini:gemini-3.8-flash',null,false);
 if r->>'reason' is distinct from 'model' then raise exception 'retired admission %',r; end if;
 r:=public.m65_reserve(req,g,u,ch,array[ro],10,'personal',null,null,false);
 if r->>'ok' is distinct from 'true' then raise exception 'supported admission %',r; end if;
 raise exception using errcode='ZX001',message='rollback test';
 exception when sqlstate 'ZX001' then null; end;
end $$;
select 'M6.6 provider retirement smoke tests passed' as result;
