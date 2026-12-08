-- Mistpier-inspired app support: private profile fields, member directory, chat, events, RSVPs and in-app notifications.

-- Keep account status and role private while exposing only the fields needed to render public posts.
drop policy if exists profiles_read_public_fields on public.profiles;
drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create or replace view public.profile_cards with (security_barrier = true) as
  select id, display_name, avatar_url
  from public.profiles;
grant select on public.profile_cards to anon, authenticated;

create or replace view public.member_directory with (security_barrier = true) as
  select id, display_name, avatar_url
  from public.profiles
  where public.has_full_access()
    and (role = 'admin' or membership_status = 'approved');
grant select on public.member_directory to authenticated;

-- Group rooms are discoverable by approved members. Direct rooms are created only through
-- open_direct_conversation(), which canonicalizes the pair so there can be only one DM per pair.
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  kind text not null check (kind in ('group', 'direct')),
  direct_key text unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'group' and direct_key is null) or (kind = 'direct' and direct_key is not null))
);

create table if not exists public.chat_room_members (
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_created_idx on public.chat_messages (room_id, created_at desc);
create index if not exists chat_room_members_user_idx on public.chat_room_members (user_id, room_id);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text check (description is null or char_length(description) <= 1200),
  location text check (location is null or char_length(location) <= 160),
  starts_at timestamptz not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_starts_at_idx on public.events (starts_at asc);

create table if not exists public.event_rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null check (response in ('going', 'maybe', 'not_going')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_rsvps_user_idx on public.event_rsvps (user_id, event_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('comment', 'reaction', 'message', 'rsvp')),
  title text not null,
  body text,
  resource_type text not null check (resource_type in ('post', 'chat_room', 'event')),
  resource_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

-- A starter group gives approved members somewhere to gather as soon as the feature launches.
insert into public.chat_rooms (id, name, description, kind, direct_key)
values ('00000000-0000-4000-8000-000000000001', 'সবার আড্ডা', 'সব approved member-এর জন্য খোলা group chat।', 'group', null)
on conflict (id) do nothing;

alter table public.chat_rooms enable row level security;
alter table public.chat_room_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.notifications enable row level security;

grant select, insert, delete on public.chat_rooms to authenticated;
grant select, insert, delete on public.chat_room_members to authenticated;
grant select, insert, delete on public.chat_messages to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, update, delete on public.event_rsvps to authenticated;
grant select, update (read_at) on public.notifications to authenticated;

create or replace function public.is_chat_room_member(room_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.chat_room_members m
    where m.room_id = room_uuid
      and m.user_id = (select auth.uid())
  );
$function$;
revoke all on function public.is_chat_room_member(uuid) from public, anon;
grant execute on function public.is_chat_room_member(uuid) to authenticated;

create policy chat_rooms_read_accessible
  on public.chat_rooms for select to authenticated
  using ((kind = 'group' and public.has_full_access()) or public.is_chat_room_member(id));
create policy chat_rooms_create_group
  on public.chat_rooms for insert to authenticated
  with check (kind = 'group' and created_by = (select auth.uid()) and public.has_full_access());
create policy chat_rooms_delete_owner_or_admin
  on public.chat_rooms for delete to authenticated
  using (public.is_admin() or (kind = 'group' and created_by = (select auth.uid()) and public.has_full_access()));

create policy chat_room_members_read_visible
  on public.chat_room_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin() or public.is_chat_room_member(room_id));
create policy chat_room_members_join_group
  on public.chat_room_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and added_by = (select auth.uid())
    and public.has_full_access()
    and exists (select 1 from public.chat_rooms r where r.id = room_id and r.kind = 'group')
  );
create policy chat_room_members_leave
  on public.chat_room_members for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_chat_room_member(room_id));

create policy chat_messages_read_room_members
  on public.chat_messages for select to authenticated
  using (public.has_full_access() and public.is_chat_room_member(room_id));
create policy chat_messages_send_room_members
  on public.chat_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and public.has_full_access() and public.is_chat_room_member(room_id));
create policy chat_messages_delete_own_or_admin
  on public.chat_messages for delete to authenticated
  using (public.is_admin() or (author_id = (select auth.uid()) and public.has_full_access() and public.is_chat_room_member(room_id)));

create or replace function public.open_direct_conversation(other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_user_id uuid := (select auth.uid());
  pair_key text;
  room_uuid uuid;
begin
  if current_user_id is null or not public.has_full_access() then
    raise exception 'Full member access is required to start a private chat.';
  end if;
  if other_user_id is null or other_user_id = current_user_id then
    raise exception 'Choose another community member.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = other_user_id
      and (p.role = 'admin' or p.membership_status = 'approved')
  ) then
    raise exception 'That account is not an approved community member.';
  end if;

  if current_user_id::text < other_user_id::text then
    pair_key := current_user_id::text || ':' || other_user_id::text;
  else
    pair_key := other_user_id::text || ':' || current_user_id::text;
  end if;

  insert into public.chat_rooms (name, kind, direct_key, created_by)
  values ('Private chat', 'direct', pair_key, current_user_id)
  on conflict (direct_key) do nothing
  returning id into room_uuid;

  if room_uuid is null then
    select r.id into room_uuid from public.chat_rooms r where r.direct_key = pair_key;
  end if;

  insert into public.chat_room_members (room_id, user_id, added_by)
  values (room_uuid, current_user_id, current_user_id), (room_uuid, other_user_id, current_user_id)
  on conflict (room_id, user_id) do nothing;

  return room_uuid;
