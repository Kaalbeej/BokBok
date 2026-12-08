-- Core schema for BondhuGhor: email-backed profiles, feed access, posts, comments, reactions and admin review.
-- The initial can_view_feed() implementation intentionally exposes only active Global feeds.
-- Migration 20261207233533 widens it for approved members and explicitly selected feeds.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Member',
  avatar_url text,
  role text not null default 'member' check (role in ('member', 'admin')),
  membership_status text not null default 'limited' check (membership_status in ('limited', 'approved', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.feeds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  visibility text not null check (visibility in ('global', 'selected', 'members')),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text check (message is null or char_length(message) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz
);
create unique index if not exists access_requests_one_pending_per_user
  on public.access_requests (user_id) where status = 'pending';

create table if not exists public.feed_memberships (
  feed_id uuid not null references public.feeds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (feed_id, user_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  feed_id uuid not null references public.feeds(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_feed_created_idx on public.posts (feed_id, created_at desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists comments_post_created_idx on public.comments (post_id, created_at);

create table if not exists public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$function$;

create or replace function public.has_full_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and (p.role = 'admin' or p.membership_status = 'approved')
  );
$function$;

create or replace function public.can_view_feed(feed_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.feeds f
    where f.id = feed_uuid
      and f.is_active
      and f.visibility = 'global'
  );
$function$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(split_part(coalesce(new.email, 'Member'), '@', 1), ''),
      'Member'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

create or replace function public.review_access_request(request_uuid uuid, approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_user uuid;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select r.user_id into target_user
  from public.access_requests r
  where r.id = request_uuid and r.status = 'pending'
  for update;

  if target_user is null then
    raise exception 'pending request not found' using errcode = 'P0002';
  end if;

  update public.access_requests
  set status = case when approve then 'approved' else 'rejected' end,
      decided_by = (select auth.uid()),
      decided_at = now()
  where id = request_uuid;

  if approve then
    update public.profiles set membership_status = 'approved' where id = target_user;
  end if;
end;
$function$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();
create trigger posts_set_updated_at
before update on public.posts
for each row execute function public.set_updated_at();
create trigger comments_set_updated_at
before update on public.comments
for each row execute function public.set_updated_at();

-- Supabase Auth creates a limited member profile after account creation.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.feeds (slug, name, description, visibility, is_active)
values ('global', 'Global', 'সবার জন্য সাধারণ feed', 'global', true)
on conflict (slug) do nothing;

alter table public.profiles enable row level security;
alter table public.access_requests enable row level security;
alter table public.feeds enable row level security;
alter table public.feed_memberships enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;

-- Helper calls made by RLS policies. Revoke Supabase's broad default function grants, then grant only required roles.
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.has_full_access() from public, anon, authenticated;
revoke all on function public.can_view_feed(uuid) from public, anon, authenticated;
revoke all on function public.review_access_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.has_full_access() to anon, authenticated;
grant execute on function public.can_view_feed(uuid) to anon, authenticated;
grant execute on function public.review_access_request(uuid, boolean) to authenticated;

create policy profiles_read_public_fields
  on public.profiles for select to anon
  using (true);
create policy profiles_read_self_or_admin
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own_public_fields
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy access_requests_create_own
  on public.access_requests for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and not public.has_full_access()
  );
create policy access_requests_read_own_or_admin
  on public.access_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy feeds_read_by_visibility
  on public.feeds for select to anon, authenticated
  using (public.can_view_feed(id));
create policy feeds_admin_insert
  on public.feeds for insert to authenticated
  with check (public.is_admin());
create policy feeds_admin_update
  on public.feeds for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
create policy feeds_admin_delete
  on public.feeds for delete to authenticated
  using (public.is_admin());

create policy feed_memberships_read_self_or_admin
  on public.feed_memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy feed_memberships_admin_insert
  on public.feed_memberships for insert to authenticated
  with check (public.is_admin());
create policy feed_memberships_admin_delete
  on public.feed_memberships for delete to authenticated
  using (public.is_admin());

create policy posts_read_accessible_feeds
  on public.posts for select to anon, authenticated
  using (public.can_view_feed(feed_id));
create policy posts_create_approved_members
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.has_full_access()
    and public.can_view_feed(feed_id)
  );
create policy posts_update_own_or_admin
  on public.posts for update to authenticated
  using ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin())
  with check ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin());
create policy posts_delete_own_or_admin
  on public.posts for delete to authenticated
  using ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin());

create policy comments_read_accessible_posts
  on public.comments for select to anon, authenticated
  using (exists (
    select 1 from public.posts p
    where p.id = comments.post_id and public.can_view_feed(p.feed_id)
  ));
create policy comments_create_approved_members
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.has_full_access()
    and exists (
      select 1 from public.posts p
      where p.id = comments.post_id and public.can_view_feed(p.feed_id)
    )
  );
create policy comments_update_own_or_admin
  on public.comments for update to authenticated
  using ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin())
  with check ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin());
create policy comments_delete_own_or_admin
  on public.comments for delete to authenticated
  using ((author_id = (select auth.uid()) and public.has_full_access()) or public.is_admin());

create policy reactions_read_accessible_posts
  on public.reactions for select to anon, authenticated
  using (exists (
    select 1 from public.posts p
    where p.id = reactions.post_id and public.can_view_feed(p.feed_id)
  ));
create policy reactions_create_approved_members
  on public.reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_full_access()
    and exists (
      select 1 from public.posts p
      where p.id = reactions.post_id and public.can_view_feed(p.feed_id)
    )
  );
create policy reactions_delete_own_or_admin
  on public.reactions for delete to authenticated
  using ((user_id = (select auth.uid()) and public.has_full_access()) or public.is_admin());

-- Clear Supabase's broad default table/column grants before exposing the client operations below.
revoke all privileges on table
  public.profiles,
  public.access_requests,
  public.feeds,
  public.feed_memberships,
  public.posts,
  public.comments,
  public.reactions
from public, anon, authenticated;
revoke select (id, display_name, avatar_url, role, membership_status, created_at, updated_at)
  on table public.profiles from public, anon, authenticated;
revoke update (display_name, avatar_url)
  on table public.profiles from public, anon, authenticated;

-- Client grants remain subject to RLS; anon is read-only on Global feed data.
grant select (id, display_name, avatar_url) on table public.profiles to anon;
grant select on table public.profiles to authenticated;
grant update (display_name, avatar_url) on table public.profiles to authenticated;
grant select, insert on table public.access_requests to authenticated;
grant select on table public.feeds to anon;
grant select, insert, update, delete on table public.feeds to authenticated;
grant select, insert, delete on table public.feed_memberships to authenticated;
grant select on table public.posts to anon;
grant select, insert, update, delete on table public.posts to authenticated;
grant select on table public.comments to anon;
grant select, insert, update, delete on table public.comments to authenticated;
grant select on table public.reactions to anon;
grant select, insert, delete on table public.reactions to authenticated;
