-- Keep private-room metadata and membership lists behind the same full-access gate as chat messages.
-- This also prevents a limited/suspended former member from enumerating a direct-room shell.
drop policy if exists chat_rooms_read_accessible on public.chat_rooms;
create policy chat_rooms_read_accessible
  on public.chat_rooms for select to authenticated
  using (
    public.has_full_access()
    and (kind = 'group' or public.is_chat_room_member(id))
  );

drop policy if exists chat_room_members_read_visible on public.chat_room_members;
create policy chat_room_members_read_visible
  on public.chat_room_members for select to authenticated
  using (
    public.has_full_access()
    and (
      user_id = (select auth.uid())
      or public.is_admin()
      or public.is_chat_room_member(room_id)
    )
  );
