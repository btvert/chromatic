begin;
alter table public.kid_test_eligibility alter column session_id drop not null,
 add column challenge_id text unique,
 add constraint kid_test_reference check ((session_id is not null) <> (challenge_id is not null));
notify pgrst,'reload schema';
commit;