end;
$function$;
revoke all on function public.open_direct_conversation(uuid) from public, anon;
grant execute on function public.open_direct_conversation(uuid) to authenticated;

create policy events_read_members
  on public.events for select to authenticated
  using (public.has_full_access());
create policy events_create_members
  on public.events for insert to authenticated
  with check (created_by = (select auth.uid()) and public.has_full_access());
create policy events_update_owner_or_admin
  on public.events for update to authenticated
  using (public.is_admin() or (created_by = (select auth.uid()) and public.has_full_access()))
  with check (public.is_admin() or (created_by = (select auth.uid()) and public.has_full_access()));
create policy events_delete_owner_or_admin
  on public.events for delete to authenticated
  using (public.is_admin() or (created_by = (select auth.uid()) and public.has_full_access()));

create policy event_rsvps_read_members
  on public.event_rsvps for select to authenticated
  using (public.has_full_access());
create policy event_rsvps_create_own
  on public.event_rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and public.has_full_access());
create policy event_rsvps_update_own
  on public.event_rsvps for update to authenticated
  using (user_id = (select auth.uid()) and public.has_full_access())
  with check (user_id = (select auth.uid()) and public.has_full_access());
create policy event_rsvps_delete_own_or_admin
  on public.event_rsvps for delete to authenticated
  using (public.is_admin() or (user_id = (select auth.uid()) and public.has_full_access()));

create policy notifications_read_own
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_mark_own_read
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.create_notification(
  target_user uuid,
  notification_kind text,
  notification_title text,
  notification_body text,
  target_type text,
  target_id uuid
)
returns void
language sql
security definer
set search_path = ''
as $function$
  insert into public.notifications (user_id, kind, title, body, resource_type, resource_id)
  select target_user, notification_kind, notification_title, notification_body, target_type, target_id
  where target_user is not null;
$function$;
revoke all on function public.create_notification(uuid, text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.notify_post_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  post_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if post_author is not null and post_author <> new.author_id then
    perform public.create_notification(post_author, 'comment', 'নতুন মন্তব্য', left(new.body, 140), 'post', new.post_id);
  end if;
  return new;
end;
$function$;

create or replace function public.notify_post_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  post_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if post_author is not null and post_author <> new.user_id then
    perform public.create_notification(post_author, 'reaction', 'নতুন reaction', new.emoji || ' reaction দেওয়া হয়েছে।', 'post', new.post_id);
  end if;
  return new;
end;
$function$;

create or replace function public.notify_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  recipient uuid;
begin
  update public.chat_rooms set updated_at = now() where id = new.room_id;
  for recipient in
    select m.user_id
    from public.chat_room_members m
    where m.room_id = new.room_id and m.user_id <> new.author_id
  loop
    perform public.create_notification(recipient, 'message', 'নতুন message', left(new.body, 140), 'chat_room', new.room_id);
  end loop;
  return new;
end;
$function$;

create or replace function public.notify_event_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  event_owner uuid;
  event_title text;
begin
  if tg_op = 'UPDATE' and old.response is not distinct from new.response then
    return new;
  end if;
  select e.created_by, e.title into event_owner, event_title from public.events e where e.id = new.event_id;
  if event_owner is not null and event_owner <> new.user_id then
    perform public.create_notification(
      event_owner,
      'rsvp',
      'Event-এ RSVP update',
      event_title || ' — ' || new.response,
      'event',
      new.event_id
    );
  end if;
  return new;
end;
$function$;

revoke all on function public.notify_post_comment() from public, anon, authenticated;
revoke all on function public.notify_post_reaction() from public, anon, authenticated;
revoke all on function public.notify_chat_message() from public, anon, authenticated;
revoke all on function public.notify_event_rsvp() from public, anon, authenticated;

drop trigger if exists comments_notify_post_author on public.comments;
create trigger comments_notify_post_author after insert on public.comments
for each row execute function public.notify_post_comment();
drop trigger if exists reactions_notify_post_author on public.reactions;
create trigger reactions_notify_post_author after insert on public.reactions
for each row execute function public.notify_post_reaction();
drop trigger if exists chat_messages_notify_room_members on public.chat_messages;
create trigger chat_messages_notify_room_members after insert on public.chat_messages
for each row execute function public.notify_chat_message();
drop trigger if exists event_rsvps_notify_event_owner on public.event_rsvps;
create trigger event_rsvps_notify_event_owner after insert or update on public.event_rsvps
for each row execute function public.notify_event_rsvp();
