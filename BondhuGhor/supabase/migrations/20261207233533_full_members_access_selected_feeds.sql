-- Approved members have full community access. Selected feeds remain restricted to explicitly granted users only while their accounts are limited.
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
      and (
        f.visibility = 'global'
        or (
          f.visibility = 'selected'
          and (
            public.is_admin()
            or public.has_full_access()
            or exists (
              select 1
              from public.feed_memberships fm
              where fm.feed_id = f.id
                and fm.user_id = (select auth.uid())
            )
          )
        )
        or (f.visibility = 'members' and public.has_full_access())
      )
  );
$function$;
