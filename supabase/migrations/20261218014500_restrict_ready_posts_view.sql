-- Queue rows remain available through the legacy app while its auth migration is
-- planned. Do not expose the separate ready-to-publish view to browser roles.
alter view public.posts_ready_to_publish set (security_invoker = true);
revoke all on public.posts_ready_to_publish from anon, authenticated;
