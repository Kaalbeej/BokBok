-- First-admin bootstrap. Use only after the intended owner has signed up and confirmed their email.
-- Replace the placeholder email below with that account's exact email, then run once in Supabase SQL Editor.
-- This deliberately refuses to promote another account if an admin already exists.

do $bootstrap$
declare
  target_user uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'An admin already exists; refusing to create a second admin.';
  end if;

  select u.id into target_user
  from auth.users as u
  where lower(u.email) = lower('REPLACE_WITH_ADMIN_EMAIL')
    and u.email_confirmed_at is not null;

  if target_user is null then
    raise exception 'No confirmed account found for that email. Sign up and confirm email first.';
  end if;

  update public.profiles
  set role = 'admin', membership_status = 'approved', updated_at = now()
  where id = target_user;

  if not found then
    raise exception 'The profile row is missing; verify the signup trigger and try again.';
  end if;

  -- If the owner requested full access before the first-admin promotion, resolve that request too.
  update public.access_requests
  set status = 'approved', decided_by = target_user, decided_at = now()
  where user_id = target_user and status = 'pending';
end;
$bootstrap$;
