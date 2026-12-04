begin;
do $$
declare u text:='987654321'; s text:='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
begin
 if public.m610_gate(u,null,false,false)<>'ok' or public.m610_gate(u,null,true,false)='ok' or public.m610_gate(u,null,false,true)='ok' then raise exception 'unverified gate'; end if;
 perform public.m69_begin_claim(u,'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
 if public.m610_gate(u,null,false,false)='ok' then raise exception 'pending bypass'; end if;
 update public.kid_live_eligibility set state='ready',claim_nonce=null,session_id=s,checked_at=clock_timestamp()-interval '2 minutes' where user_id=u;
 if public.m610_gate(u,s,true,false)='ok' then raise exception 'stale proof'; end if;
 if not public.m610_sync(u,s,clock_timestamp(),true,true,true) then raise exception 'sync failed'; end if;
 if public.m610_gate(u,s,true,true)<>'ok' or public.m610_gate(u,null,false,false)='ok' then raise exception 'live binding'; end if;
 if public.m610_sync(u,'wrong',clock_timestamp(),true,true,true) then raise exception 'wrong session'; end if;
 if not public.m610_sync(u,s,clock_timestamp(),true,false,true) then raise exception 'memory revocation failed'; end if;
 if public.m610_gate(u,s,false,true)='ok' or public.m610_gate(u,s,true,false)<>'ok' then raise exception 'memory gate'; end if;
 if not public.m610_sync(u,s,clock_timestamp(),false,false,true) or public.m610_gate(u,s,false,false)='ok' then raise exception 'chat gate'; end if;
 perform public.m69_begin_delete(u);
 if public.m610_sync(u,s,clock_timestamp(),true,true,true) or public.m610_gate(u,s,false,false)='ok' then raise exception 'deletion bypass'; end if;
 if has_function_privilege('anon','public.m610_finish(text,text,integer,integer,integer,text,jsonb,integer,text)','EXECUTE') then raise exception 'finish ACL'; end if;
 if has_function_privilege('anon','public.m610_sync(text,text,timestamptz,boolean,boolean,boolean)','EXECUTE') or has_function_privilege('authenticated','public.m610_gate(text,text,boolean,boolean)','EXECUTE') then raise exception 'ACL'; end if;
end $$;
rollback;
