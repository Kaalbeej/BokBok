-- Remove default PUBLIC function execution while preserving the exact roles needed by RLS/views.
-- can_view_feed() is called by the anonymous and authenticated Global-feed RLS policies.
revoke execute on function public.can_view_feed(uuid) from public, anon, authenticated;
grant execute on function public.can_view_feed(uuid) to anon, authenticated;

-- profile_cards is readable by guests and invokes has_full_access(); for an anonymous JWT,
-- auth.uid() is null, so this helper returns false without exposing member status.
revoke execute on function public.has_full_access() from public, anon, authenticated;
grant execute on function public.has_full_access() to anon, authenticated;

-- These helpers are used only by authenticated policies and admin review.
revoke execute on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;

revoke execute on function public.review_access_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.review_access_request(uuid, boolean) to authenticated;

-- Trigger functions are invoked by their installed triggers, not as client RPCs.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
