do $$
declare g text:='999999999999999991';
begin
 begin
 perform public.m67_visibility(g,'private-only');
 if not exists(select 1 from public.guild_settings where guild_id=g and response_visibility='private-only') then raise exception 'visibility save'; end if;
 begin perform public.m67_visibility(g,'invalid');raise exception 'invalid accepted'; exception when raise_exception then if sqlerrm<>'Invalid visibility' then raise; end if; end;
 if has_function_privilege('anon','public.m67_visibility(text,text)','EXECUTE') or has_table_privilege('authenticated','public.kid_test_eligibility','SELECT') then raise exception 'ACL'; end if;
 raise exception using errcode='ZX001',message='rollback';
 exception when sqlstate 'ZX001' then null; end;
end $$;
