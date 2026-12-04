begin;
do $$
declare g text:='987654321'; r jsonb;
begin
 insert into public.guild_settings(guild_id) values(g);
 if (select response_char_limit from public.guild_settings where guild_id=g)<>2000 then raise exception 'default length';end if;
 r:=public.m65_config(g,'patch','{"response_char_limit":4000}',null,null,null);
 if not (r->>'ok')::boolean or (select response_char_limit from public.guild_settings where guild_id=g)<>4000 then raise exception 'limit save';end if;
 r:=public.m65_config(g,'patch','{"response_char_limit":10001}',null,null,null);
 if (r->>'ok')::boolean then raise exception 'invalid limit accepted';end if;
 if (select response_char_limit from public.guild_settings where guild_id=g)<>4000 then raise exception 'invalid changed setting';end if;
 if has_function_privilege('anon','public.m65_config(text,text,jsonb,text,text,integer)','EXECUTE') then raise exception 'public access';end if;
end $$;
rollback;
