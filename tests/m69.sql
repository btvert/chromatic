begin;
do $$
begin
 if not public.m69_begin_claim('987654321','aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee') then raise exception 'claim not reserved'; end if;
 if public.m69_begin_claim('987654321','bbbbbbbb-cccc-dddd-eeee-ffffffffffff') then raise exception 'duplicate accepted'; end if;
 if public.m69_begin_delete('987654321') then raise exception 'claiming row deleted'; end if;
 update public.kid_live_eligibility set state='ready',claim_nonce=null,session_id='fixture',chat_allowed=true,memory_allowed=true,adult_verified=true where user_id='987654321';
 if not public.m69_begin_delete('987654321') then raise exception 'delete not reserved'; end if;
 if exists(select 1 from public.kid_live_eligibility where user_id='987654321' and (chat_allowed or memory_allowed or adult_verified)) then raise exception 'delete grants remained'; end if;
 begin perform public.m6_delete_account('987654321'); raise exception 'unexpected success'; exception when raise_exception then if sqlerrm='unexpected success' then raise; end if; end;
 update public.kid_live_eligibility set session_id=null where user_id='987654321';
 perform public.m6_delete_account('987654321');
 if exists(select 1 from public.kid_live_eligibility where user_id='987654321') then raise exception 'sentinel remained'; end if;
 if has_table_privilege('anon','public.kid_live_eligibility','SELECT') or has_table_privilege('authenticated','public.kid_live_eligibility','SELECT') or has_function_privilege('anon','public.m69_begin_claim(text,uuid)','EXECUTE') then raise exception 'public access'; end if;
end $$;
rollback;
