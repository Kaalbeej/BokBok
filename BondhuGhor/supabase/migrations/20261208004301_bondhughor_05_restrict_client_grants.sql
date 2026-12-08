-- Remove Supabase's broad default grants from private tables/views and re-grant only the operations the client needs.
revoke all privileges on table
  public.chat_rooms,
  public.chat_room_members,
  public.chat_messages,
  public.events,
  public.event_rsvps,
  public.notifications,
  public.profile_cards,
  public.member_directory,
  public.profiles
from public, anon, authenticated;

-- Clear any earlier column-level grants before restoring the narrow profile/notification writes.
revoke select (id, display_name, avatar_url, role, membership_status, created_at, updated_at)
  on table public.profiles from anon;
revoke update (display_name, avatar_url)
  on table public.profiles from authenticated;
revoke update (read_at)
  on table public.notifications from authenticated;

-- Profiles: only signed-in self/admin reads, with public fields editable by the owner.
grant select on table public.profiles to authenticated;
grant update (display_name, avatar_url) on table public.profiles to authenticated;

-- Public feed rendering needs only the filtered public card view; the member directory is full-member only.
grant select on table public.profile_cards to anon, authenticated;
grant select on table public.member_directory to authenticated;

-- Member tools are authenticated-only; RLS still enforces full-access and per-room ownership rules.
grant select, insert, delete on table public.chat_rooms to authenticated;
grant select, insert, delete on table public.chat_room_members to authenticated;
grant select, insert, delete on table public.chat_messages to authenticated;
grant select, insert, update, delete on table public.events to authenticated;
grant select, insert, update, delete on table public.event_rsvps to authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
