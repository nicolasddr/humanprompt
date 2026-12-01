create schema if not exists tests;

create or replace function tests.create_user(p_email text, p_name text default null)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, email_confirmed_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    v_id,
    'authenticated',
    'authenticated',
    p_email,
    jsonb_build_object('provider', 'google', 'providers', jsonb_build_array('google')),
    jsonb_build_object('full_name', coalesce(p_name, p_email)),
    now(), now(), now(),
    '', '', '', ''
  );
  insert into public.profiles (id, name, email)
  values (v_id, coalesce(p_name, p_email), p_email);
  return v_id;
end;
$$;
