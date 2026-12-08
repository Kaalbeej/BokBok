-- Limit profile cards to visible community activity and keep activity notifications within full member access.
create or replace view public.profile_cards with (security_barrier = true) as
  select profile.id, profile.display_name, profile.avatar_url
  from public.profiles profile
  where profile.id = (select auth.uid())
    or public.has_full_access()
    or exists (
      select 1
      from public.posts post
      where post.author_id = profile.id
        and public.can_view_feed(post.feed_id)
    )
    or exists (
      select 1
      from public.comments comment
      join public.posts post on post.id = comment.post_id
      where comment.author_id = profile.id
        and public.can_view_feed(post.feed_id)
    )
    or exists (
      select 1
      from public.reactions reaction
      join public.posts post on post.id = reaction.post_id
      where reaction.user_id = profile.id
        and public.can_view_feed(post.feed_id)
    );

drop policy if exists notifications_read_own on public.notifications;
drop policy if exists notifications_mark_own_read on public.notifications;
create policy notifications_read_own_full_members
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and public.has_full_access());
create policy notifications_mark_own_read_full_members
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and public.has_full_access())
  with check (user_id = (select auth.uid()) and public.has_full_access());
